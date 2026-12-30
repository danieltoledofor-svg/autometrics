import { supabaseAdmin } from '@/lib/googleAds/server';
import { isStop, words } from './text';

/**
 * Mercado fora do Google, pela Apify (apify.com).
 *
 * Assuntos: Google Trends, Reddit, X (Twitter), TikTok e Amazon.
 * Concorrência no Google:
 *   anuncios      = os anúncios pagos que o Google mostra para cada palavra
 *                   (celular, no país e língua do nicho): quem anuncia agora;
 *   transparencia = Central de Transparência de Anúncios do Google, pelo site do
 *                   anunciante: quantos anúncios de pesquisa e há quanto tempo.
 *                   (A busca de lá acha anunciante por nome ou site, não pela
 *                   palavra que a pessoa digita. Por isso, quando a leitura das
 *                   palavras termina, os maiores anunciantes que apareceram vão
 *                   sozinhos para o Transparency: followTransparency.)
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

export type Source = 'trends' | 'tiktok_tags' | 'reddit' | 'x' | 'tiktok' | 'amazon' | 'youtube' | 'anuncios' | 'transparencia';
/** Fontes de assunto (as que o nicho escolhe e a coleta semanal roda). */
export const SOURCES: Source[] = ['trends', 'tiktok_tags', 'tiktok', 'reddit', 'x', 'amazon'];
/** Fontes que não dependem do nicho (servem a todos): a coleta mais nova do usuário vale para qualquer nicho. */
export const SHARED: Source[] = ['tiktok_tags'];
/** YouTube só é coletado pelas tendências da aba Páginas; não entra na coleta semanal nem na lista de fontes da aba Termos. */
export const ALL_SOURCES: Source[] = [...SOURCES, 'youtube', 'anuncios', 'transparencia'];
export const SOURCE_PT: Record<Source, string> = { trends: 'Google Trends', tiktok_tags: 'TikTok em alta (Saúde)', reddit: 'Reddit', x: 'X (Twitter)', tiktok: 'TikTok', amazon: 'Amazon', youtube: 'YouTube', anuncios: 'Quem anuncia no Google', transparencia: 'Ads Transparency' };

const API = 'https://api.apify.com/v2';
/** Teto de gasto de cada coleta, em dólar. */
const MAX_USD: Record<Source, number> = { trends: 0.3, tiktok_tags: 0.3, reddit: 0.3, x: 0.15, tiktok: 0.4, amazon: 0.4, youtube: 0.25, anuncios: 0.15, transparencia: 0.1 };
// (O coletor do Google não aceita teto abaixo de US$ 0,50; o gasto real fica em ~US$ 0,011 por palavra.)
/** Quantas buscas cada fonte aceita numa coleta. */
export const MAX_QUERIES: Record<Source, number> = { trends: 5, tiktok_tags: 1, reddit: 3, x: 3, tiktok: 3, amazon: 3, youtube: 3, anuncios: 3, transparencia: 1 }
/** Palavras por pedido de "quem anuncia": o plano grátis da Apify lê 3 por coleta, então viram até 3 coletas por país. */
export const ANUNCIOS_WORDS = 9;;

export const apifyEnabled = () => !!process.env.APIFY_TOKEN;

/** Países que a tela oferece. amazon = domínio da Amazon local (sem domínio: amazon.com entregando no país). */
export const COUNTRIES: { code: string; name: string; amazon?: string }[] = [
  { code: 'US', name: 'Estados Unidos', amazon: 'com' }, { code: 'CA', name: 'Canadá', amazon: 'ca' }, { code: 'GB', name: 'Reino Unido', amazon: 'co.uk' },
  { code: 'AU', name: 'Austrália', amazon: 'com.au' }, { code: 'IE', name: 'Irlanda', amazon: 'ie' }, { code: 'NZ', name: 'Nova Zelândia' },
  { code: 'MX', name: 'México', amazon: 'com.mx' }, { code: 'ES', name: 'Espanha', amazon: 'es' }, { code: 'AR', name: 'Argentina' },
  { code: 'CO', name: 'Colômbia' }, { code: 'CL', name: 'Chile' }, { code: 'BR', name: 'Brasil', amazon: 'com.br' }, { code: 'PT', name: 'Portugal' },
  { code: 'DE', name: 'Alemanha', amazon: 'de' }, { code: 'AT', name: 'Áustria' }, { code: 'CH', name: 'Suíça' }, { code: 'FR', name: 'França', amazon: 'fr' },
  { code: 'IT', name: 'Itália', amazon: 'it' }, { code: 'NL', name: 'Holanda', amazon: 'nl' }, { code: 'BE', name: 'Bélgica', amazon: 'com.be' },
];
export const LANGS: { code: string; name: string }[] = [
  { code: 'en', name: 'Inglês' }, { code: 'es', name: 'Espanhol' }, { code: 'pt', name: 'Português' }, { code: 'de', name: 'Alemão' }, { code: 'fr', name: 'Francês' }, { code: 'it', name: 'Italiano' },
];
/** Categorias do TikTok em alta (Creative Center). Vazio = todas. */
export const TIKTOK_CATS: { id: string; name: string }[] = [
  { id: '29000000000', name: 'Saúde' }, { id: '14000000000', name: 'Beleza e cuidados pessoais' }, { id: '18000000000', name: 'Produtos para casa' },
  { id: '21000000000', name: 'Reforma e casa' }, { id: '15000000000', name: 'Tecnologia e eletrônicos' }, { id: '27000000000', name: 'Comida e bebida' },
  { id: '28000000000', name: 'Esporte e ar livre' }, { id: '19000000000', name: 'Pets' }, { id: '22000000000', name: 'Roupas e acessórios' },
  { id: '12000000000', name: 'Bebês e crianças' }, { id: '', name: 'Todas as categorias' },
];
/** Países em que o TikTok em alta tem lista própria. */
const TIKTOK_TAG_COUNTRIES = new Set(['US', 'FR', 'DE', 'IT', 'ES', 'GB', 'AR', 'AU', 'BR', 'CA', 'CO', 'MX']);
export const MAX_COUNTRIES = 3;
/** Fontes que coletam um país por vez; as outras (Reddit, X) não separam por país, só pela língua. */
export const PER_COUNTRY: Source[] = ['trends', 'tiktok_tags', 'tiktok', 'amazon', 'anuncios', 'transparencia'];
export const isCountry = (c: any) => COUNTRIES.some(x => x.code === c);
export const isLang = (l: any) => LANGS.some(x => x.code === l);

