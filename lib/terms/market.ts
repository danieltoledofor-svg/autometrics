import { supabaseAdmin } from '@/lib/googleAds/server';

/**
 * Mercado fora do Google, pela Apify (apify.com): Google Trends, Reddit, TikTok e Amazon.
 *
 * Cada fonte é um "ator" da Apify, que roda na conta do dono do Autometrics
 * (APIFY_TOKEN). A coleta começa sem esperar (POST /v2/acts/:id/runs) e fica
 * "rodando" no banco; o agendador e a tela conferem depois
 * (GET /v2/actor-runs/:id) e, quando termina, baixam o resultado do dataset e
 * guardam já resumido em term_market_items.
 *
 * Teto de gasto por coleta: maxTotalChargeUsd e maxItems na própria chamada.
 * O custo real (usageTotalUsd) fica gravado na coleta e aparece na tela.
 */

export type Source = 'trends' | 'reddit' | 'tiktok' | 'amazon';
export const SOURCES: Source[] = ['trends', 'reddit', 'tiktok', 'amazon'];
export const SOURCE_PT: Record<Source, string> = { trends: 'Google Trends', reddit: 'Reddit', tiktok: 'TikTok', amazon: 'Amazon' };

const API = 'https://api.apify.com/v2';
/** Teto de gasto de cada coleta, em dólar. */
const MAX_USD: Record<Source, number> = { trends: 0.3, reddit: 0.3, tiktok: 0.4, amazon: 0.4 };

export const apifyEnabled = () => !!process.env.APIFY_TOKEN;

interface Spec { actor: string; maxItems: number; input: (queries: string[]) => any }
const SPECS: Record<Source, Spec> = {
  trends: {
    actor: 'apify~google-trends-scraper', maxItems: 5,
    input: q => ({ searchTerms: q.slice(0, 5), isMultiple: false, timeRange: 'today 3-m', geo: 'US', maxItems: q.slice(0, 5).length }),
  },
  reddit: {
    actor: 'trudax~reddit-scraper-lite', maxItems: 75,
    input: q => ({
      searches: q.slice(0, 3), sort: 'top', time: 'month', searchPosts: true, searchComments: false, searchCommunities: false, searchUsers: false,
      skipComments: true, includeMediaLinks: true, includeNSFW: false, maxItems: 75, maxPostCount: 25,
    }),
  },
  tiktok: {
    actor: 'clockworks~tiktok-scraper', maxItems: 60,
    input: q => ({ searchQueries: q.slice(0, 3), resultsPerPage: 20, searchSection: 'Video' }),
  },
  amazon: {
    actor: 'junglee~amazon-crawler', maxItems: 45,
    input: q => ({
      categoryOrProductUrls: q.slice(0, 3).map(x => ({ url: `https://www.amazon.com/s?k=${encodeURIComponent(x)}` })),
      maxItemsPerStartUrl: 15, maxSearchPagesPerStartUrl: 1, scrapeProductDetails: false,
    }),
  },
};

async function apify(path: string, init: RequestInit = {}) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.APIFY_TOKEN}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
    signal: AbortSignal.timeout(20_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(explain(res.status, body));
  return body;
}

/** Erro da Apify em português. */
function explain(status: number, body: any): string {
  const msg = String(body?.error?.message || body?.error?.type || '');
  if (status === 401) return 'A chave da Apify não vale. Confira o APIFY_TOKEN.';
  if (status === 402 || /credit|usage|limit/i.test(msg)) return 'Acabou o crédito do mês na Apify.';
  if (status === 404) return 'A Apify não achou este coletor.';
  return `A Apify recusou a coleta (${status}).`;
}

/** Começa a coleta de uma fonte. Devolve o id da coleta no banco. */
export async function startRun(userId: string, nicheId: string, source: Source, queries: string[]): Promise<string> {
  if (!apifyEnabled()) throw new Error('A Apify ainda não está ligada (falta o APIFY_TOKEN no servidor).');
  const q = [...new Set(queries.map(x => x.trim()).filter(Boolean))];
  if (!q.length) throw new Error('Diga o que buscar fora do Google (pelo menos um assunto).');
  const spec = SPECS[source];
  const db = supabaseAdmin();
  const { data: run, error } = await db.from('term_market_runs').insert({ user_id: userId, niche_id: nicheId, source, queries: q, status: 'rodando' }).select('id').single();
  if (error) throw new Error(error.message);
  try {
    const params = new URLSearchParams({ maxItems: String(spec.maxItems), maxTotalChargeUsd: String(MAX_USD[source]), timeout: '600' });
    const body = await apify(`/acts/${spec.actor}/runs?${params}`, { method: 'POST', body: JSON.stringify(spec.input(q)) });
    await db.from('term_market_runs').update({ apify_run_id: body?.data?.id || null }).eq('id', run.id);
  } catch (e: any) {
    await db.from('term_market_runs').update({ status: 'erro', error: e.message, finished_at: new Date().toISOString() }).eq('id', run.id);
    throw e;
  }
  return run.id;
}

