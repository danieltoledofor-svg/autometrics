import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { supabaseAdmin, getRequestUser } from '@/lib/googleAds/server';
import { syncAccountRecord, isDue, usageToday, addUsage, DAILY_QUOTA } from '@/lib/googleAds/sync';
import { refreshConnectionAccounts, hasNewAccounts } from '@/lib/googleAds/accounts';
import { byOldestReconcile, hasReconcileSlot, isReconcileDue, isStopped, reconcileAccountRecord, reconcileReady } from '@/lib/googleAds/reconcile';
import { runDueAnalyses } from '@/lib/analysis/run';
import { runDueVturb } from '@/lib/vturb/sync';
import { runAlerts } from '@/lib/alerts/run';
import { runConversionUploads } from '@/lib/googleAds/conversionUpload';
import { runStepUploads } from '@/lib/googleAds/stepUpload';
import { fillPendingGeo, relinkVisits } from '@/lib/tracking/lists';
import { runLootrush } from '@/lib/lootrush/sync';
import { retryUnmatched } from '@/lib/tracking/unmatched';
import { linkEmptyVisits } from '@/lib/tracking/emptyVisits';
import { runDueMarket } from '@/lib/terms/market';

// A coleta demora mais que o padrão de uma rota comum.
export const maxDuration = 300;
export const dynamic = 'force-dynamic';

const TIME_BUDGET_MS = (Number(process.env.GOOGLE_ADS_SYNC_BUDGET_SEC) || 50) * 1000;
// Conferência mesmo sem tempo sobrando. Contas ativas: 1 garantida por rodada
// (288 por dia) e até 3 nos 12s seguintes. Paradas: 1 garantida e até 5, até 20s
// depois do tempo normal (dividido com as ativas). Só a garantida pode começar depois disso.
const ACTIVE_PER_RUN = 3;
const ACTIVE_RESERVE_MS = 12 * 1000;
const STOPPED_PER_RUN = 5;
const STOPPED_RESERVE_MS = 20 * 1000;
const DISCOVERY_INTERVAL_MIN = 6 * 60;
// Entre uma busca completa e outra, a cada hora pergunta às MCCs se entrou
// conta nova (uma consulta por MCC). Guardado na memória do servidor: se ele
// reinicia, a conferência só roda de novo mais cedo.
const NEW_ACCOUNTS_CHECK_MIN = 60;
const lastNewAccountsCheck = new Map<string, number>();

