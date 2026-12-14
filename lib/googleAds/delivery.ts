import { search } from './client';
import { supabaseAdmin, decryptSecret } from './server';
import { addUsage } from './sync';
import { deliverySpeed, zonedHourToUtc, dayIn, isFast, WINDOW_HOURS, type DeliveryResult, type DeliverySpeed, type HourPoint } from '@/lib/alerts/fastDelivery';

/**
 * Entrega das campanhas novas, conta por conta (regra em lib/alerts/fastDelivery).
 *
 * Subida = campanha criada ou duplicada pelo Autometrics, ativada pelo painel,
 * ou criada direto no Google (lida do histórico de alterações da conta). Para
 * cada subida dos últimos 30 dias, o Google devolve as impressões e os cliques
 * hora a hora das primeiras horas.
 *
 * Nada é gravado no banco. O resultado de uma subida antiga não muda mais e
 * fica guardado na memória do servidor; as recentes são relidas a cada 10 min.
 * Por isso a primeira abertura depois de reiniciar o servidor consulta mais.
 */

const DAYS_BACK = 30;
const HOUR = 60 * 60 * 1000;
/** Depois disso o relatório por hora não muda mais. */
const FINAL_AFTER = (WINDOW_HOURS + 6) * HOUR;
const REFRESH_MS = 10 * 60 * 1000;
const CREATES_TTL = 30 * 60 * 1000;
/** Teto de contas consultadas no Google por abertura, para não estourar a cota. */
const MAX_ACCOUNTS = 40;

export type LaunchKind = 'criada' | 'duplicada' | 'ativada' | 'criada no Google';

export interface Launch {
  key: string;
  customer_id: string;
  campaign_id: string;
  launched_at: string;
  kind: LaunchKind;
  name: string;
  product_id: string | null;
  account: string;
  mcc: string | null;
  currency: string | null;
  budget: number | null;
  target_cpa: number | null;
  /** Orçamento bem abaixo do normal das subidas do período (teste de valor baixo). */
  low_value: boolean;
  result: DeliveryResult | null;
}

export interface AccountDelivery {
  customer_id: string;
  name: string;
  mcc: string | null;
  /** Conta que apareceu no painel há menos de 14 dias. */
  new_account: boolean;
  /** Melhor entrega entre as subidas lidas; null enquanto nenhuma foi lida. */
  best: DeliverySpeed | null;
  fast_launches: number;
  launches: number;
  last_fast_at: string | null;
}

const resultCache = new Map<string, { at: number; final: boolean; result: DeliveryResult }>();
const createsCache = new Map<string, { at: number; creates: Map<string, number> }>();

const RANK: Record<DeliverySpeed, number> = { muito_rapida: 4, rapida: 3, normal: 2, aguardando: 1, devagar: 0 };
const num = (v: any) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const quote = (s: string) => `'${s}'`;

/** Roda `fn` em cada item, poucos de cada vez. */
async function inBatches<T>(items: T[], size: number, fn: (item: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(fn));
}

/** "2026-12-11 17:55:36.308283" no fuso da conta → ms UTC. */
function changeTimeToUtc(text: string, timeZone: string | null): number | null {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(text || '');
  if (!m) return null;
  return zonedHourToUtc(m[1], Number(m[2]), timeZone) + Number(m[3]) * 60000 + Number(m[4]) * 1000;
}

