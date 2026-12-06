import { supabaseAdmin } from '@/lib/googleAds/server';
import { isStop, words } from './text';

/**
 * Mercado fora do Google, pela Apify (apify.com).
 *
 * Assuntos: Google Trends, Reddit, X (Twitter), TikTok e Amazon.
 * Concorrência no Google:
 *   anuncios      = a página de resultados do Google (EUA, computador) de cada
 *                   palavra, com os anúncios pagos: quantos anunciantes há agora;
 *   transparencia = Central de Transparência de Anúncios do Google, pelo site do
 *                   anunciante: quantos anúncios de pesquisa e há quanto tempo.
 *                   (A busca de lá acha anunciante por nome ou site, não pela
 *                   palavra que a pessoa digita; por isso as duas andam juntas.)
 *
 * Cada fonte é um "ator" da Apify, que roda na conta do dono do Autometrics
 * (APIFY_TOKEN). A coleta começa sem esperar (POST /v2/actors/:id/runs) e fica
 * "rodando" no banco; o agendador e a tela conferem depois
 * (GET /v2/actor-runs/:id) e, quando termina, baixam o resultado do dataset e
 * guardam já resumido em term_market_items.
 *
 * Teto de gasto por coleta: maxTotalChargeUsd e maxItems na própria chamada.
 * O custo real (usageTotalUsd) fica gravado na coleta e aparece na tela.
 */

export type Source = 'trends' | 'tiktok_tags' | 'reddit' | 'x' | 'tiktok' | 'amazon' | 'anuncios' | 'transparencia';
/** Fontes de assunto (as que o nicho escolhe e a coleta semanal roda). */
export const SOURCES: Source[] = ['trends', 'tiktok_tags', 'tiktok', 'reddit', 'x', 'amazon'];
/** Fontes que não dependem do nicho (servem a todos): a coleta mais nova do usuário vale para qualquer nicho. */
export const SHARED: Source[] = ['tiktok_tags'];
export const ALL_SOURCES: Source[] = [...SOURCES, 'anuncios', 'transparencia'];
export const SOURCE_PT: Record<Source, string> = { trends: 'Google Trends', tiktok_tags: 'TikTok em alta (Saúde)', reddit: 'Reddit', x: 'X (Twitter)', tiktok: 'TikTok', amazon: 'Amazon', anuncios: 'Quem anuncia no Google', transparencia: 'Ads Transparency' };

const API = 'https://api.apify.com/v2';
/** Teto de gasto de cada coleta, em dólar. */
const MAX_USD: Record<Source, number> = { trends: 0.3, tiktok_tags: 0.3, reddit: 0.3, x: 0.15, tiktok: 0.4, amazon: 0.4, anuncios: 0.5, transparencia: 0.1 };
// (O coletor do Google não aceita teto abaixo de US$ 0,50; o gasto real fica em ~US$ 0,011 por palavra.)
/** Quantas buscas cada fonte aceita numa coleta. */
export const MAX_QUERIES: Record<Source, number> = { trends: 5, tiktok_tags: 1, reddit: 3, x: 3, tiktok: 3, amazon: 3, anuncios: 15, transparencia: 1 };

export const apifyEnabled = () => !!process.env.APIFY_TOKEN;