/** Confere as coletas abertas (todas, ou só as de um nicho) e guarda o que terminou. */
export async function checkRuns(opts: { nicheId?: string; deadline?: number } = {}) {
  if (!apifyEnabled()) return { checked: 0 };
  const db = supabaseAdmin();
  let q = db.from('term_market_runs').select('id, niche_id, source, apify_run_id, started_at').eq('status', 'rodando').order('started_at').limit(20);
  if (opts.nicheId) q = q.eq('niche_id', opts.nicheId);
  const { data: runs } = await q;
  let checked = 0;
  for (const r of runs || []) {
    if (opts.deadline && Date.now() > opts.deadline) break;
    checked++;
    try {
      if (!r.apify_run_id) throw new Error('A coleta não chegou a começar na Apify.');
      const run = (await apify(`/actor-runs/${r.apify_run_id}`)).data || {};
      if (run.status === 'READY' || run.status === 'RUNNING') {
        if (Date.now() - new Date(r.started_at).getTime() > 40 * 60 * 1000) throw new Error('A coleta passou de 40 minutos e foi deixada de lado.');
        continue;
      }
      if (run.status !== 'SUCCEEDED') throw new Error(run.status === 'TIMED-OUT' ? 'A coleta passou do tempo na Apify.' : 'A coleta falhou na Apify.');
      const items = await apify(`/datasets/${run.defaultDatasetId}/items?clean=true&format=json&limit=300`);
      const rows = (Array.isArray(items) ? items : []).map((it: any) => normalize(r.source as Source, it)).filter(Boolean).map((x: any) => ({ ...x, run_id: r.id, niche_id: r.niche_id, source: r.source }));
      if (rows.length) await db.from('term_market_items').insert(rows);
      await db.from('term_market_runs').update({ status: 'pronta', items: rows.length, cost_usd: Number(run.usageTotalUsd) || null, finished_at: new Date().toISOString() }).eq('id', r.id);
    } catch (e: any) {
      await db.from('term_market_runs').update({ status: 'erro', error: e.message, finished_at: new Date().toISOString() }).eq('id', r.id);
    }
  }
  return { checked };
}

const num = (v: any) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const cut = (s: any, max: number) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > max ? `${t.slice(0, max)}…` : t; };
const iso = (v: any) => { if (!v) return null; const d = typeof v === 'number' ? new Date(v * (v < 1e12 ? 1000 : 1)) : new Date(v); return Number.isNaN(d.getTime()) ? null : d.toISOString(); };

/** O que importa de cada item, por fonte. */
function normalize(source: Source, it: any): any | null {
  if (!it || it.errorCode || it.error) return null;
  if (source === 'trends') {
    const series = (it.interestOverTime_timelineData || []).map((p: any) => num(Array.isArray(p.value) ? p.value[0] : p.value));
    const half = Math.floor(series.length / 2);
    const recent = series.slice(-Math.max(1, Math.floor(series.length / 3)));
    const before = series.slice(0, half);
    const avg = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
    const change = avg(before) > 0 ? Math.round((avg(recent) / avg(before) - 1) * 100) : null;
    const rising = (it.relatedQueries_rising || []).slice(0, 12).map((x: any) => ({ query: String(x.query || ''), value: String(x.formattedValue || x.value || '') }));
    const top = (it.relatedQueries_top || []).slice(0, 12).map((x: any) => ({ query: String(x.query || ''), value: String(x.formattedValue || x.value || '') }));
    return { query: String(it.searchTerm || it.inputUrlOrTerm || ''), title: String(it.searchTerm || it.inputUrlOrTerm || ''), url: null, metrics: { series, change_pct: change, rising, top }, posted_at: null };
  }
  if (source === 'reddit') {
    if (it.dataType && it.dataType !== 'post') return null;
    return {
      query: null, title: cut(it.title, 300), url: it.url || null, posted_at: iso(it.createdAt),
      metrics: { community: it.communityName || null, upvotes: num(it.upVotes), comments: num(it.numberOfComments), body: cut(it.body, 400) },
    };
  }
  if (source === 'tiktok') {
    return {
      query: it.searchQuery || null, title: cut(it.text, 300), url: it.webVideoUrl || null, posted_at: iso(it.createTimeISO || it.createTime),
      metrics: { plays: num(it.playCount), likes: num(it.diggCount), comments: num(it.commentCount), shares: num(it.shareCount), hashtags: (it.hashtags || []).map((h: any) => String(h?.name || h || '')).filter(Boolean).slice(0, 10) },
    };
  }
  return {
    query: null, title: cut(it.title, 250), url: it.url || null, posted_at: null,
    metrics: { price: num(it.price?.value) || null, currency: it.price?.currency || null, stars: num(it.stars) || null, reviews: num(it.reviewsCount), brand: it.brand || null },
  };
}