function isCron(request: Request): boolean {
  const secret = process.env.GOOGLE_ADS_CRON_SECRET;
  if (!secret) return false;
  const given = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Agendador (pg_cron do Supabase, a cada 5 minutos).
 *
 * Cada chamada tem ~50s: pega as contas mais atrasadas que já venceram o
 * intervalo e para quando o tempo acaba. As que sobrarem saem na próxima
 * chamada — assim nenhum pedido estoura o tempo limite do proxy.
 */
async function runCron() {
  const db = supabaseAdmin();
  const started = Date.now();
  const report: any = { discovery: [], synced: [], skipped_not_due: 0 };

  const { data: conns } = await db.from('google_ads_connections')
    .select('id, user_id, refresh_token_enc, last_discovery_at').eq('status', 'ok');
  for (const c of conns || []) {
    const age = c.last_discovery_at ? (Date.now() - new Date(c.last_discovery_at).getTime()) / 60000 : Infinity;
    if (age < DISCOVERY_INTERVAL_MIN) {
      const checked = lastNewAccountsCheck.get(c.id) || 0;
      if (age < NEW_ACCOUNTS_CHECK_MIN || Date.now() - checked < NEW_ACCOUNTS_CHECK_MIN * 60000) continue;
      lastNewAccountsCheck.set(c.id, Date.now());
      try {
        const check = await hasNewAccounts(c);
        await addUsage(check.calls).catch(() => {});
        if (!check.found) continue;
      } catch (e: any) {
        report.discovery.push({ connection: c.id, check_error: e.message });
        continue;
      }
    }
    try {
      const r = await refreshConnectionAccounts(c);
      report.discovery.push({ connection: c.id, accounts: r.accounts.length });
    } catch (e: any) {
      report.discovery.push({ connection: c.id, error: e.message });
      await db.from('google_ads_connections').update({ last_error: e.message }).eq('id', c.id);
    }
  }

  // Alertas pelo Telegram: antes de tudo, para saírem mesmo quando a cota do
  // Google acabou ou a coleta ocupa o tempo inteiro. Lê só o que já está gravado.
  report.alerts = await runAlerts().catch((e: any) => ({ error: e.message }));

  // Cobranças dos cartões (LootRush) e os avisos delas: não usam a cota do Google. Até 12s por chamada.
  report.lootrush = await runLootrush(Date.now() + 12000).catch((e: any) => ({ error: e.message }));

  // Mercado fora do Google (Apify): confere as coletas abertas e começa a semanal. Até 8s, não usa a cota do Google.
  report.market = await runDueMarket(Date.now() + 8000).catch((e: any) => ({ error: e.message }));

  // Visitas que o Safari entregou sem nada na URL: acha a campanha pelo clique do Google. Antes das vendas, que dependem delas.
  report.empty_visits = await linkEmptyVisits(db, Date.now() + 6000).then(({ pending, linked }) => ({ pending, linked })).catch((e: any) => ({ error: e.message }));

  // Vendas que chegaram por postback e não acharam a campanha: procura pelo gclid e repete. Até 10s e 40 consultas.
  report.unmatched = await retryUnmatched(Date.now() + 10000).catch((e: any) => ({ error: e.message }));

  // VTurb: não usa a cota do Google e só espera resposta de outro servidor, então roda
  // junto com a coleta. No fim da fila, só sobrava tempo para ela de madrugada.
  const vturbRun = runDueVturb(started + TIME_BUDGET_MS).catch((e: any) => ({ error: e.message }));

  // Cota do dia: acima de 80% só custo e status; acima de 95% para tudo até
  // a virada (meia-noite do Pacífico). O botão "Sincronizar" continua valendo.
  let used = await usageToday();
  report.quota = { used, limit: DAILY_QUOTA };
  if (used >= DAILY_QUOTA * 0.95) {
    report.quota.paused = true;
    report.vturb = await vturbRun;
    report.elapsed_ms = Date.now() - started;
    return report;
  }

  // Local das visitas que chegaram antes de a base de localização estar pronta.
  report.geo = await fillPendingGeo(db).catch((e: any) => ({ error: e.message }));

  // Visitas que chegaram antes de a campanha existir aqui, ou só com o gclid.
  report.relinked = await relinkVisits(db).catch((e: any) => ({ error: e.message }));

  // Vendas para o Google (Etapa 3 do rastreamento): antes da coleta, para a
  // venda não esperar a fila das contas. Poucas chamadas, com 15s de teto.
  report.conversions = await runConversionUploads(Date.now() + 15000).catch((e: any) => ({ error: e.message }));
  // Etapas do funil (checkout, 10 min no site), só como observação no Google. Até 10s.
  report.steps = await runStepUploads(Date.now() + 10000).catch((e: any) => ({ error: e.message }));

  const okConnections = new Set((conns || []).map(c => c.id));
  const { data: accounts } = await db.from('google_ads_accounts')
    .select('*').eq('sync_enabled', true)
    .order('last_sync_at', { ascending: true, nullsFirst: true });

  for (const acc of accounts || []) {
    if (!okConnections.has(acc.connection_id)) continue;
    if (!isDue(acc)) { report.skipped_not_due++; continue; }
    if (Date.now() - started > TIME_BUDGET_MS) break;
    if (used >= DAILY_QUOTA * 0.95) { report.quota.paused = true; break; }
    const result = await syncAccountRecord(acc, { allowDeep: used < DAILY_QUOTA * 0.8 });
    report.synced.push(result);
    used += 'api_calls' in result ? result.api_calls : 2;
  }
  // Conferência diária com o Google (Etapa 0): as contas que não foram
  // conferidas nas últimas 24h, da mais atrasada para a mais recente. Duas
  // consultas cada. Só com a sobra da coleta, ficavam dias sem vez.
  report.reconciled = [];
  const canReconcile = await reconcileReady();
  const activeDue = (canReconcile ? accounts || [] : [])
    .filter(acc => okConnections.has(acc.connection_id) && !isStopped(acc) && isReconcileDue(acc))
    .sort(byOldestReconcile);
  let activeRead = 0;
  for (const acc of activeDue) {
    if (!hasReconcileSlot(Date.now() - started, TIME_BUDGET_MS, activeRead, ACTIVE_PER_RUN, ACTIVE_RESERVE_MS)) break;
    activeRead++;
    if (used >= DAILY_QUOTA * 0.8) break;
    const result = await reconcileAccountRecord(acc);
    report.reconciled.push({ account: acc.name, ...result });
    used += 'api_calls' in result ? result.api_calls : 2;
  }

  // Contas que pararam: saem da coleta, mas o gasto delas ainda pode mudar no
  // Google. Conferidas até não restar gasto na janela ou o Google recusar.
  // Entram também as que nunca tiveram coleta: a conferência cria a campanha
  // que tiver gasto no Google; sem gasto na janela, a conta fica encerrada.
  const { data: stopped } = canReconcile
    ? await db.from('google_ads_accounts').select('*')
        .eq('sync_enabled', false).not('status', 'in', '(ENABLED,UNKNOWN)')
        .or('last_reconcile_status.is.null,last_reconcile_status.not.in.(sem_acesso,encerrada)')
        .order('last_reconciled_at', { ascending: true, nullsFirst: true })
    : { data: [] };
  // A coleta costuma gastar o tempo todo da rodada; sem uma reserva, estas
  // contas ficavam horas sem vez. Até STOPPED_PER_RUN além do tempo normal.
  let stoppedRead = 0;
  for (const acc of stopped || []) {
    if (!okConnections.has(acc.connection_id) || !isReconcileDue(acc)) continue;
    if (!hasReconcileSlot(Date.now() - started, TIME_BUDGET_MS, stoppedRead, STOPPED_PER_RUN, STOPPED_RESERVE_MS)) break;
    stoppedRead++;
    if (used >= DAILY_QUOTA * 0.8) break;
    const result = await reconcileAccountRecord(acc);
    report.reconciled.push({ account: acc.name, ...result });
    used += 'api_calls' in result ? result.api_calls : 2;
  }

  // Análise das campanhas (Etapa 5): no tempo que ainda sobrou. Não usa a
  // cota do Google — lê o que a coleta gravou.
  report.analyses = await runDueAnalyses(started + TIME_BUDGET_MS);
  report.vturb = await vturbRun;

  report.quota.used = used;
  report.elapsed_ms = Date.now() - started;
  return report;
}

export async function GET(request: Request) {
  if (!isCron(request)) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  return NextResponse.json(await runCron());
}

/**
 * Com a chave do agendador: mesmo que o GET.
 * Com o login do painel: sincroniza a conta pedida agora, com diagnóstico
 * completo (botão "Sincronizar agora").
 */
export async function POST(request: Request) {
  if (isCron(request)) return NextResponse.json(await runCron());

  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ error: 'Faça login novamente.' }, { status: 401 });
  const { account_id } = await request.json().catch(() => ({}));
  if (!account_id) return NextResponse.json({ error: 'Informe a conta.' }, { status: 400 });

  const { data: acc } = await supabaseAdmin().from('google_ads_accounts')
    .select('*').eq('id', account_id).eq('user_id', user.id).single();
  if (!acc) return NextResponse.json({ error: 'Conta não encontrada.' }, { status: 404 });

  const result = await syncAccountRecord(acc, { forceDeep: true });
  return NextResponse.json(result, { status: 'error' in result ? 502 : 200 });
}