interface Spec { actor: string; maxItems: number; input: (queries: string[]) => any }
const SPECS: Record<Source, Spec> = {
  trends: {
    actor: 'apify~google-trends-scraper', maxItems: 5,
    input: q => ({ searchTerms: q.slice(0, 5), isMultiple: false, timeRange: 'today 3-m', geo: 'US', maxItems: q.slice(0, 5).length }),
  },
  // automation-lab: busca sem login no Reddit (o trudax passou a exigir sessão). US$ 0,00115 por post.
  reddit: {
    actor: 'automation-lab~reddit-scraper', maxItems: 120,
    input: q => ({
      searchQuery: q[0], searchQueries: q.slice(1, 3), sort: 'relevance', timeFilter: 'year', maxPostsPerSource: 40,
      includeComments: false, includeNsfw: false, deduplicatePosts: true,
    }),
  },
  // Hashtags em alta na área de Saúde do TikTok (Creative Center), EUA, 7 dias: ~US$ 0,18 por coleta.
  tiktok_tags: {
    actor: 'data_xplorer~tiktok-trends', maxItems: 100,
    input: () => ({ trendType: 'hashtags', countryCode: 'US', hashtagPeriod: '7', industryId: '29000000000', maxItems: 100 }),
  },
  // Vídeos do último mês sobre o assunto: ~US$ 0,005 por vídeo.
  tiktok: {
    actor: 'clockworks~tiktok-scraper', maxItems: 45,
    input: q => ({ searchQueries: q.slice(0, 3), resultsPerPage: 15, searchSection: '/video', videoSearchDateFilter: 'PAST_MONTH' }),
  },
  // Tweet Scraper V2: cada busca precisa de pelo menos 50 tweets; US$ 0,40 por mil.
  x: {
    actor: 'apidojo~tweet-scraper', maxItems: 150,
    input: q => ({ searchTerms: q.slice(0, 3), sort: 'Top', tweetLanguage: 'en', maxItems: 150, includeSearchTerms: true }),
  },
  // Página de resultados do Google com o adicional de anúncios: ~US$ 0,011 por palavra.
  anuncios: {
    actor: 'apify~google-search-scraper', maxItems: 15,
    input: q => ({
      queries: q.slice(0, 15).join('\n'), maxPagesPerQuery: 1, focusOnPaidAds: true, countryCode: 'us', searchLanguage: 'en', languageCode: 'en',
      mobileResults: false, saveHtml: false, saveHtmlToKeyValueStore: false, includeIcons: false, includeUnfilteredResults: false,
    }),
  },
  // Central de Transparência pelo site do anunciante, só anúncios de pesquisa nos EUA: US$ 0,0015 por anúncio.
  transparencia: {
    actor: 'solidcode~ads-transparency-scraper', maxItems: 60,
    input: q => ({ searchQuery: q[0], maxResults: 60, platform: 'google_search', region: 'US' }),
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
  return `A Apify recusou a coleta (${status}${body?.error?.message ? `: ${cut(body.error.message, 160)}` : ''}).`;
}

/** Começa a coleta de uma fonte. Devolve o id da coleta no banco. */
export async function startRun(userId: string, nicheId: string, source: Source, queries: string[]): Promise<string> {
  if (!apifyEnabled()) throw new Error('A Apify ainda não está ligada (falta o APIFY_TOKEN no servidor).');
  const q = source === 'tiktok_tags' ? ['saude'] : [...new Set(queries.map(x => x.trim()).filter(Boolean))].slice(0, MAX_QUERIES[source]);
  if (!q.length) throw new Error(source === 'transparencia' ? 'Diga o site do anunciante.' : 'Diga o que buscar (pelo menos uma palavra).');
  const spec = SPECS[source];
  const db = supabaseAdmin();
  const { data: run, error } = await db.from('term_market_runs').insert({ user_id: userId, niche_id: nicheId, source, queries: q, status: 'rodando' }).select('id').single();
  if (error) throw new Error(error.message);
  try {
    const call = (max: number) => {
      const params = new URLSearchParams({ maxItems: String(spec.maxItems), maxTotalChargeUsd: String(max), timeout: '600' });
      return apify(`/actors/${spec.actor}/runs?${params}`, { method: 'POST', body: JSON.stringify(spec.input(q)) });
    };
    // Alguns coletores não aceitam teto abaixo de um mínimo (ex.: US$ 0,50): sobe para o mínimo pedido.
    // O gasto real continua o dos itens coletados (maxItems segura a quantidade).
    const body = await call(MAX_USD[source]).catch(async (e: Error) => {
      const min = /minimum of \$([\d.]+)/.exec(e.message);
      if (!min || Number(min[1]) > 1) throw e;
      return call(Number(min[1]));
    });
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
  let q = db.from('term_market_runs').select('id, niche_id, source, queries, apify_run_id, started_at').eq('status', 'rodando').order('started_at').limit(20);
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
      if (run.status !== 'SUCCEEDED') throw new Error(run.status === 'TIMED-OUT' ? 'A coleta passou do tempo na Apify.' : `A coleta falhou na Apify${run.statusMessage ? `: ${cut(run.statusMessage, 160)}` : '.'}`);
      const items = await apify(`/datasets/${run.defaultDatasetId}/items?clean=true&format=json&limit=300`);
      const rows = (Array.isArray(items) ? items : []).map((it: any) => normalize(r.source as Source, it, r.queries || [])).filter(Boolean).map((x: any) => ({ ...x, run_id: r.id, niche_id: r.niche_id, source: r.source }));
      if (rows.length) await db.from('term_market_items').insert(rows);
      await db.from('term_market_runs').update({ status: 'pronta', items: rows.length, cost_usd: Number(run.usageTotalUsd) || null, finished_at: new Date().toISOString() }).eq('id', r.id);
    } catch (e: any) {
      await db.from('term_market_runs').update({ status: 'erro', error: e.message, finished_at: new Date().toISOString() }).eq('id', r.id);
    }
  }
  return { checked };
}