/** Onde e em que língua coletar. */
export interface Scope { countries: string[]; lang: string; tiktok: string }
export const scopeOf = (n: any): Scope => {
  const countries = (Array.isArray(n?.market_countries) ? n.market_countries : []).filter(isCountry).slice(0, MAX_COUNTRIES);
  // Sem escolha salva: Saúde para Nutra, todas as categorias para E-com.
  return { countries: countries.length ? countries : ['US'], lang: isLang(n?.market_lang) ? n.market_lang : 'en', tiktok: typeof n?.market_tiktok === 'string' ? n.market_tiktok : n?.category === 'ecom' ? '' : '29000000000' };
};
/** País da coleta (as antigas, sem país, eram dos EUA). */
export const runCountry = (r: { source: string; country?: string | null }) => (PER_COUNTRY.includes(r.source as Source) ? r.country || 'US' : null);
/** A coleta vale para este alcance? */
export const inScope = (r: { source: string; country?: string | null; lang?: string | null; queries?: string[] }, sc: Scope) => {
  const c = runCountry(r);
  if (c && !sc.countries.includes(c)) return false;
  if (r.source === 'tiktok_tags') return (r.queries?.[0] ?? '29000000000') === sc.tiktok || (r.queries?.[0] === 'saude' && sc.tiktok === '29000000000');
  return (r.lang || 'en') === sc.lang;
};

interface Ctx { country: string | null; lang: string }
interface Spec { actor: string; maxItems: number; input: (queries: string[], c: Ctx) => any }
const SPECS: Record<Source, Spec> = {
  trends: {
    actor: 'apify~google-trends-scraper', maxItems: 5,
    input: (q, c) => ({ searchTerms: q.slice(0, 5), isMultiple: false, timeRange: 'today 3-m', geo: c.country || 'US', maxItems: q.slice(0, 5).length }),
  },
  // automation-lab: busca sem login no Reddit (o trudax passou a exigir sessão). US$ 0,00115 por post.
  reddit: {
    actor: 'automation-lab~reddit-scraper', maxItems: 120,
    input: q => ({
      searchQuery: q[0], searchQueries: q.slice(1, 3), sort: 'relevance', timeFilter: 'year', maxPostsPerSource: 40,
      includeComments: false, includeNsfw: false, deduplicatePosts: true,
    }),
  },
  // Hashtags em alta numa categoria do TikTok (Creative Center), por país, 7 dias: ~US$ 0,18 por coleta.
  // A "busca" guardada é o id da categoria (vazio = todas).
  tiktok_tags: {
    actor: 'data_xplorer~tiktok-trends', maxItems: 100,
    input: (q, c) => ({ trendType: 'hashtags', countryCode: c.country || 'US', hashtagPeriod: '7', industryId: q[0] === 'saude' ? '29000000000' : q[0] || '', maxItems: 100 }),
  },
  // Vídeos do último mês sobre o assunto: ~US$ 0,005 por vídeo.
  tiktok: {
    actor: 'clockworks~tiktok-scraper', maxItems: 45,
    input: (q, c) => ({ searchQueries: q.slice(0, 3), resultsPerPage: 15, searchSection: '/video', videoSearchDateFilter: 'PAST_MONTH', proxyCountryCode: c.country || 'None' }),
  },
  // Vídeos e Shorts do último mês, dos mais vistos para os menos: ~US$ 0,004 por vídeo.
  youtube: {
    actor: 'streamers~youtube-scraper', maxItems: 45,
    input: q => ({ searchQueries: q.slice(0, 3), maxResults: 10, maxResultsShorts: 5, maxResultStreams: 0, dateFilter: 'month', sortingOrder: 'views' }),
  },
  // Tweet Scraper V2: cada busca precisa de pelo menos 50 tweets; US$ 0,40 por mil.
  x: {
    actor: 'apidojo~tweet-scraper', maxItems: 150,
    input: (q, c) => ({ searchTerms: q.slice(0, 3), sort: 'Top', tweetLanguage: c.lang, maxItems: 150, includeSearchTerms: true }),
  },
  // Anúncios pagos da página do Google, no celular (onde o Google mais mostra anúncio a coletor):
  // US$ 0,012 por anúncio achado; palavra sem anúncio não custa. No plano grátis: 3 palavras e
  // 10 anúncios por coleta. Cada leitura é uma foto do leilão (muitas vezes vem sem anúncio).
  anuncios: {
    actor: 'khadinakbar~google-ads-scraper', maxItems: 10,
    input: (q, c) => ({ queries: q.slice(0, 3), countryCode: (c.country || 'US').toLowerCase(), languageCode: c.lang, device: 'mobile', maxAdsPerQuery: 3, maxPagesPerQuery: 1, includeBottomAds: true }),
  },
  // Central de Transparência pelo site do anunciante, só anúncios de pesquisa nos EUA: US$ 0,0015 por anúncio.
  transparencia: {
    actor: 'solidcode~ads-transparency-scraper', maxItems: 60,
    input: (q, c) => ({ searchQuery: q[0], maxResults: 60, platform: 'google_search', region: c.country || 'US' }),
  },
  amazon: {
    actor: 'junglee~amazon-crawler', maxItems: 45,
    // Amazon do país (amazon.de, amazon.com.mx…); sem Amazon local, amazon.com entregando no país. Língua quando o domínio aceita.
    input: (q, c) => {
      const dom = COUNTRIES.find(x => x.code === c.country)?.amazon || 'com';
      return {
        categoryOrProductUrls: q.slice(0, 3).map(x => ({ url: `https://www.amazon.${dom}/s?k=${encodeURIComponent(x)}` })),
        maxItemsPerStartUrl: 15, maxSearchPagesPerStartUrl: 1, scrapeProductDetails: false,
        // Entrega no país só quando não há Amazon local (o domínio local já mostra o país; a entrega encarece a coleta).
        language: c.lang, ...(c.country && !COUNTRIES.find(x => x.code === c.country)?.amazon ? { countryCode: c.country } : {}),
      };
    },
  },
};