export async function loadDelivery(userId: string): Promise<{ launches: Launch[]; accounts: AccountDelivery[]; errors: string[] }> {
  const db = supabaseAdmin();
  const now = Date.now();
  const since = new Date(now - DAYS_BACK * 24 * HOUR);
  const sinceDay = since.toISOString().slice(0, 10);
  const errors: string[] = [];

  const [{ data: accounts }, { data: actions }, { data: recentProducts }] = await Promise.all([
    db.from('google_ads_accounts')
      .select('customer_id, login_customer_id, connection_id, name, mcc_name, currency_code, time_zone, created_at, status, sync_enabled')
      .eq('user_id', userId),
    db.from('google_ads_actions')
      .select('customer_id, campaign_id, action, kind, target, product_id, created_at')
      .eq('user_id', userId).eq('ok', true).in('action', ['criar', 'duplicar', 'ativar'])
      .gte('created_at', since.toISOString()).not('campaign_id', 'is', null)
      .order('created_at', { ascending: true }).limit(2000),
    // Campanhas que começaram no período: as que não vieram do Autometrics são procuradas no histórico do Google.
    db.from('products')
      .select('google_ads_campaign_id, google_ads_customer_id')
      .eq('user_id', userId).gte('google_start_date', sinceDay).not('google_ads_customer_id', 'is', null).limit(2000),
  ]);
  const accountById = new Map((accounts || []).map(a => [String(a.customer_id), a]));

  // ── subidas pelo Autometrics ────────────────────────────────────────────
  const launchMap = new Map<string, { customer_id: string; campaign_id: string; at: number; kind: LaunchKind; target: string | null; product_id: string | null }>();
  const addLaunch = (customer: string, campaign: string, at: number, kind: LaunchKind, target: string | null, productId: string | null) => {
    const ck = `${customer}:${campaign}`;
    // A mesma campanha ativada de novo logo depois de subir não é uma subida nova.
    const prev = [...launchMap.values()].filter(l => `${l.customer_id}:${l.campaign_id}` === ck).sort((a, b) => b.at - a.at)[0];
    if (prev && at - prev.at < WINDOW_HOURS * HOUR) return;
    launchMap.set(`${ck}:${at}`, { customer_id: customer, campaign_id: campaign, at, kind, target, product_id: productId });
  };
  for (const a of actions || []) {
    if ((a.action === 'criar' || a.action === 'duplicar') && a.kind !== 'campanha') continue;
    if (a.action === 'ativar' && a.kind && a.kind !== 'campanha') continue;
    const kind: LaunchKind = a.action === 'criar' ? 'criada' : a.action === 'duplicar' ? 'duplicada' : 'ativada';
    addLaunch(String(a.customer_id).replace(/\D/g, ''), String(a.campaign_id), new Date(a.created_at).getTime(), kind, a.target, a.product_id);
  }

  // ── criadas direto no Google ────────────────────────────────────────────
  const known = new Set([...launchMap.values()].map(l => `${l.customer_id}:${l.campaign_id}`));
  const outside = new Map<string, Set<string>>();
  for (const p of recentProducts || []) {
    const cust = String(p.google_ads_customer_id || '').replace(/\D/g, '');
    const camp = String(p.google_ads_campaign_id || '');
    if (!cust || !camp || camp === 'undefined' || known.has(`${cust}:${camp}`) || !accountById.has(cust)) continue;
    if (!outside.has(cust)) outside.set(cust, new Set());
    outside.get(cust)!.add(camp);
  }

  const tokens = new Map<string, string>();
  const ctxOf = async (acc: any) => {
    if (!tokens.has(acc.connection_id)) {
      const { data: conn } = await db.from('google_ads_connections').select('refresh_token_enc').eq('id', acc.connection_id).maybeSingle();
      let token = '';
      try { token = conn?.refresh_token_enc ? decryptSecret(conn.refresh_token_enc) : ''; } catch (e: any) { errors.push(`Conexão com o Google: ${e?.message || e}`); }
      tokens.set(acc.connection_id, token);
    }
    const refreshToken = tokens.get(acc.connection_id);
    return refreshToken ? { refreshToken, customerId: acc.customer_id, loginCustomerId: acc.login_customer_id } : null;
  };

  let calls = 0;
  let budgetLeft = MAX_ACCOUNTS;
  const usable = (acc: any) => acc && acc.sync_enabled !== false && !['CANCELED', 'CLOSED'].includes(String(acc.status || '').toUpperCase());

  await inBatches([...outside.entries()], 6, async ([cust, camps]) => {
    const acc = accountById.get(cust);
    let entry = createsCache.get(cust);
    if (acc && usable(acc) && (!entry || now - entry.at > CREATES_TTL) && budgetLeft-- > 0) {
      const ctx = await ctxOf(acc);
      if (ctx) {
        try {
          // O histórico do Google só aceita os últimos 30 dias; 29 deixa folga de fuso.
          const start = dayIn(now - 29 * 24 * HOUR, acc.time_zone || null);
          const rows = await search(ctx, `SELECT change_event.change_date_time, change_event.campaign FROM change_event
            WHERE change_event.change_date_time >= '${start} 00:00:00' AND change_event.change_date_time <= '${dayIn(now, acc.time_zone || null)} 23:59:59'
              AND change_event.change_resource_type = 'CAMPAIGN' AND change_event.resource_change_operation = 'CREATE'
            ORDER BY change_event.change_date_time DESC LIMIT 1000`);
          calls++;
          const creates = new Map<string, number>();
          for (const r of rows) {
            const id = String(r.changeEvent?.campaign || '').split('/').pop() || '';
            const at = changeTimeToUtc(String(r.changeEvent?.changeDateTime || ''), acc.time_zone);
            if (id && at) creates.set(id, at);
          }
          entry = { at: now, creates };
          createsCache.set(cust, entry);
        } catch (e: any) {
          errors.push(`${acc.name || cust}: histórico — ${e?.message || e}`);
        }
      }
    }
    for (const camp of camps) {
      const at = entry?.creates.get(camp);
      if (at) addLaunch(cust, camp, at, 'criada no Google', null, null);
    }
  });

  const launches = [...launchMap.entries()];

  // ── hora a hora no Google ───────────────────────────────────────────────
  const pendingByAccount = new Map<string, typeof launches>();
  for (const [key, l] of launches) {
    const cached = resultCache.get(key);
    if (cached && (cached.final || now - cached.at < REFRESH_MS)) continue;
    if (!pendingByAccount.has(l.customer_id)) pendingByAccount.set(l.customer_id, []);
    pendingByAccount.get(l.customer_id)!.push([key, l]);
  }
  await inBatches([...pendingByAccount.entries()], 6, async ([cust, list]) => {
    const acc = accountById.get(cust);
    if (!acc || !usable(acc) || budgetLeft-- <= 0) return;
    const ctx = await ctxOf(acc);
    if (!ctx) return;
    const tz = acc.time_zone || null;
    const from = dayIn(Math.min(...list.map(([, l]) => l.at)), tz);
    const to = dayIn(Math.max(...list.map(([, l]) => l.at)) + WINDOW_HOURS * HOUR, tz);
    const ids = [...new Set(list.map(([, l]) => l.campaign_id))].filter(id => /^\d+$/.test(id));
    if (!ids.length) return;
    try {
      const rows = await search(ctx, `SELECT campaign.id, segments.date, segments.hour, metrics.impressions, metrics.clicks, metrics.cost_micros
        FROM campaign WHERE campaign.id IN (${ids.join(',')}) AND segments.date BETWEEN ${quote(from)} AND ${quote(to)} AND metrics.impressions > 0`);
      calls++;
      const byCampaign = new Map<string, HourPoint[]>();
      for (const r of rows) {
        const id = String(r.campaign?.id || '');
        if (!byCampaign.has(id)) byCampaign.set(id, []);
        byCampaign.get(id)!.push({
          start: zonedHourToUtc(String(r.segments?.date), num(r.segments?.hour), tz),
          impressions: num(r.metrics?.impressions), clicks: num(r.metrics?.clicks), cost: num(r.metrics?.costMicros) / 1e6,
        });
      }
      for (const [key, l] of list) {
        const result = deliverySpeed(l.at, byCampaign.get(l.campaign_id) || [], now);
        resultCache.set(key, { at: now, final: now - l.at > FINAL_AFTER, result });
      }
    } catch (e: any) {
      errors.push(`${acc.name || cust}: entrega por hora — ${e?.message || e}`);
    }
  });
  if (calls) await addUsage(calls).catch(() => undefined);

  // ── nome, conta, orçamento ──────────────────────────────────────────────
  const campIds = [...new Set(launches.map(([, l]) => l.campaign_id))];
  const products: any[] = [];
  for (let i = 0; i < campIds.length; i += 200) {
    const { data } = await db.from('products')
      .select('id, name, google_ads_campaign_id, google_ads_customer_id, account_name, mcc_name, currency')
      .eq('user_id', userId).in('google_ads_campaign_id', campIds.slice(i, i + 200));
    products.push(...(data || []));
  }
  const productOf = (cust: string, camp: string) =>
    products.find(p => String(p.google_ads_campaign_id) === camp && String(p.google_ads_customer_id || '').replace(/\D/g, '') === cust)
    || products.find(p => String(p.google_ads_campaign_id) === camp);
  const productIds = products.map(p => p.id);
  const budgetOf = new Map<string, { budget: number | null; cpa: number | null }>();
  for (let i = 0; i < productIds.length; i += 100) {
    const { data } = await db.from('daily_metrics')
      .select('product_id, date, budget_micros, target_cpa')
      .in('product_id', productIds.slice(i, i + 100)).gte('date', sinceDay).order('date', { ascending: false }).limit(5000);
    for (const r of data || []) {
      if (budgetOf.has(r.product_id)) continue;
      budgetOf.set(r.product_id, {
        budget: r.budget_micros ? num(r.budget_micros) / 1e6 : null,
        cpa: r.target_cpa ? num(r.target_cpa) : null,
      });
    }
  }

  const out: Launch[] = launches.map(([key, l]) => {
    const acc = accountById.get(l.customer_id);
    const p = productOf(l.customer_id, l.campaign_id);
    const b = p ? budgetOf.get(p.id) : undefined;
    return {
      key, customer_id: l.customer_id, campaign_id: l.campaign_id,
      launched_at: new Date(l.at).toISOString(), kind: l.kind,
      name: p?.name || l.target || `Campanha ${l.campaign_id}`,
      product_id: p?.id || l.product_id || null,
      account: acc?.name || p?.account_name || l.customer_id,
      mcc: acc?.mcc_name || p?.mcc_name || null,
      currency: acc?.currency_code || p?.currency || null,
      budget: b?.budget ?? null, target_cpa: b?.cpa ?? null, low_value: false,
      result: resultCache.get(key)?.result || null,
    };
  });

  // Valor baixo: orçamento abaixo da metade da mediana das subidas do período.
  const budgets = out.map(l => l.budget).filter((v): v is number => !!v).sort((a, b) => a - b);
  const median = budgets.length ? budgets[Math.floor(budgets.length / 2)] : 0;
  for (const l of out) l.low_value = !!(l.budget && median && l.budget <= median / 2);

  // ── por conta ───────────────────────────────────────────────────────────
  const byAccount = new Map<string, AccountDelivery>();
  for (const l of out) {
    const acc = accountById.get(l.customer_id);
    let a = byAccount.get(l.customer_id);
    if (!a) {
      a = {
        customer_id: l.customer_id, name: l.account, mcc: l.mcc,
        new_account: !!acc?.created_at && now - new Date(acc.created_at).getTime() < 14 * 24 * HOUR,
        best: null, fast_launches: 0, launches: 0, last_fast_at: null,
      };
      byAccount.set(l.customer_id, a);
    }
    a.launches++;
    const speed = l.result?.speed;
    if (!speed) continue;
    if (!a.best || RANK[speed] > RANK[a.best]) a.best = speed;
    if (isFast(speed)) {
      a.fast_launches++;
      if (!a.last_fast_at || l.launched_at > a.last_fast_at) a.last_fast_at = l.launched_at;
    }
  }

  out.sort((a, b) => b.launched_at.localeCompare(a.launched_at));
  const accountsOut = [...byAccount.values()].sort((a, b) => (b.best ? RANK[b.best] : -1) - (a.best ? RANK[a.best] : -1) || String(b.last_fast_at || '').localeCompare(String(a.last_fast_at || '')));
  return { launches: out, accounts: accountsOut, errors };
}