const num = (v: any) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
/** Alguns atores devolvem emoji como texto escapado ("\\ud83d\\udd0d"); volta a ser o caractere. */
export const unescapeText = (s: any) => String(s || '').replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
const cut = (s: any, max: number) => { const t = unescapeText(s).replace(/\s+/g, ' ').trim(); return t.length > max ? `${t.slice(0, max)}…` : t; };
/** O texto fala de alguma das buscas? Pelo menos 2 palavras dela (ou todas, se tiver menos). */
function about(text: string, queries: string[]) {
  const t = ` ${words(text).join(' ')} `;
  return queries.some(q => {
    const ws = words(q).filter(w => !isStop(w));
    const hits = ws.filter(w => t.includes(` ${w}`)).length;
    return ws.length > 0 && hits >= Math.min(2, ws.length);
  });
}

/** "https://www.foo.com/x" ou "foo.com › bar" → "foo.com". */
export const domainOf = (v: any) => {
  const t = String(v || '').trim().split(/\s|›/)[0];
  if (!t) return '';
  try { return new URL(/^https?:/.test(t) ? t : `https://${t}`).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; }
};
const iso = (v: any) => { if (!v) return null; const d = typeof v === 'number' ? new Date(v * (v < 1e12 ? 1000 : 1)) : new Date(v); return Number.isNaN(d.getTime()) ? null : d.toISOString(); };

/** O que importa de cada item, por fonte. */
export function normalize(source: Source, it: any, queries: string[]): any | null {
  if (!it || it.errorCode || it.error) return null;
  if (source === 'tiktok_tags') {
    const tag = String(it.Hashtag || '').replace(/^#/, '').toLowerCase();
    if (!tag) return null;
    return {
      query: null, title: tag, url: it['TikTok URL'] || null, posted_at: null,
      metrics: { rank: num(it.Rank), posts: num(it.Posts), views: num(it['Video Views']), direction: it['Trend Direction'] || null, series: (it['Trend Data'] || []).map((p: any) => Math.round(num(p.value))) },
    };
  }
  if (source === 'x') {
    if ((it.type && it.type !== 'tweet') || !it.text) return null;
    return {
      query: it.searchTermIndex !== undefined ? queries[it.searchTermIndex] || null : (it.searchTerm || null), title: cut(it.text, 300), url: it.url || null, posted_at: iso(it.createdAt),
      metrics: { likes: num(it.likeCount), retweets: num(it.retweetCount), replies: num(it.replyCount), views: num(it.viewCount), author: it.author?.userName || null },
    };
  }
  if (source === 'anuncios') {
    const term = String(it.searchQuery?.term || '').trim();
    if (!term) return null;
    const ads = (it.paidResults || []).map((a: any) => ({
      title: cut(a.title, 120), domain: domainOf(a.url) || domainOf(a.displayedUrl), url: a.url || null, shown: cut(a.displayedUrl, 80), text: cut(a.description, 200), position: num(a.adPosition) || null,
    })).filter((a: any) => a.domain);
    return {
      query: term, title: term, url: null, posted_at: null,
      metrics: { ads, advertisers: new Set(ads.map((a: any) => a.domain)).size, products: (it.paidProducts || []).length, device: it.searchQuery?.device || 'DESKTOP' },
    };
  }
  if (source === 'transparencia') {
    if (!it.creativeId) return null;
    return {
      query: queries[0] || null, title: cut(it.advertiserName, 120), url: it.adUrl || null, posted_at: iso(it.firstShown),
      metrics: { advertiser_id: it.advertiserId || null, format: it.adFormat || null, first: it.firstShown || null, last: it.lastShown || null, days: num(it.approxDaysShown) || null },
    };
  }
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
    if ((it.type && it.type !== 'post') || !it.title) return null;
    // A busca do Reddit devolve muito post solto ("baking" → receitas de bolo): fica só o que fala do assunto.
    if (!about(`${it.title} ${it.selfText || ''}`, queries)) return null;
    return {
      query: queries.find(q => about(`${it.title} ${it.selfText || ''}`, [q])) || null, title: cut(it.title, 300), url: it.url || (it.permalink ? `https://www.reddit.com${it.permalink}` : null), posted_at: iso(it.createdAt),
      metrics: { community: it.subreddit || null, upvotes: num(it.score), comments: num(it.numComments), body: cut(it.selfText, 400) },
    };
  }
  if (source === 'tiktok') {
    return {
      query: it.searchQuery || null, title: cut(it.text, 300), url: it.webVideoUrl || null, posted_at: iso(it.createTimeISO || it.createTime),
      metrics: { plays: num(it.playCount), likes: num(it.diggCount), comments: num(it.commentCount), shares: num(it.shareCount), hashtags: (it.hashtags || []).map((h: any) => String(h?.name || h || '')).filter(Boolean).slice(0, 10) },
    };
  }
  return {
    query: null, title: cut(it.title, 250), url: it.url || (it.asin ? `https://www.amazon.com/dp/${it.asin}` : null), posted_at: null,
    metrics: { price: num(it.price?.value) || null, currency: it.price?.currency || null, stars: num(it.stars) || null, reviews: num(it.reviewsCount), brand: it.brand || null, sponsored: !!it.isSponsored, bestseller: !!it.bestsellerBadge },
  };
}

