import { NextResponse } from 'next/server';
import { supabaseAdmin, getRequestUser } from '@/lib/googleAds/server';
import { addUsage } from '@/lib/googleAds/sync';
import { campaignAccess, canEdit } from '@/lib/googleAds/edit';
import { readTemplate } from '@/lib/campaignBuilder/template';
import { search, suggestLocations, suggestManyLocations, type AdsContext } from '@/lib/googleAds/client';
import { countryCode, countryName, languageName } from '@/lib/campaignBuilder/names';
import { similarCampaigns } from '@/lib/campaignBuilder/similar';
import { sweepAds } from '@/lib/campaignBuilder/sweep';
import { extractOffer, generateResources, TOP_ANGLES, type AdModel, type Funnel, type Offer, type Rewrite } from '@/lib/campaignBuilder/resources';
import { readPageSource } from '@/lib/campaignBuilder/pageSource';
import { improveProblems } from '@/lib/campaignBuilder/explain';
import { aiEnabled } from '@/lib/ai/openrouter';
import { createCampaign } from '@/lib/campaignBuilder/create';
import { VSL_MAX, type Draft } from '@/lib/campaignBuilder/draft';
import { duplicateCampaign, type DuplicateSettings } from '@/lib/campaignBuilder/duplicate';
import { campaignHistory } from '@/lib/campaignBuilder/history';
import type { Template } from '@/lib/campaignBuilder/template';
import { storedTemplate } from '@/lib/campaignBuilder/storedTemplate';
import { adChoices, adContext, cleanAdIds } from '@/lib/pages/context';
import { isOwner } from '@/lib/owner';
import { decryptSecret } from '@/lib/googleAds/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Criador de campanhas (por enquanto só a leitura do modelo).
 *
 * GET                      campanhas do usuário ligadas ao Google e os modelos já lidos
 * GET ?product_id=…        lê a campanha inteira do Google e guarda como modelo; se o Google não
 *                          deixar (conta suspensa), usa o modelo guardado ou monta pelo banco (fonte)
 * GET ?template=<id>       devolve um modelo guardado, sem consultar o Google
 * GET ?local=<texto>       locais do Google que batem com o texto (país, estado, cidade)
 * GET ?idiomas=1           idiomas que o Google aceita, com o nome em português
 * GET ?contas=1            contas ativas do usuário, com a MCC e as campanhas que estão rodando em cada uma
 * GET ?metas=<conta>       metas de conversão personalizadas que aquela conta enxerga
 * GET ?parecidas=<trecho>  o que mais converteu nas campanhas do usuário com esse trecho no nome
 * GET ?historico=1        campanhas que o Autometrics criou ou duplicou, com a situação de cada uma (só leitura, sem consultar o Google)
 * GET ?varredura=<trecho>  anúncios dessas campanhas (ativas, pausadas e suspensas), separados pelo Jev em copiar e evitar
 * GET ?contexto=1          leituras de VSL, psicologia do público e tendências da aba Páginas, para escolher (conta principal)
 * POST { action: 'locais', nomes }              vários países de uma vez: acha cada um no Google e diz quais não achou
 * POST { action: 'oferta', url, fonte? }         lê o código-fonte da página do produto (preço, garantia, frete…) com a IA;
 *                                                `fonte` é o código colado pelo usuário, quando a página recusa o servidor
 * POST { action: 'recursos', funil, … }          títulos, descrições, sitelinks e frases de destaque pela IA;
 *                                                com `reescrita`, a IA refaz o pacote com a direção do usuário
 * POST { action: 'memoria', funil, direcao, titulos, descricoes }  guarda a direção e o que ele escolheu na memória de escrita da IA
 * POST { action: 'criar', draft, linha, ensaio }  ensaia (ou cria, já ativa) uma campanha em uma conta; o que o Google recusar volta explicado pela IA
 * POST { action: 'duplicar', modelo, ajustes, linha, ensaio }  copia uma campanha lida para uma conta, com orçamento e CPA novos (os da linha, quando ela traz) e sem ajuste de lance
 *
 * Só para os logins liberados (lib/googleAds/edit).
 */