export async function apify(path: string, init: RequestInit = {}) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.APIFY_TOKEN}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
    signal: AbortSignal.timeout(20_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(explain(res.status, body));
  return body;
}

/** Limite de memória ou de coletas simultâneas do plano (o grátis roda 5 por vez, 16 GB). */
const BUSY = /memory|concurrent|too many (actor )?(runs|jobs)/i;
const BUSY_PT = 'A Apify está com coletas demais ao mesmo tempo.';

/** Erro da Apify em português. */
function explain(status: number, body: any): string {
  const msg = String(body?.error?.message || body?.error?.type || '');
  if (status === 401) return 'A chave da Apify não vale. Confira o APIFY_TOKEN.';
  if (BUSY.test(msg)) return 'A Apify está com coletas demais ao mesmo tempo.';
  if (status === 402 || /credit|usage/i.test(msg)) return 'Acabou o crédito do mês na Apify.';
  if (status === 404) return 'A Apify não achou este coletor.';
  return `A Apify recusou a coleta (${status}${body?.error?.message ? `: ${cut(body.error.message, 160)}` : ''}).`;
}

/** Manda a coleta para a Apify e guarda o id dela. */
async function launch(r: { id: string; source: Source; queries: string[]; country: string | null; lang: string }) {
  const spec = SPECS[r.source];
  const call = (max: number) => {
    const params = new URLSearchParams({ maxItems: String(spec.maxItems), maxTotalChargeUsd: String(max), timeout: '600' });
    return apify(`/actors/${spec.actor}/runs?${params}`, { method: 'POST', body: JSON.stringify(spec.input(r.queries, { country: r.country, lang: r.lang })) });
  };
  // Alguns coletores não aceitam teto abaixo de um mínimo (ex.: US$ 0,50): sobe para o mínimo pedido.
  // O gasto real continua o dos itens coletados (maxItems segura a quantidade).
  const body = await call(MAX_USD[r.source]).catch(async (e: Error) => {
    const min = /minimum of \$([\d.]+)/.exec(e.message);
    if (!min || Number(min[1]) > 1) throw e;
    return call(Number(min[1]));
  });
  await supabaseAdmin().from('term_market_runs').update({ apify_run_id: body?.data?.id || null, status: 'rodando', started_at: new Date().toISOString() }).eq('id', r.id);
}

/** Começa a coleta de uma fonte. Devolve o id da coleta no banco. */
export async function startRun(userId: string, nicheId: string, source: Source, queries: string[], ctx: Ctx = { country: 'US', lang: 'en' }): Promise<string> {
  if (!apifyEnabled()) throw new Error('A Apify ainda não está ligada (falta o APIFY_TOKEN no servidor).');
  const q = source === 'tiktok_tags' ? [queries[0] ?? '29000000000'] : [...new Set(queries.map(x => x.trim()).filter(Boolean))].slice(0, MAX_QUERIES[source]);
  if (!q.length || (source !== 'tiktok_tags' && !q[0])) throw new Error(source === 'transparencia' ? 'Diga o site do anunciante.' : 'Diga o que buscar (pelo menos uma palavra).');
  const db = supabaseAdmin();
  const country = PER_COUNTRY.includes(source) ? ctx.country || 'US' : null;
  const row = { user_id: userId, niche_id: nicheId, source, queries: q, status: 'rodando' };
  let { data: run, error } = await db.from('term_market_runs').insert({ ...row, country, lang: ctx.lang }).select('id').single();
  if (error && /country|lang/.test(error.message)) {
    // Sem migration_termos_paises.sql: só EUA em inglês.
    if ((country && country !== 'US') || ctx.lang !== 'en') throw new Error('Para coletar em outro país ou língua, rode migration_termos_paises.sql no SQL Editor do Supabase.');
    ({ data: run, error } = await db.from('term_market_runs').insert(row).select('id').single());
  }
  if (error || !run) throw new Error(error?.message || 'A coleta não foi criada.');
  await launch({ id: run.id, source, queries: q, country, lang: ctx.lang }).catch(async (e: Error) => {
    // Acima do limite do plano: espera na fila e começa quando outra coleta terminar (checkRuns).
    if (e.message === BUSY_PT) { await db.from('term_market_runs').update({ status: 'fila' }).eq('id', run.id); return; }
    await db.from('term_market_runs').update({ status: 'erro', error: e.message, finished_at: new Date().toISOString() }).eq('id', run.id);
    throw e;
  });
  return run.id;
}