/** Resumo da última coleta de cada fonte do nicho, para a tela e para a IA. */
export async function marketSummary(nicheId: string) {
  const db = supabaseAdmin();
  const { data: runs } = await db.from('term_market_runs').select('id, source, queries, status, error, items, cost_usd, started_at, finished_at')
    .eq('niche_id', nicheId).order('started_at', { ascending: false }).limit(120);
  const latest: Record<string, any> = {};
  for (const r of runs || []) if (r.status === 'pronta' && SOURCES.includes(r.source as Source) && !latest[r.source]) latest[r.source] = r;
  // Fontes que servem a todos os nichos: vale a coleta mais nova do usuário, de qualquer nicho.
  const missing = SHARED.filter(x => !latest[x]);
  if (missing.length) {
    const { data: n } = await db.from('term_niches').select('user_id').eq('id', nicheId).single();
    if (n) for (const src of missing) {
      const { data: r } = await db.from('term_market_runs').select('id, source, queries, status, error, items, cost_usd, started_at, finished_at')
        .eq('user_id', n.user_id).eq('source', src).eq('status', 'pronta').order('started_at', { ascending: false }).limit(1);
      if (r?.[0]) latest[src] = r[0];
    }
  }
  const open = (runs || []).filter(r => r.status === 'rodando');
  // Só o erro que ainda vale: uma coleta da mesma fonte que deu certo depois apaga o aviso.
  const errors = (runs || []).filter(r => r.status === 'erro' && !(runs || []).some(o => o.source === r.source && o.status === 'pronta' && o.started_at > r.started_at)).slice(0, 3);
  const ids = Object.values(latest).map((r: any) => r.id);
  const { data: items } = ids.length ? await db.from('term_market_items').select('run_id, source, query, title, url, metrics, posted_at').in('run_id', ids).limit(1200) : { data: [] as any[] };
  const of = (s: Source) => (items || []).filter(i => i.source === s).map(i => ({ ...i, title: unescapeText(i.title) }));
  const month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0);
  const spentMonth = (runs || []).filter(r => r.started_at >= month.toISOString()).reduce((s, r) => s + num(r.cost_usd), 0);

  const trends = of('trends').map(i => ({ query: i.title, change_pct: i.metrics?.change_pct ?? null, series: (i.metrics?.series || []).slice(-26), rising: i.metrics?.rising || [], top: i.metrics?.top || [] }));
  const reddit = of('reddit');
  const communities = new Map<string, number>();
  for (const p of reddit) if (p.metrics?.community) communities.set(p.metrics.community, (communities.get(p.metrics.community) || 0) + 1);
  const tiktok = of('tiktok');
  const tags = new Map<string, number>();
  for (const v of tiktok) for (const h of v.metrics?.hashtags || []) tags.set(h, (tags.get(h) || 0) + num(v.metrics?.plays));
  const x = of('x');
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
    tiktok_tags: of('tiktok_tags').sort((a, b) => num(a.metrics?.rank) - num(b.metrics?.rank))
      .map(t => ({ tag: t.title, url: t.url, rank: num(t.metrics?.rank), views: num(t.metrics?.views), posts: num(t.metrics?.posts), direction: t.metrics?.direction || null, series: t.metrics?.series || [] })),
    x: {
      tweets: x.length,
      top: [...x].sort((a, b) => num(b.metrics?.likes) + num(b.metrics?.retweets) * 2 - num(a.metrics?.likes) - num(a.metrics?.retweets) * 2).slice(0, 12)
        .map(t => ({ title: t.title, url: t.url, likes: num(t.metrics?.likes), retweets: num(t.metrics?.retweets), replies: num(t.metrics?.replies), author: t.metrics?.author, at: t.posted_at })),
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
    // Hashtags em alta servem a todos os nichos: uma coleta por semana por usuário.
    const { data: shared } = await db.from('term_market_runs').select('source').eq('user_id', n.user_id).in('source', SHARED).gte('started_at', weekAgo);
    for (const r of shared || []) done.add(r.source);
    const next = (n.market_sources || []).find((s: string) => SOURCES.includes(s as Source) && !done.has(s));
    if (!next) continue;
    try { await startRun(n.user_id, n.id, next as Source, n.market_queries); report.started.push(`${n.id}:${next}`); }
    catch (e: any) { report.started.push(`${n.id}:${next}:erro ${e.message}`); }
    break;
  }
  return report;
}