/** Resumo da última coleta de cada fonte do nicho, para a tela e para a IA. */
export async function marketSummary(nicheId: string) {
  const db = supabaseAdmin();
  const { data: runs } = await db.from('term_market_runs').select('id, source, queries, status, error, items, cost_usd, started_at, finished_at')
    .eq('niche_id', nicheId).order('started_at', { ascending: false }).limit(40);
  const latest: Record<string, any> = {};
  for (const r of runs || []) if (r.status === 'pronta' && !latest[r.source]) latest[r.source] = r;
  const open = (runs || []).filter(r => r.status === 'rodando');
  const errors = (runs || []).filter(r => r.status === 'erro').slice(0, 3);
  const ids = Object.values(latest).map((r: any) => r.id);
  const { data: items } = ids.length ? await db.from('term_market_items').select('run_id, source, query, title, url, metrics, posted_at').in('run_id', ids).limit(1200) : { data: [] as any[] };
  const of = (s: Source) => (items || []).filter(i => i.source === s);
  const month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0);
  const spentMonth = (runs || []).filter(r => r.started_at >= month.toISOString()).reduce((s, r) => s + num(r.cost_usd), 0);

  const trends = of('trends').map(i => ({ query: i.title, change_pct: i.metrics?.change_pct ?? null, series: (i.metrics?.series || []).slice(-26), rising: i.metrics?.rising || [], top: i.metrics?.top || [] }));
  const reddit = of('reddit');
  const communities = new Map<string, number>();
  for (const p of reddit) if (p.metrics?.community) communities.set(p.metrics.community, (communities.get(p.metrics.community) || 0) + 1);
  const tiktok = of('tiktok');
  const tags = new Map<string, number>();
  for (const v of tiktok) for (const h of v.metrics?.hashtags || []) tags.set(h, (tags.get(h) || 0) + num(v.metrics?.plays));
  const amazon = of('amazon');
  const prices = amazon.map(a => num(a.metrics?.price)).filter(x => x > 0);
  const stars = amazon.map(a => num(a.metrics?.stars)).filter(x => x > 0);

  return {
    enabled: apifyEnabled(),
    running: open.map(r => ({ source: r.source, started_at: r.started_at })),
    errors: errors.map(r => ({ source: r.source, error: r.error, at: r.started_at })),
    spent_month: Math.round(spentMonth * 100) / 100,
    runs: Object.fromEntries(Object.entries(latest).map(([s, r]: any) => [s, { at: r.finished_at || r.started_at, items: r.items, cost: r.cost_usd, queries: r.queries }])),
    trends,
    reddit: {
      posts: reddit.length,
      communities: [...communities].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, count]) => ({ name, count })),
      top: [...reddit].sort((a, b) => num(b.metrics?.upvotes) + num(b.metrics?.comments) - num(a.metrics?.upvotes) - num(a.metrics?.comments)).slice(0, 12)
        .map(p => ({ title: p.title, url: p.url, community: p.metrics?.community, upvotes: num(p.metrics?.upvotes), comments: num(p.metrics?.comments), at: p.posted_at, body: p.metrics?.body || '' })),
    },
    tiktok: {
      videos: tiktok.length, plays: tiktok.reduce((s, v) => s + num(v.metrics?.plays), 0),
      hashtags: [...tags].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([name, plays]) => ({ name, plays })),
      top: [...tiktok].sort((a, b) => num(b.metrics?.plays) - num(a.metrics?.plays)).slice(0, 12)
        .map(v => ({ title: v.title, url: v.url, plays: num(v.metrics?.plays), likes: num(v.metrics?.likes), at: v.posted_at })),
    },
    amazon: {
      products: amazon.length,
      avg_price: prices.length ? Math.round(prices.reduce((s, x) => s + x, 0) / prices.length * 100) / 100 : null,
      avg_stars: stars.length ? Math.round(stars.reduce((s, x) => s + x, 0) / stars.length * 10) / 10 : null,
      top: [...amazon].sort((a, b) => num(b.metrics?.reviews) - num(a.metrics?.reviews)).slice(0, 12)
        .map(a => ({ title: a.title, url: a.url, price: a.metrics?.price, stars: a.metrics?.stars, reviews: num(a.metrics?.reviews), brand: a.metrics?.brand })),
    },
  };
}

/**
 * Agendador: confere as coletas abertas e começa a coleta semanal dos nichos
 * que pediram (market_auto). Uma fonte por chamada, para não segurar a rodada.
 */
export async function runDueMarket(deadline: number) {
  if (!apifyEnabled()) return { off: true };
  const report: any = await checkRuns({ deadline });
  if (Date.now() > deadline) return report;
  const db = supabaseAdmin();
  const { data: niches } = await db.from('term_niches').select('id, user_id, market_queries, market_sources').eq('market_auto', true).eq('hidden', false).limit(50);
  const weekAgo = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
  report.started = [];
  for (const n of niches || []) {
    if (!n.market_queries?.length || Date.now() > deadline) continue;
    const { data: recent } = await db.from('term_market_runs').select('source').eq('niche_id', n.id).gte('started_at', weekAgo);
    const done = new Set((recent || []).map(r => r.source));
    const next = (n.market_sources || []).find((s: string) => SOURCES.includes(s as Source) && !done.has(s));
    if (!next) continue;
    try { await startRun(n.user_id, n.id, next as Source, n.market_queries); report.started.push(`${n.id}:${next}`); }
    catch (e: any) { report.started.push(`${n.id}:${next}:erro ${e.message}`); }
    break;
  }
  return report;
}