/** Acesso a uma conta do usuário (ou à primeira com ligação ativa, quando qualquer uma serve). */
async function accountContext(userId: string, customerId?: string): Promise<AdsContext | null> {
  const db = supabaseAdmin();
  let query = db.from('google_ads_accounts').select('customer_id, login_customer_id, connection_id').eq('user_id', userId);
  if (customerId) query = query.eq('customer_id', customerId);
  const { data: accounts } = await query.limit(customerId ? 1 : 25);
  for (const acc of accounts || []) {
    const { data: conn } = await db.from('google_ads_connections').select('refresh_token_enc, status').eq('id', acc.connection_id).maybeSingle();
    if (conn?.status === 'ok') return { refreshToken: decryptSecret(conn.refresh_token_enc), customerId: acc.customer_id, loginCustomerId: acc.login_customer_id };
  }
  return null;
}

/**
 * Contas que o usuário ocultou dentro da MCC, no próprio Google Ads. O Google as dá como ativas, mas
 * quem ocultou não quer usar: ficam fora da lista do criador. Uma consulta por gerenciador, guardada
 * por 10 minutos. Se a consulta falhar, ninguém é escondido.
 */
const hiddenCache = new Map<string, { at: number; ids: Set<string> }>();
async function hiddenAccounts(userId: string, accounts: { customer_id: string; login_customer_id: string | null; connection_id: string }[]): Promise<{ ids: Set<string>; calls: number }> {
  const hit = hiddenCache.get(userId);
  if (hit && Date.now() - hit.at < 10 * 60 * 1000) return { ids: hit.ids, calls: 0 };
  const db = supabaseAdmin();
  const managers = new Map<string, string>();                    // gerenciador → ligação
  for (const a of accounts) if (a.login_customer_id && a.login_customer_id !== a.customer_id && !managers.has(a.login_customer_id)) managers.set(a.login_customer_id, a.connection_id);
  const { data: conns } = await db.from('google_ads_connections').select('id, refresh_token_enc, status').in('id', [...new Set(managers.values())]);
  const token = new Map((conns || []).filter(c => c.status === 'ok').map(c => [c.id, c.refresh_token_enc]));
  const ids = new Set<string>();
  let calls = 0;
  await Promise.all([...managers].map(async ([manager, connection]) => {
    const enc = token.get(connection);
    if (!enc) return;
    calls++;
    try {
      const rows = await search({ refreshToken: decryptSecret(enc), customerId: manager, loginCustomerId: manager },
        'SELECT customer_client.id, customer_client.hidden FROM customer_client WHERE customer_client.level >= 1 AND customer_client.hidden = TRUE');
      for (const r of rows) if (r.customerClient?.id) ids.add(String(r.customerClient.id).replace(/\D/g, ''));
    } catch { /* sem a resposta deste gerenciador, as contas dele aparecem todas */ }
  }));
  hiddenCache.set(userId, { at: Date.now(), ids });
  return { ids, calls };
}

/**
 * Contas que as próprias campanhas dão como suspensas: alguma marcada como conta suspensa ou
 * encerrada (o Google responde isso de dentro da conta), ou todas as campanhas com status do
 * Google suspensas por ele.
 */
function suspendedByCampaigns(products: { google_ads_customer_id: any; google_status?: string | null; google_status_date?: string | null }[]): Set<string> {
  // Só marca recente: enquanto a conta segue suspensa, cada leitura renova a data; conta reativada
  // não fica escondida por uma marca antiga.
  const since = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10);
  const byAccount = new Map<string, string[]>();
  for (const p of products) {
    const s = String(p.google_status || '').toUpperCase();
    if (!s || !p.google_status_date || p.google_status_date < since) continue;
    const id = String(p.google_ads_customer_id).replace(/\D/g, '');
    if (!byAccount.has(id)) byAccount.set(id, []);
    byAccount.get(id)!.push(s);
  }
  const out = new Set<string>();
  for (const [id, list] of byAccount) {
    if (list.some(s => s === 'CONTA_SUSPENSA' || s === 'CONTA_ENCERRADA') || list.every(s => s === 'SUSPENSA')) out.add(id);
  }
  return out;
}

/** Motivo para não subir campanha nesta conta, ou null quando ela pode receber. */
async function accountBlocked(userId: string, customerId: string): Promise<string | null> {
  const db = supabaseAdmin();
  const [{ data: acc }, { data: products }] = await Promise.all([
    db.from('google_ads_accounts').select('status').eq('user_id', userId).eq('customer_id', customerId).maybeSingle(),
    db.from('products').select('google_ads_customer_id, google_status, google_status_date').eq('user_id', userId).eq('google_ads_customer_id', customerId).limit(500),
  ]);
  const status = String(acc?.status || '').toUpperCase();
  if (status === 'SUSPENDED') return 'Esta conta está suspensa no Google Ads. Escolha outra conta.';
  if (status === 'CANCELED' || status === 'CLOSED') return 'Esta conta foi cancelada no Google Ads. Escolha outra conta.';
  if (suspendedByCampaigns(products || []).has(customerId)) return 'O Google suspendeu esta conta (as campanhas dela aparecem como suspensas). Escolha outra conta.';
  return null;
}