/**
 * Concorrência no Google: a coleta mais nova de cada palavra (anúncios na
 * página de resultados) e de cada site (Ads Transparency), dos últimos 60 dias.
 */
export async function competitionSummary(nicheId: string) {
  const db = supabaseAdmin();
  const since = new Date(Date.now() - 60 * 24 * 3600 * 1000).toISOString();
  const { data: runs } = await db.from('term_market_runs').select('id, source, queries, finished_at, started_at')
    .eq('niche_id', nicheId).in('source', ['anuncios', 'transparencia']).eq('status', 'pronta').gte('started_at', since).order('started_at', { ascending: false }).limit(60);
  const ids = (runs || []).map(r => r.id);
  const when = new Map((runs || []).map(r => [r.id, r.finished_at || r.started_at]));
  const { data: items } = ids.length ? await db.from('term_market_items').select('run_id, source, query, title, url, metrics').in('run_id', ids).limit(3000) : { data: [] as any[] };
  const order = new Map(ids.map((id, i) => [id, i]));
  const sorted = [...(items || [])].sort((a, b) => (order.get(a.run_id) ?? 0) - (order.get(b.run_id) ?? 0));

  // Palavras: fica a leitura mais nova de cada uma.
  const keywords = new Map<string, any>();
  for (const i of sorted) {
    if (i.source !== 'anuncios') continue;
    const k = String(i.query || '').toLowerCase().trim();
    if (!k || keywords.has(k)) continue;
    keywords.set(k, { keyword: i.query, at: when.get(i.run_id), advertisers: num(i.metrics?.advertisers), products: num(i.metrics?.products), ads: i.metrics?.ads || [] });
  }
  // Anunciantes: em quantas palavras aparecem e em que posição.
  const adv = new Map<string, { domain: string; keywords: string[]; top: number; titles: string[] }>();
  for (const k of keywords.values()) for (const a of k.ads) {
    if (!adv.has(a.domain)) adv.set(a.domain, { domain: a.domain, keywords: [], top: 0, titles: [] });
    const x = adv.get(a.domain)!;
    if (!x.keywords.includes(k.keyword)) x.keywords.push(k.keyword);
    if (a.position === 1) x.top++;
    if (x.titles.length < 3 && a.title && !x.titles.includes(a.title)) x.titles.push(a.title);
  }
  // Transparency: o retrato mais novo de cada site.
  const seenRun = new Map<string, string>();
  const transp = new Map<string, any>();
  for (const i of sorted) {
    if (i.source !== 'transparencia') continue;
    const d = domainOf(i.query) || String(i.query || '').toLowerCase();
    if (!d) continue;
    if (!seenRun.has(d)) seenRun.set(d, i.run_id);
    if (seenRun.get(d) !== i.run_id) continue;
    if (!transp.has(d)) transp.set(d, { domain: d, at: when.get(i.run_id), names: new Set<string>(), ads: 0, active7: 0, first: null as string | null, longest: 0 });
    const t = transp.get(d);
    t.ads++;
    if (i.title) t.names.add(i.title);
    const last = i.metrics?.last ? new Date(i.metrics.last).getTime() : 0;
    if (last && Date.now() - last < 7 * 24 * 3600 * 1000) t.active7++;
    if (i.metrics?.first && (!t.first || i.metrics.first < t.first)) t.first = i.metrics.first;
    t.longest = Math.max(t.longest, num(i.metrics?.days));
  }
  const transparency = Object.fromEntries([...transp].map(([d, t]) => [d, { ...t, names: [...t.names].slice(0, 3) }]));
  return {
    keywords: [...keywords.values()].sort((a, b) => b.advertisers - a.advertisers),
    advertisers: [...adv.values()].sort((a, b) => b.keywords.length - a.keywords.length || b.top - a.top).slice(0, 30)
      .map(a => ({ ...a, transparency: transparency[a.domain] || null })),
    transparency,
  };
}