/**
 * Coleta de várias fontes no alcance do nicho: uma coleta por país nas fontes
 * que separam por país (Trends, TikTok, Amazon…), uma só nas outras (Reddit, X).
 */
export async function startCollect(userId: string, nicheId: string, sources: Source[], queries: string[], sc: Scope) {
  const started: string[] = [], errors: string[] = [];
  for (const src of sources) {
    const countries = PER_COUNTRY.includes(src) ? sc.countries.filter(c => src !== 'tiktok_tags' || TIKTOK_TAG_COUNTRIES.has(c)) : [null];
    if (!countries.length) { errors.push(`${SOURCE_PT[src]}: o TikTok não tem lista de alta para ${sc.countries.join(', ')}.`); continue; }
    // "Quem anuncia": 3 palavras por coleta (limite do plano grátis).
    const batches = src === 'tiktok_tags' ? [[sc.tiktok]]
      : src === 'anuncios' ? Array.from({ length: Math.ceil(Math.min(queries.length, ANUNCIOS_WORDS) / 3) }, (_, i) => queries.slice(i * 3, i * 3 + 3))
      : [queries];
    for (const country of countries) {
      let ok = 0;
      for (const q of batches) {
        try { await startRun(userId, nicheId, src, q, { country, lang: sc.lang }); ok++; }
        catch (e: any) { errors.push(`${SOURCE_PT[src]}${country ? ` (${country})` : ''}: ${e.message}`); }
      }
      if (ok) started.push(`${SOURCE_PT[src]}${country ? ` (${country})` : ''}${batches.length > 1 ? ` · ${ok} coletas` : ''}`);
    }
  }
  return { started, errors };
}