let languageCache: { at: number; list: { id: string; nome: string }[] } | null = null;

export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ error: 'Faça login novamente.' }, { status: 401 });
  if (!canEdit(user.email)) return NextResponse.json({ allowed: false });
  const q = new URL(request.url).searchParams;
  const db = supabaseAdmin();

  if (q.get('template')) {
    const { data } = await db.from('campaign_templates').select('id, name, funnel, data, updated_at').eq('id', q.get('template')!).eq('user_id', user.id).maybeSingle();
    return data ? NextResponse.json({ allowed: true, template: data.data, saved: { id: data.id, funnel: data.funnel, updated_at: data.updated_at } })
      : NextResponse.json({ allowed: true, error: 'Modelo não encontrado.' }, { status: 404 });
  }

  if (q.get('contexto')) return NextResponse.json({ allowed: true, contexto: isOwner(user.email) ? await adChoices(user.id) : null });

  const place = (q.get('local') || '').trim().slice(0, 80);
  if (place) {
    // Qualquer ligação ativa do usuário serve: a lista de locais é a mesma para todas as contas.
    const { data: conns } = await db.from('google_ads_connections').select('refresh_token_enc').eq('user_id', user.id).eq('status', 'ok').limit(1);
    if (!conns?.length) return NextResponse.json({ allowed: true, error: 'Nenhuma ligação ativa com o Google. Reconecte em Integração.' }, { status: 409 });
    try {
      const places = await suggestLocations(decryptSecret(conns[0].refresh_token_enc), place);
      await addUsage(1).catch(() => {});
      return NextResponse.json({ allowed: true, places: places.slice(0, 12) });
    } catch (e: any) {
      return NextResponse.json({ allowed: true, error: `O Google não respondeu: ${e.message}` }, { status: 502 });
    }
  }

  if (q.get('parecidas')) {
    try { return NextResponse.json({ allowed: true, similar: await similarCampaigns(user.id, q.get('parecidas')!) }); }
    catch (e: any) { return NextResponse.json({ allowed: true, error: e.message }, { status: 500 }); }
  }

  if (q.get('historico')) {
    try { return NextResponse.json({ allowed: true, history: await campaignHistory(user.id) }); }
    catch (e: any) { return NextResponse.json({ allowed: true, error: e.message }, { status: 500 }); }
  }

  if (q.get('varredura')) {
    try { return NextResponse.json({ allowed: true, sweep: await sweepAds(user.id, q.get('varredura')!) }); }
    catch (e: any) { return NextResponse.json({ allowed: true, error: e.message }, { status: 500 }); }
  }

  if (q.get('idiomas')) {
    if (languageCache && Date.now() - languageCache.at < 24 * 3600 * 1000) return NextResponse.json({ allowed: true, languages: languageCache.list });
    const ctx = await accountContext(user.id);
    if (!ctx) return NextResponse.json({ allowed: true, error: 'Nenhuma ligação ativa com o Google. Reconecte em Integração.' }, { status: 409 });
    try {
      const rows = await search(ctx, 'SELECT language_constant.id, language_constant.code, language_constant.name FROM language_constant WHERE language_constant.targetable = TRUE');
      await addUsage(1).catch(() => {});
      const list = rows.map(r => r.languageConstant || {}).filter(l => l.id)
        .map(l => ({ id: String(l.id), nome: languageName(l.code, l.name) })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      languageCache = { at: Date.now(), list };
      return NextResponse.json({ allowed: true, languages: list });
    } catch (e: any) {
      return NextResponse.json({ allowed: true, error: `O Google não respondeu: ${e.message}` }, { status: 502 });
    }
  }

  if (q.get('contas')) {
    // Conta suspensa ou cancelada não recebe campanha: fica fora da lista.
    const [{ data: accounts }, { data: running }] = await Promise.all([
      db.from('google_ads_accounts').select('customer_id, login_customer_id, connection_id, name, mcc_name, status, currency_code, created_at').eq('user_id', user.id).eq('status', 'ENABLED').order('mcc_name').order('name').limit(2000),
      db.from('products').select('google_ads_customer_id, google_ads_campaign_name, name, status, mcc_name, google_status, google_status_date, created_at').eq('user_id', user.id).not('google_ads_customer_id', 'is', null).limit(5000),
    ]);
    // A lista da MCC às vezes ainda dá como ativa uma conta que o Google já suspendeu; as campanhas
    // dela, lidas de dentro da conta, já dizem. Conta com campanha marcada como conta suspensa ou
    // encerrada, ou com todas as campanhas suspensas pelo Google, também fica fora.
    const blocked = suspendedByCampaigns(running || []);
    // Campanhas rodando em cada conta, para não subir duas na mesma conta sem querer.
    // E a MCC como aparece na tela de Campanhas: uma conta que o Google também entrega por outro
    // gerenciador (ou direto) fica guardada com o nome desse outro, e sumiria do grupo certo.
    const active = new Map<string, string[]>(), mccOf = new Map<string, string>();
    // Idade da conta: o Google não informa quando a conta foi criada. Vale o mais antigo entre a
    // primeira campanha dela no Autometrics e o dia em que a conta foi ligada. Conta mais antiga
    // já passou da verificação e já teve testes: aparece primeiro dentro da MCC.
    const since = new Map<string, string>();
    for (const a of accounts || []) if (a.created_at) since.set(a.customer_id, a.created_at);
    for (const p of running || []) {
      const id = String(p.google_ads_customer_id).replace(/\D/g, '');
      if (p.created_at && (!since.has(id) || p.created_at < since.get(id)!)) since.set(id, p.created_at);
      if (p.mcc_name && !mccOf.has(id)) mccOf.set(id, p.mcc_name);
      if (p.status !== 'active') continue;
      if (!active.has(id)) active.set(id, []);
      active.get(id)!.push(p.google_ads_campaign_name || p.name || 'Campanha');
    }
    // Um nome só por gerenciador: o mais usado nas campanhas das contas dele (a tela de Campanhas escreve
    // "MCC TOPO 03" onde o Google diz "MCC Topo 03", e sem isso a mesma MCC viraria dois grupos).
    const votes = new Map<string, Map<string, number>>();
    for (const a of accounts || []) {
      const name = mccOf.get(a.customer_id);
      if (!name || !a.login_customer_id || a.login_customer_id === a.customer_id) continue;
      if (!votes.has(a.login_customer_id)) votes.set(a.login_customer_id, new Map());
      const v = votes.get(a.login_customer_id)!;
      v.set(name, (v.get(name) || 0) + 1);
    }
    const managerName = (login: string) => [...(votes.get(login) || new Map<string, number>()).entries()].sort((x, y) => y[1] - x[1])[0]?.[0];
    const groupOf = (a: { customer_id: string; login_customer_id: string | null; mcc_name: string | null }) => (a.login_customer_id && a.login_customer_id !== a.customer_id
      ? managerName(a.login_customer_id) || a.mcc_name || `MCC ${a.login_customer_id}`
      : mccOf.get(a.customer_id) || a.mcc_name || 'Sem MCC');           // conta acessada direto: vale a MCC das campanhas dela
    const hiddenInGoogle = await hiddenAccounts(user.id, accounts || []).catch(() => ({ ids: new Set<string>(), calls: 0 }));
    if (hiddenInGoogle.calls) await addUsage(hiddenInGoogle.calls).catch(() => {});
    const usable = (accounts || []).filter(a => !blocked.has(a.customer_id));
    const visible = usable.filter(a => !hiddenInGoogle.ids.has(a.customer_id))
      .sort((x, y) => (since.get(x.customer_id) || '9999').localeCompare(since.get(y.customer_id) || '9999')
        || String(x.name || '').localeCompare(String(y.name || ''), 'pt-BR', { numeric: true }));
    return NextResponse.json({
      allowed: true,
      hidden_in_google: usable.length - visible.length,
      accounts: visible.map(a => ({
        id: a.customer_id, nome: a.name || `Conta ${a.customer_id}`,
        mcc: groupOf(a), moeda: a.currency_code || null,
        ativas: active.get(a.customer_id) || [],
      })),
    });
  }

  const goalsOf = (q.get('metas') || '').replace(/\D/g, '');
  if (goalsOf) {
    const ctx = await accountContext(user.id, goalsOf);
    if (!ctx) return NextResponse.json({ allowed: true, error: 'Esta conta não está ligada, ou a ligação expirou. Reconecte em Integração.' }, { status: 409 });
    try {
      const rows = await search(ctx, 'SELECT custom_conversion_goal.id, custom_conversion_goal.name, custom_conversion_goal.status FROM custom_conversion_goal');
      await addUsage(1).catch(() => {});
      return NextResponse.json({ allowed: true, goals: rows.map(r => r.customConversionGoal || {}).filter(g => g.id && g.status !== 'REMOVED').map(g => ({ id: String(g.id), nome: g.name || `Meta ${g.id}` })) });
    } catch (e: any) {
      return NextResponse.json({ allowed: true, error: `O Google não respondeu: ${e.message}` }, { status: 502 });
    }
  }

  const productId = q.get('product_id');
  if (!productId) {
    const [{ data: products }, templates] = await Promise.all([
      db.from('products').select('id, name, google_ads_campaign_name, account_name, mcc_name, status').eq('user_id', user.id)
        .not('google_ads_campaign_id', 'is', null).not('google_ads_customer_id', 'is', null).order('name').limit(2000),
      db.from('campaign_templates').select('id, name, funnel, source_product_id, updated_at').eq('user_id', user.id).order('updated_at', { ascending: false }).limit(100)
        .then(r => (r.error ? null : r.data)),
    ]);
    return NextResponse.json({
      allowed: true,
      campaigns: (products || []).map(p => ({ id: p.id, name: p.google_ads_campaign_name || p.name, account: p.account_name || '', mcc: p.mcc_name || '', status: p.status || '' })),
      templates: templates || [], migration: templates === null,
    });
  }

  // O Google não deixou ler (conta suspensa, cancelada ou sem ligação): vale o modelo completo
  // guardado da última leitura; sem ele, o modelo montado com o que a coleta guardou no banco.
  const fromDatabase = async (why: string, status: number) => {
    const [{ data: saved }, { data: product }] = await Promise.all([
      db.from('campaign_templates').select('id, funnel, data, updated_at').eq('user_id', user.id).eq('source_product_id', productId).maybeSingle()
        .then(r => r, () => ({ data: null })),
      db.from('products').select('currency').eq('id', productId).eq('user_id', user.id).maybeSingle(),
    ]);
    const currency = product?.currency || 'USD';
    if (saved?.data?.grupos?.length) {
      const template = saved.data as Template;
      const when = new Date(template.origem?.lido_em || saved.updated_at).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
      template.avisos = [`O Google não deixa ler esta campanha agora (${why}). Este é o modelo completo guardado na leitura de ${when}.`, ...(template.avisos || [])];
      return NextResponse.json({ allowed: true, template, currency, saved: { id: saved.id, funnel: saved.funnel, updated_at: saved.updated_at }, fonte: 'guardado' });
    }
    const template = await storedTemplate(user.id, productId).catch(() => null);
    if (template) return NextResponse.json({ allowed: true, template, currency, saved: null, fonte: 'banco' });
    return NextResponse.json({ allowed: true, error: `${why} E não há estrutura guardada desta campanha no Autometrics.` }, { status });
  };

  const access = await campaignAccess(user.id, productId);
  if ('error' in access) return fromDatabase(String(access.error), 409);
  try {
    const { template, calls } = await readTemplate(access.ctx, access.campaignId);
    await addUsage(calls).catch(() => {});
    // Guarda como modelo. Antes de migration_criador.sql a tabela não existe: o modelo só aparece na tela.
    const { data: saved, error } = await db.from('campaign_templates').upsert({
      user_id: user.id, source_product_id: productId, name: template.origem.nome || 'Modelo', data: template, updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id,source_product_id' }).select('id, funnel, updated_at').maybeSingle();
    return NextResponse.json({ allowed: true, template, currency: access.currency, saved: error ? null : saved, migration: !!error });
  } catch (e: any) {
    return fromDatabase(`o Google respondeu: ${String(e.message).slice(0, 200)}.`, 502);
  }
}

export async function POST(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ error: 'Faça login novamente.' }, { status: 401 });
  if (!canEdit(user.email)) return NextResponse.json({ error: 'O criador de campanhas ainda não está liberado para este login.' }, { status: 403 });
  const body = await request.json().catch(() => ({}));

  // Ensaio ou criação de UMA campanha em UMA conta. A tela chama uma vez por campanha do lançamento.
  if (body.action === 'criar') {
    const draft = body.draft as Draft, line = body.linha || {};
    const accountId = String(line.conta_id || '').replace(/\D/g, '');
    if (!draft?.grupos || !accountId) return NextResponse.json({ error: 'Pedido incompleto.' }, { status: 400 });
    const blockedWhy = await accountBlocked(user.id, accountId);
    if (blockedWhy) return NextResponse.json({ error: blockedWhy }, { status: 409 });
    const ctx = await accountContext(user.id, accountId);
    if (!ctx) return NextResponse.json({ error: 'Esta conta não está ligada, ou a ligação expirou. Reconecte em Integração.' }, { status: 409 });
    const ensaio = body.ensaio !== false;
    const name = String(line.nome || '').trim().slice(0, 250);
    try {
      const result = await createCampaign(ctx, draft, { url: String(line.url || '').trim(), nome: name, conta_id: accountId, meta_id: line.meta_id ? String(line.meta_id) : null }, ensaio);
      await addUsage(result.calls).catch(() => {});
      // O que o Google recusou volta explicado: o que é e como corrigir.
      if (!result.ok && aiEnabled()) result.problemas = await improveProblems(user.id, result.problemas);
      if (!ensaio) {
        await supabaseAdmin().from('google_ads_actions').insert({
          user_id: user.id, customer_id: accountId, campaign_id: result.campanha_id, action: 'criar', kind: 'campanha', target: name,
          new_status: result.ok ? (result.situacao || 'ENABLED') : null, ok: result.ok, error: result.ok ? (result.avisos.join(' | ') || null) : result.problemas.map(p => `${p.onde}: ${p.texto}`).join(' | ').slice(0, 1000),
        }).then(() => null, () => null);
      }
      return NextResponse.json({ result });
    } catch (e: any) {
      return NextResponse.json({ result: { ok: false, ensaio, campanha_id: null, situacao: null, problemas: [{ onde: 'Google', texto: `O Google não respondeu ao pedido: ${String(e.message).slice(0, 300)}`, corrigir: 'Tente de novo em alguns minutos.' }], avisos: [], calls: 0, itens: 0 } });
    }
  }

  // Lista de países colada pelo usuário. Quem é país conhecido (nome em português, em inglês ou sigla) é
  // achado pela sigla, numa consulta só e sem ambiguidade; o resto vai para a busca por nome do Google.
  if (body.action === 'duplicar') {
    const t = body.modelo as Template, line = body.linha || {}, a = body.ajustes || {};
    const accountId = String(line.conta_id || '').replace(/\D/g, '');
    if (!t?.origem || !Array.isArray(t.grupos) || !accountId) return NextResponse.json({ error: 'Pedido incompleto.' }, { status: 400 });
    const blockedWhy = await accountBlocked(user.id, accountId);
    if (blockedWhy) return NextResponse.json({ error: blockedWhy }, { status: 409 });
    const ctx = await accountContext(user.id, accountId);
    if (!ctx) return NextResponse.json({ error: 'Esta conta não está ligada, ou a ligação expirou. Reconecte em Integração.' }, { status: 409 });
    const num = (v: any) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
    const settings: DuplicateSettings = {
      orcamento_diario: num(a.orcamento_diario), meta_cpa: num(a.meta_cpa), limite_cpc: num(a.limite_cpc),
      grupos: Object.fromEntries(Object.entries(a.grupos || {}).map(([id, v]) => [id, num(v)])),
    };
    const ensaio = body.ensaio !== false;
    const name = String(line.nome || '').trim().slice(0, 250);
    // Com duas cópias ou mais, cada linha traz o próprio orçamento e CPA; o que a linha não traz vem dos ajustes gerais.
    const own = (k: 'orcamento_diario' | 'meta_cpa' | 'limite_cpc') => (k in line ? num(line[k]) : undefined);
    try {
      const result = await duplicateCampaign(ctx, t, settings, {
        conta_id: accountId, nome: name, meta_id: line.meta_id ? String(line.meta_id) : null,
        orcamento_diario: own('orcamento_diario'), meta_cpa: own('meta_cpa'), limite_cpc: own('limite_cpc'),
      }, ensaio);
      await addUsage(result.calls).catch(() => {});
      if (!result.ok && aiEnabled()) result.problemas = await improveProblems(user.id, result.problemas);
      if (!ensaio) {
        await supabaseAdmin().from('google_ads_actions').insert({
          user_id: user.id, customer_id: accountId, campaign_id: result.campanha_id, action: 'duplicar', kind: 'campanha', target: name,
          target_key: `origem ${t.origem.conta_id}/${t.origem.campanha_id}`,
          new_status: result.ok ? (result.situacao || 'ENABLED') : null, ok: result.ok, error: result.ok ? (result.avisos.join(' | ') || null) : result.problemas.map(p => `${p.onde}: ${p.texto}`).join(' | ').slice(0, 1000),
        }).then(() => null, () => null);
      }
      return NextResponse.json({ result });
    } catch (e: any) {
      return NextResponse.json({ result: { ok: false, ensaio, campanha_id: null, situacao: null, problemas: [{ onde: 'Google', texto: `O Google não respondeu ao pedido: ${String(e.message).slice(0, 300)}`, corrigir: 'Tente de novo em alguns minutos.' }], avisos: [], calls: 0, itens: 0 } });
    }
  }

  if (body.action === 'locais') {
    const asked: string[] = [...new Set<string>((Array.isArray(body.nomes) ? body.nomes : []).map((n: any) => String(n || '').trim().slice(0, 80)).filter(Boolean))].slice(0, 250);
    if (!asked.length) return NextResponse.json({ error: 'Informe pelo menos um país.' }, { status: 400 });
    const ctx = await accountContext(user.id);
    if (!ctx) return NextResponse.json({ error: 'Nenhuma ligação ativa com o Google. Reconecte em Integração.' }, { status: 409 });
    try {
      const found = new Map<string, { id: string; nome: string; tipo: string }>();
      const codeOf = new Map(asked.map(n => [n, countryCode(n)] as const).filter(([, c]) => c));
      const codes = [...new Set(codeOf.values())];
      let calls = 0;
      if (codes.length) {
        calls++;
        // Se esta consulta falhar, todos os nomes seguem para a busca por nome, logo abaixo.
        const rows = await search(ctx, `SELECT geo_target_constant.id, geo_target_constant.country_code, geo_target_constant.status FROM geo_target_constant WHERE geo_target_constant.target_type = 'Country' AND geo_target_constant.country_code IN (${codes.map(c => `'${c}'`).join(',')})`).catch(() => []);
        const idOf = new Map(rows.map(r => r.geoTargetConstant || {}).filter(g => g.id && g.status !== 'REMOVAL_PLANNED').map(g => [String(g.countryCode), String(g.id)]));
        for (const [name, code] of codeOf) if (idOf.has(code)) found.set(name, { id: idOf.get(code)!, nome: countryName(code) || name, tipo: 'Country' });
      }
      const rest = asked.filter(n => !found.has(n));
      if (rest.length) {
        calls += Math.ceil(rest.length / 25);
        const suggested = await suggestManyLocations(ctx.refreshToken, rest);
        for (const n of rest) { const hit = suggested.get(n); if (hit) found.set(n, hit); }
      }
      await addUsage(calls).catch(() => {});
      return NextResponse.json({ places: asked.filter(n => found.has(n)).map(n => ({ pedido: n, ...found.get(n)! })), missing: asked.filter(n => !found.has(n)) });
    } catch (e: any) {
      return NextResponse.json({ error: `O Google não respondeu: ${e.message}` }, { status: 502 });
    }
  }

  // Memória de escrita: vale para todas as campanhas do usuário no mesmo tipo de funil e entra em toda geração de recursos.
  if (body.action === 'memoria') {
    const funil: Funnel = body.funil === 'fundo' ? 'fundo' : 'topo';
    const lines = (v: any, max: number) => (Array.isArray(v) ? v : []).map(x => String(x || '').trim().slice(0, 90)).filter(Boolean).slice(0, max);
    const direcao = String(body.direcao || '').trim().slice(0, 700), titulos = lines(body.titulos, 15), descricoes = lines(body.descricoes, 4);
    if (!direcao && !titulos.length && !descricoes.length) return NextResponse.json({ error: 'Escreva uma direção ou escolha títulos e descrições antes de guardar.' }, { status: 400 });
    const content = [
      direcao ? `Direção: ${direcao}` : '',
      titulos.length ? `Títulos que ele escolheu: ${titulos.join(' | ')}` : '',
      descricoes.length ? `Descrições que ele escolheu: ${descricoes.join(' | ')}` : '',
    ].filter(Boolean).join('\n');
    const { error } = await supabaseAdmin().from('ai_memory').insert({
      user_id: user.id, kind: `escrita_${funil}`, title: (direcao || titulos[0] || descricoes[0]).slice(0, 80), content, summary: content.slice(0, 1800),
    });
    if (error) return NextResponse.json({ error: /ai_memory|schema cache|does not exist/i.test(error.message) ? 'Falta rodar migration_memoria_ia.sql no Supabase.' : error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (!aiEnabled()) return NextResponse.json({ error: 'A IA está desligada no servidor.' }, { status: 409 });
  // A página é lida pelo código-fonte. `fonte` = código colado pelo usuário, que vale no lugar do download.
  const pageOf = async (url: any, fonte?: any) => {
    const u = String(url || '').trim(), pasted = String(fonte || '').slice(0, 3_000_000);
    if (pasted.trim().length > 200) return readPageSource(u, pasted);
    if (!/^https?:\/\//i.test(u)) return '';
    return readPageSource(u.split('?')[0]);
  };

  try {
    if (body.action === 'oferta') {
      let text = '';
      try { text = await pageOf(body.url, body.fonte); }
      catch (e: any) { return NextResponse.json({ error: `Não deu para baixar o código da página (${e.message}).`, blocked: true }, { status: 502 }); }
      if (!text) return NextResponse.json({ error: 'Informe o endereço da página do produto, começando com https://' }, { status: 400 });
      return NextResponse.json({ offer: await extractOffer({ userId: user.id }, text) });
    }
    if (body.action === 'recursos') {
      const funil: Funnel = body.funil === 'fundo' ? 'fundo' : 'topo';
      const text = (v: any, max = 120) => String(v ?? '').trim().slice(0, max);
      const strings = (v: any, max: number, size = 90) => (Array.isArray(v) ? v : []).map(x => text(x, size)).filter(Boolean).slice(0, max);
      const r = body.reescrita || {};
      const rewrite: Rewrite | null = text(r.direcao, 1500)
        ? { direcao: text(r.direcao, 1500), titulos: strings(r.titulos, 30), descricoes: strings(r.descricoes, 10), escolhidos: strings(r.escolhidos, 20) } : null;
      const known = isOwner(user.email) ? await adContext(user.id, cleanAdIds(body.contexto), funil === 'topo') : { texto: '', transcricao: '' };
      if (funil === 'fundo') {
        const o = body.oferta || {};
        if (!text(o.produto)) return NextResponse.json({ error: 'Informe o nome do produto.' }, { status: 400 });
        const offer: Offer = {
          produto: text(o.produto, 60), idioma: text(o.idioma, 40) || 'inglês', pais: text(o.pais, 40) || 'US', moeda: text(o.moeda, 10) || 'USD',
          formato_moeda: text(o.formato_moeda, 40) || undefined, preco: text(o.preco, 30), preco_original: text(o.preco_original, 30),
          desconto_valor: text(o.desconto_valor, 30), desconto_pct: text(o.desconto_pct, 10),
          frete: ['gratis', 'rapido', 'imediato', 'expresso'].includes(o.frete) ? o.frete : '', garantia_dias: Number(o.garantia_dias) > 0 ? Math.round(Number(o.garantia_dias)) : null,
          oficial: o.oficial === true, variacoes: (Array.isArray(o.variacoes) ? o.variacoes : [0]).map(Number).filter((n: number) => n >= 0 && n <= 9).slice(0, 9),
          palavras: strings(o.palavras, 60, 80),
        };
        return NextResponse.json({ pack: await generateResources({ userId: user.id }, 'fundo', offer, rewrite, known.texto) });
      }
      const t = body.topo || {};
      const page = await pageOf(t.url, t.fonte).catch(() => '');
      const list = (v: any, max: number) => (Array.isArray(v) ? v : []).map(x => text(x, 80)).filter(Boolean).slice(0, max);
      const model = (a: any): AdModel => ({ situacao: text(a?.situacao, 120), resultado: text(a?.resultado, 160), titulos: strings(a?.titulos, 15), descricoes: strings(a?.descricoes, 4) });
      const m = t.modelos || {};
      return NextResponse.json({
        page_read: !!page,
        pack: await generateResources({ userId: user.id }, 'topo', {
          idioma: text(t.idioma, 40) || 'inglês', pais: text(t.pais, 60) || 'Estados Unidos', grupos: [],
          palavras: list(t.palavras, 60), termos: list(t.termos, 40), pagina: page, vsl: text(t.vsl, VSL_MAX) || known.transcricao.slice(0, VSL_MAX),
          angulos: (Array.isArray(t.angulos) ? t.angulos : []).map(Number).filter((k: number) => TOP_ANGLES[k]).slice(0, 9),
          modelos: { copiar: (Array.isArray(m.copiar) ? m.copiar : []).slice(0, 6).map(model), evitar: (Array.isArray(m.evitar) ? m.evitar : []).slice(0, 4).map(model) },
        }, rewrite, known.texto),
      });
    }
    return NextResponse.json({ error: 'Ação desconhecida.' }, { status: 400 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'A IA não respondeu. Tente de novo.' }, { status: 502 });
  }
}