/** Confere as coletas abertas (todas, ou só as de um nicho) e guarda o que terminou. */
export async function checkRuns(opts: { nicheId?: string; deadline?: number } = {}) {
  if (!apifyEnabled()) return { checked: 0 };
  const db = supabaseAdmin();
  // Primeiro as que estão rodando (liberam vaga), depois as da fila.
  const runs = (await selectRuns(cols => {
    let q = db.from('term_market_runs').select(`${cols}, niche_id, apify_run_id`).in('status', ['rodando', 'fila', 'iniciando', 'salvando']).order('started_at').limit(30);
    if (opts.nicheId) q = q.eq('niche_id', opts.nicheId);
    return q;
  })).sort((a, b) => (a.status === 'fila' ? 1 : 0) - (b.status === 'fila' ? 1 : 0));
  let checked = 0, busy = false;
  for (const r of runs || []) {
    if (opts.deadline && Date.now() > opts.deadline) break;
    checked++;
    // Pega por outra conferência: só vira erro se ficou presa (o servidor caiu no meio).
    if (r.status === 'iniciando' || r.status === 'salvando') {
      if (Date.now() - new Date(r.started_at).getTime() > 60 * 60 * 1000) await db.from('term_market_runs').update({ status: 'erro', error: 'A coleta travou ao salvar. Colete de novo.', finished_at: new Date().toISOString() }).eq('id', r.id).eq('status', r.status);
      continue;
    }
    if (r.status === 'fila') {
      if (busy) continue;
      // Pega a coleta da fila antes de mandar (a tela e o agendador conferem ao mesmo tempo: só um manda).
      const { data: mine } = await db.from('term_market_runs').update({ status: 'iniciando' }).eq('id', r.id).eq('status', 'fila').select('id');
      if (!mine?.length) continue;
      try { await launch({ id: r.id, source: r.source as Source, queries: r.queries || [], country: r.country ?? null, lang: r.lang || 'en' }); }
      catch (e: any) {
        if (e.message === BUSY_PT) {
          busy = true;
          await db.from('term_market_runs').update({ status: 'fila' }).eq('id', r.id);
          if (Date.now() - new Date(r.started_at).getTime() > 3 * 3600 * 1000) await db.from('term_market_runs').update({ status: 'erro', error: 'Ficou mais de 3 horas na fila da Apify.', finished_at: new Date().toISOString() }).eq('id', r.id);
        } else await db.from('term_market_runs').update({ status: 'erro', error: e.message, finished_at: new Date().toISOString() }).eq('id', r.id);
      }
      continue;
    }
    try {
      if (!r.apify_run_id) throw new Error('A coleta não chegou a começar na Apify.');
      const run = (await apify(`/actor-runs/${r.apify_run_id}`)).data || {};
      if (run.status === 'READY' || run.status === 'RUNNING') {
        if (Date.now() - new Date(r.started_at).getTime() > 40 * 60 * 1000) throw new Error('A coleta passou de 40 minutos e foi deixada de lado.');
        continue;
      }
      if (run.status !== 'SUCCEEDED') throw new Error(run.status === 'TIMED-OUT' ? 'A coleta passou do tempo na Apify.' : `A coleta falhou na Apify${run.statusMessage ? `: ${cut(run.statusMessage, 160)}` : '.'}`);
      // Pega a coleta antes de salvar: se a tela e o agendador chegam juntos, só um salva os itens.
      const { data: mine } = await db.from('term_market_runs').update({ status: 'salvando' }).eq('id', r.id).eq('status', 'rodando').select('id');
      if (!mine?.length) continue;
      const items = await apify(`/datasets/${run.defaultDatasetId}/items?clean=true&format=json&limit=300`);
      let rows = (Array.isArray(items) ? items : []).map((it: any) => normalize(r.source as Source, it, r.queries || [])).filter(Boolean);
      if (r.source === 'anuncios') rows = adsByKeyword(rows, r.queries || []);
      rows = rows.map((x: any) => ({ ...x, run_id: r.id, niche_id: r.niche_id, source: r.source }));
      if (rows.length) await db.from('term_market_items').insert(rows);
      await db.from('term_market_runs').update({ status: 'pronta', items: rows.length, cost_usd: Number(run.usageTotalUsd) || null, finished_at: new Date().toISOString() }).eq('id', r.id);
      if (r.source === 'anuncios') await followTransparency(r, rows).catch(() => null);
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

/** Data do YouTube: vem como data ou como "3 weeks ago". */
export function agoIso(v: any, now = Date.now()): string | null {
  const m = /^(?:streamed |premiered )?(\d+)\s+(minute|hour|day|week|month|year)s?\s+ago$/i.exec(String(v || '').trim());
  if (!m) return iso(v);
  const h: Record<string, number> = { minute: 1 / 60, hour: 1, day: 24, week: 168, month: 730, year: 8760 };
  return new Date(now - Number(m[1]) * h[m[2].toLowerCase()] * 3600_000).toISOString();
}

/** Anúncios achados → uma linha por palavra (também as que ficaram sem anúncio: zero anunciantes é informação). */
export function adsByKeyword(rows: any[], queries: string[]) {
  const by = new Map<string, any[]>(queries.map(q => [q.toLowerCase(), []]));
  const name = new Map(queries.map(q => [q.toLowerCase(), q]));
  for (const x of rows) {
    const k = String(x.query).toLowerCase();
    if (!by.has(k)) { by.set(k, []); name.set(k, x.query); }
    by.get(k)!.push(x.ad);
  }
  return [...by].map(([k, ads]) => ({
    query: name.get(k), title: name.get(k), url: null, posted_at: null,
    metrics: { ads, advertisers: new Set(ads.map(a => a.domain || a.advertiser)).size, products: 0, device: 'MOBILE' },
  }));
}

/** Lojas e plataformas enormes: o Transparency delas tem milhares de anúncios de tudo e não diz nada do nicho. */
const GIANTS = /(^|\.)(amazon|walmart|target|ebay|etsy|aliexpress|temu|shein|homedepot|lowes|bestbuy|costco|wayfair|google|youtube|facebook|apple|microsoft)\./;
/** Quantos anunciantes de cada leitura de palavras vão sozinhos para o Transparency. */
export const FOLLOW_MAX = 5;

/**
 * Depois de ler quem anuncia nas palavras: os maiores anunciantes (os que
 * aparecem em mais palavras e mais no topo) vão para o Ads Transparency, no
 * mesmo país, menos os já lidos nos últimos 7 dias.
 */
async function followTransparency(r: any, rows: any[]) {
  const country = r.country || 'US';
  const score = new Map<string, number>();
  for (const k of rows) for (const a of k.metrics?.ads || []) {
    if (!a.domain || GIANTS.test(a.domain)) continue;
    score.set(a.domain, (score.get(a.domain) || 0) + 10 + (a.position === 1 ? 3 : a.position ? 1 : 0));
  }
  if (!score.size) return;
  const db = supabaseAdmin();
  const weekAgo = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
  const recent = await selectRuns(cols => db.from('term_market_runs').select(cols).eq('niche_id', r.niche_id).eq('source', 'transparencia').in('status', ['pronta', 'rodando', 'fila', 'iniciando', 'salvando']).gte('started_at', weekAgo));
  const done = new Set(recent.filter(x => (runCountry(x) || 'US') === country).map(x => domainOf(x.queries?.[0])));
  const pick = [...score].sort((a, b) => b[1] - a[1]).map(([d]) => d).filter(d => !done.has(d)).slice(0, FOLLOW_MAX);
  const { data: run } = await db.from('term_market_runs').select('user_id').eq('id', r.id).single();
  if (!run) return;
  for (const d of pick) await startRun(run.user_id, r.niche_id, 'transparencia', [d], { country, lang: r.lang || 'en' }).catch(() => null);
}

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
    // Um item por anúncio; checkRuns junta por palavra (adsByKeyword).
    if (it.recordType && it.recordType !== 'ad') return null;
    const own = (v: any) => { const d = domainOf(v); return d && !/(^|\.)google\./.test(d) ? d : ''; };
    const domain = own(it.advertiserDomain) || own(it.displayUrl) || own(it.finalUrl);
    if (!it.query || (!domain && !it.advertiser)) return null;
    return {
      query: String(it.query), title: cut(it.title, 120), url: null, posted_at: null,
      ad: { title: cut(it.title, 120), domain: domain || null, advertiser: cut(it.advertiser, 80) || null, url: String(it.finalUrl || '').split('?')[0] || null, shown: cut(it.displayUrl, 80), text: cut(it.description, 200), position: it.position === 'top' ? num(it.rankInBlock) || null : null, block: it.position || null },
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
  if (source === 'youtube') {
    // Ordenada por views, a busca traz vídeo de outro assunto: fica só o que fala do que foi buscado.
    if (!it.title || !it.url || !about(`${it.title} ${it.text || ''} ${(it.hashtags || []).join(' ')}`, queries)) return null;
    return {
      query: it.input || null, title: cut(it.title, 300), url: it.url, posted_at: agoIso(it.date),
      metrics: { plays: num(it.viewCount), likes: num(it.likes), comments: num(it.commentsCount), channel: cut(it.channelName, 80) || null, short: /\/shorts\//.test(it.url) || it.type === 'shorts', duration: it.duration || null },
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

/** Colunas da coleta (country e lang vêm de migration_termos_paises.sql; sem elas, tudo é EUA em inglês). */
const RUN_COLS = 'id, source, queries, status, error, items, cost_usd, started_at, finished_at';
let runColsMissingAt = 0;
export async function selectRuns(build: (cols: string) => any): Promise<any[]> {
  if (Date.now() - runColsMissingAt > 10 * 60 * 1000) {
    const { data, error } = await build(`${RUN_COLS}, country, lang`);
    if (!error) return data || [];
    if (!/country|lang/.test(error.message)) throw new Error(error.message);
    runColsMissingAt = Date.now();
  }
  const { data } = await build(RUN_COLS);
  return data || [];
}

/** Última coleta de cada fonte e país do nicho, no alcance escolhido (países e língua). */
export async function latestRuns(nicheId: string, userId: string, sc: Scope, sources: Source[] = SOURCES) {
  const db = supabaseAdmin();
  const runs = await selectRuns(cols => db.from('term_market_runs').select(cols).eq('niche_id', nicheId).order('started_at', { ascending: false }).limit(200));
  const latest = new Map<string, any>();
  const key = (r: any) => `${r.source}|${runCountry(r) || ''}`;
  for (const r of runs) if (r.status === 'pronta' && sources.includes(r.source as Source) && inScope(r, sc) && !latest.has(key(r))) latest.set(key(r), r);
  // Fontes que servem a todos os nichos: vale a coleta mais nova do usuário, de qualquer nicho, no mesmo país e categoria.
  const shared = await selectRuns(cols => db.from('term_market_runs').select(cols).eq('user_id', userId).in('source', SHARED).eq('status', 'pronta').order('started_at', { ascending: false }).limit(40));
  for (const r of shared) if (inScope(r, sc) && !latest.has(key(r))) latest.set(key(r), r);
  return { runs, latest: [...latest.values()] };
}

/** Resumo da última coleta de cada fonte do nicho, para a tela e para a IA. */
export async function marketSummary(nicheId: string, userId: string, sc: Scope) {
  const db = supabaseAdmin();
  const { runs, latest } = await latestRuns(nicheId, userId, sc);
  const open = runs.filter(r => ['rodando', 'fila', 'iniciando', 'salvando'].includes(r.status));
  // Só o erro que ainda vale: uma coleta da mesma fonte (e país) que deu certo depois apaga o aviso.
  const same = (a: any, b: any) => a.source === b.source && runCountry(a) === runCountry(b);
  const errors = runs.filter(r => r.status === 'erro' && inScope(r, sc) && !runs.some(o => same(o, r) && o.status === 'pronta' && o.started_at > r.started_at)).slice(0, 4);
  const ids = latest.map((r: any) => r.id);
  const countryOf = new Map(latest.map((r: any) => [r.id, runCountry(r)]));
  const { data: items } = ids.length ? await db.from('term_market_items').select('run_id, source, query, title, url, metrics, posted_at').in('run_id', ids).limit(3000) : { data: [] as any[] };
  const of = (s: Source) => (items || []).filter(i => i.source === s).map(i => ({ ...i, title: unescapeText(i.title), country: countryOf.get(i.run_id) || null }));
  const month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0);
  const spentMonth = runs.filter(r => r.started_at >= month.toISOString()).reduce((s, r) => s + num(r.cost_usd), 0);
  const bySource: Record<string, any> = {};
  for (const r of latest) {
    const cur = bySource[r.source];
    const at = r.finished_at || r.started_at;
    bySource[r.source] = { at: !cur || at > cur.at ? at : cur.at, items: (cur?.items || 0) + num(r.items), cost: (cur?.cost || 0) + num(r.cost_usd), queries: r.queries, countries: [...(cur?.countries || []), runCountry(r)].filter(Boolean) };
  }
  const many = sc.countries.length > 1;

  const trends = of('trends').map(i => ({ query: many && i.country ? `${i.title} · ${i.country}` : i.title, country: i.country, change_pct: i.metrics?.change_pct ?? null, series: (i.metrics?.series || []).slice(-26), rising: i.metrics?.rising || [], top: i.metrics?.top || [] }));
  const reddit = of('reddit');
  const communities = new Map<string, number>();
  for (const p of reddit) if (p.metrics?.community) communities.set(p.metrics.community, (communities.get(p.metrics.community) || 0) + 1);
  const tiktok = of('tiktok');
  const tags = new Map<string, number>();
  for (const v of tiktok) for (const h of v.metrics?.hashtags || []) tags.set(h, (tags.get(h) || 0) + num(v.metrics?.plays));
  const x = of('x');
  const amazon = of('amazon');
  // Preço médio só quando é uma moeda só (EUA e Reino Unido não se somam).
  const currencies = new Set(amazon.map(a => a.metrics?.currency).filter(Boolean));
  const prices = currencies.size > 1 ? [] : amazon.map(a => num(a.metrics?.price)).filter(x => x > 0);
  const stars = amazon.map(a => num(a.metrics?.stars)).filter(x => x > 0);

  return {
    enabled: apifyEnabled(),
    running: open.map(r => ({ source: r.source, started_at: r.started_at, country: runCountry(r), queued: r.status === 'fila' })),
    errors: errors.map(r => ({ source: r.source, error: r.error, at: r.started_at, country: runCountry(r) })),
    spent_month: Math.round(spentMonth * 100) / 100,
    runs: bySource,
    scope: sc,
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
    // A mesma hashtag em mais de um país vira uma só, com os países e a melhor posição.
    tiktok_tags: [...of('tiktok_tags').reduce((acc, t) => {
      const cur = acc.get(t.title);
      const item = { tag: t.title, country: t.country, countries: [t.country].filter(Boolean) as string[], url: t.url, rank: num(t.metrics?.rank), views: num(t.metrics?.views), posts: num(t.metrics?.posts), direction: t.metrics?.direction || null, series: t.metrics?.series || [] };
      if (!cur) acc.set(t.title, item);
      else {
        cur.countries.push(...item.countries);
        cur.views += item.views; cur.posts += item.posts;
        if (item.rank < cur.rank) { cur.rank = item.rank; cur.url = item.url; }
        if (item.direction === 'up') cur.direction = 'up';
      }
      return acc;
    }, new Map<string, any>()).values()].sort((a, b) => b.countries.length - a.countries.length || a.rank - b.rank),
    x: {
      tweets: x.length,
      top: [...x].sort((a, b) => num(b.metrics?.likes) + num(b.metrics?.retweets) * 2 - num(a.metrics?.likes) - num(a.metrics?.retweets) * 2).slice(0, 12)
        .map(t => ({ title: t.title, url: t.url, likes: num(t.metrics?.likes), retweets: num(t.metrics?.retweets), replies: num(t.metrics?.replies), author: t.metrics?.author, at: t.posted_at })),
    },
    amazon: {
      products: amazon.length,
      currency: [...currencies][0] || null,
      avg_price: prices.length ? Math.round(prices.reduce((s, x) => s + x, 0) / prices.length * 100) / 100 : null,
      avg_stars: stars.length ? Math.round(stars.reduce((s, x) => s + x, 0) / stars.length * 10) / 10 : null,
      top: [...amazon].sort((a, b) => num(b.metrics?.reviews) - num(a.metrics?.reviews)).slice(0, 12)
        .map(a => ({ title: a.title, url: a.url, country: a.country, price: a.metrics?.price, currency: a.metrics?.currency, stars: a.metrics?.stars, reviews: num(a.metrics?.reviews), brand: a.metrics?.brand })),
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
  const base = 'id, user_id, market_queries, market_sources';
  let { data: niches, error } = await db.from('term_niches').select(`${base}, market_countries, market_lang, market_tiktok`).eq('market_auto', true).eq('hidden', false).limit(50) as any;
  if (error) ({ data: niches } = await db.from('term_niches').select(base).eq('market_auto', true).eq('hidden', false).limit(50) as any);
  const weekAgo = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
  report.started = [];
  for (const n of niches || []) {
    if (!n.market_queries?.length || Date.now() > deadline) continue;
    const sc = scopeOf(n);
    const recent = await selectRuns(cols => db.from('term_market_runs').select(cols).eq('niche_id', n.id).gte('started_at', weekAgo));
    // Hashtags em alta servem a todos os nichos: uma coleta por semana por usuário, país e categoria.
    const shared = await selectRuns(cols => db.from('term_market_runs').select(cols).eq('user_id', n.user_id).in('source', SHARED).gte('started_at', weekAgo));
    const done = new Set([...recent, ...shared].filter(r => inScope(r, sc)).map(r => `${r.source}|${runCountry(r) || ''}`));
    let next: { src: Source; country: string | null } | null = null;
    for (const src of (n.market_sources || []).filter((x: string) => SOURCES.includes(x as Source)) as Source[]) {
      const cs = PER_COUNTRY.includes(src) ? sc.countries.filter(c => src !== 'tiktok_tags' || TIKTOK_TAG_COUNTRIES.has(c)) : [null];
      const c = cs.find(x => !done.has(`${src}|${x || ''}`));
      if (c !== undefined) { next = { src, country: c }; break; }
    }
    if (!next) continue;
    try { await startRun(n.user_id, n.id, next.src, next.src === 'tiktok_tags' ? [sc.tiktok] : n.market_queries, { country: next.country, lang: sc.lang }); report.started.push(`${n.id}:${next.src}:${next.country || ''}`); }
    catch (e: any) { report.started.push(`${n.id}:${next.src}:erro ${e.message}`); }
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
  const runs = await selectRuns(cols => db.from('term_market_runs').select(cols)
    .eq('niche_id', nicheId).in('source', ['anuncios', 'transparencia']).eq('status', 'pronta').gte('started_at', since).order('started_at', { ascending: false }).limit(200));
  const countryOf = new Map(runs.map(r => [r.id, runCountry(r) || 'US']));
  const ids = runs.map(r => r.id);
  const when = new Map(runs.map(r => [r.id, r.finished_at || r.started_at]));
  const { data: items } = ids.length ? await db.from('term_market_items').select('run_id, source, query, title, url, metrics').in('run_id', ids).limit(3000) : { data: [] as any[] };
  const order = new Map(ids.map((id, i) => [id, i]));
  const sorted = [...(items || [])].sort((a, b) => (order.get(a.run_id) ?? 0) - (order.get(b.run_id) ?? 0));

  // Palavras: cada leitura é uma foto do leilão (muitas vêm sem anúncio), então as dos últimos
  // 30 dias se somam: quem apareceu, em quantas leituras, e a posição.
  const since30 = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
  const keywords = new Map<string, any>();
  for (const i of sorted) {
    if (i.source !== 'anuncios' || !i.query || String(when.get(i.run_id) || '') < since30) continue;
    const country = countryOf.get(i.run_id) || 'US';
    const k = `${String(i.query).toLowerCase().trim()}|${country}`;
    if (!keywords.has(k)) keywords.set(k, { key: k, keyword: i.query, country, at: when.get(i.run_id), readings: 0, with_ads: 0, products: 0, seen: new Map<string, any>() });
    const kw = keywords.get(k);
    kw.readings++;
    // O link de clique do Google (google.com/aclk) não é anunciante: fica o nome dele.
    const ads: any[] = (i.metrics?.ads || []).map((a: any) => (a.domain && /(^|\.)google\./.test(a.domain) ? { ...a, domain: '' } : a)).filter((a: any) => a.domain || a.advertiser);
    if (ads.length) kw.with_ads++;
    kw.products = Math.max(kw.products, num(i.metrics?.products));
    const once = new Set<string>();
    for (const a of ads) {
      const id = a.domain || a.advertiser;
      if (!id) continue;
      const cur = kw.seen.get(id) || { ...a, times: 0, best: null as number | null };
      if (!once.has(id)) { cur.times++; once.add(id); }
      if (a.position && (!cur.best || a.position < cur.best)) cur.best = a.position;
      kw.seen.set(id, cur);
    }
  }
  for (const kw of keywords.values()) {
    // Na ordem: quem mais apareceu e mais no alto.
    kw.ads = [...kw.seen.values()].sort((a: any, b: any) => b.times - a.times || (a.best || 9) - (b.best || 9)).map((a: any) => ({ ...a, position: a.best }));
    kw.advertisers = kw.ads.length;
    delete kw.seen;
  }
  // Anunciantes por país: em quantas palavras aparecem e em que posição.
  const adv = new Map<string, { key: string; domain: string; name: string | null; country: string; keywords: string[]; top: number; times: number; titles: string[] }>();
  for (const k of keywords.values()) for (const a of k.ads) {
    const id = a.domain || a.advertiser;
    const key = `${id}|${k.country}`;
    if (!adv.has(key)) adv.set(key, { key, domain: a.domain || '', name: a.advertiser || null, country: k.country, keywords: [], top: 0, times: 0, titles: [] });
    const x = adv.get(key)!;
    if (!x.keywords.includes(k.keyword)) x.keywords.push(k.keyword);
    if (a.position === 1) x.top++;
    x.times += a.times || 1;
    if (!x.name && a.advertiser) x.name = a.advertiser;
    if (x.titles.length < 3 && a.title && !x.titles.includes(a.title)) x.titles.push(a.title);
  }
  // Transparency: o retrato mais novo de cada site.
  const seenRun = new Map<string, string>();
  const transp = new Map<string, any>();
  for (const i of sorted) {
    if (i.source !== 'transparencia') continue;
    const dom = domainOf(i.query) || String(i.query || '').toLowerCase();
    if (!dom) continue;
    const country = countryOf.get(i.run_id) || 'US';
    const d = `${dom}|${country}`;
    if (!seenRun.has(d)) seenRun.set(d, i.run_id);
    if (seenRun.get(d) !== i.run_id) continue;
    if (!transp.has(d)) transp.set(d, { key: d, domain: dom, country, at: when.get(i.run_id), names: new Set<string>(), ads: 0, active7: 0, first: null as string | null, longest: 0 });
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
    keywords: [...keywords.values()].sort((a, b) => b.advertisers - a.advertisers || b.readings - a.readings),
    advertisers: [...adv.values()].sort((a, b) => b.keywords.length - a.keywords.length || b.times - a.times || b.top - a.top).slice(0, 40)
      .map(a => ({ ...a, giant: !!a.domain && GIANTS.test(a.domain), transparency: (a.domain && transparency[`${a.domain}|${a.country}`]) || null })),
    transparency,
  };
}
