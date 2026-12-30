/**
 * Tendências do nicho para a copy (prompt do dono "Pesquisa de Tendências de
 * Nicho"), em cima das coletas da aba Termos mais o YouTube.
 *
 * Como na psicologia do nicho, a IA só aponta o número do item: título, link,
 * data e números vêm da coleta. O que não aponta item nenhum fica de fora, e é
 * o sistema, não a IA, que diz se um assunto está subindo.
 */
export type TrendSource = 'trends' | 'tiktok_tags' | 'tiktok' | 'youtube' | 'reddit' | 'x' | 'amazon';
export const TREND_SOURCES: { key: TrendSource; label: string; usd: number; perCountry: boolean }[] = [
  { key: 'trends', label: 'Google Trends', usd: 0.03, perCountry: true },
  { key: 'tiktok_tags', label: 'Hashtags do TikTok', usd: 0.18, perCountry: true },
  { key: 'tiktok', label: 'Vídeos do TikTok', usd: 0.17, perCountry: true },
  { key: 'youtube', label: 'YouTube', usd: 0.18, perCountry: false },
  { key: 'reddit', label: 'Reddit', usd: 0.1, perCountry: false },
];
/** Entram na análise quando a aba Termos já coletou, mas não são pedidas aqui. */
export const EXTRA_SOURCES: TrendSource[] = ['x', 'amazon'];
export const SOURCE_LABEL: Record<TrendSource, string> = { trends: 'Google Trends', tiktok_tags: 'Hashtag do TikTok', tiktok: 'TikTok', youtube: 'YouTube', reddit: 'Reddit', x: 'X', amazon: 'Amazon' };

export interface TrendItem { n: number; src: TrendSource; title: string; url: string | null; date: string | null; metric: string; hot: boolean; surge: boolean }
export type Pace = 'subindo' | 'sinal' | 'popular';
export const PACE_LABEL: Record<Pace, string> = { subindo: 'Subindo agora', sinal: 'Primeiros sinais', popular: 'Popular, sem sinal de alta' };
export interface Cluster { name: string; text: string; why: string; ids: number[]; pace: Pace; share: number }
export interface Idea { text: string; pt: string; why: string; ids: number[] }
export interface TrendReport { summary: string; clusters: Cluster[]; lists: Record<string, Idea[]>; dominant: string; gaps: string }

export const LISTS: { key: string; label: string; ask: string }[] = [
  { key: 'angles', label: 'Ângulos em alta', ask: 'até 12 ângulos (o ponto de vista pelo qual o assunto está sendo contado) que serviriam para uma página ou anúncio' },
  { key: 'hooks', label: 'Aberturas e formatos que se repetem', ask: 'até 10 padrões de abertura ou de formato (lista, alerta, rotina, teste, relato…) que aparecem em mais de um item' },
  { key: 'mechanisms', label: 'Explicações que prendem', ask: 'até 8 mecanismos narrativos: a explicação de causa ou de "por que funciona" que o público está comprando' },
  { key: 'questions', label: 'Dúvidas e controvérsias', ask: 'até 12 perguntas, dúvidas e discordâncias reais' },
  { key: 'titles', label: 'Títulos no padrão do que viraliza', ask: 'até 15 títulos novos, no idioma do público, seguindo padrões observados nos itens; em "por_que", o padrão que inspirou' },
];

const DAY = 86_400_000;
const num = (v: any) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const big = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(1).replace('.', ',')} mi` : v >= 1000 ? `${Math.round(v / 1000)} mil` : String(Math.round(v)));
const surgeOf = (v: string) => (/breakout|aumento repentino/i.test(v) ? 5000 : num(String(v).replace(/[^\d]/g, '')));
const LIMIT: Record<TrendSource, number> = { trends: 45, tiktok_tags: 25, tiktok: 30, youtube: 35, reddit: 30, x: 20, amazon: 12 };

/** Linhas de term_market_items → itens numerados, com o sinal de alta calculado aqui. */
export function toItems(rows: any[], now = Date.now()): TrendItem[] {
  const by = new Map<TrendSource, (Omit<TrendItem, 'n'> & { eng: number })[]>();
  const add = (src: TrendSource, x: Omit<TrendItem, 'n' | 'src'> & { eng: number }) => {
    const title = String(x.title || '').replace(/\s+/g, ' ').trim().slice(0, 260);
    const list = by.get(src) || [];
    if (title.length < 2 || list.some(o => o.title.toLowerCase() === title.toLowerCase())) return;
    by.set(src, [...list, { ...x, title, src }]);
  };
  for (const r of rows) {
    const m = r.metrics || {};
    const at = r.posted_at ? new Date(r.posted_at).getTime() : 0;
    const days = at ? Math.max(0, Math.round((now - at) / DAY)) : null;
    const date = at ? new Date(at).toISOString().slice(0, 10) : null;
    const recent = days !== null && days <= 30;
    const base = { url: /^https?:\/\//.test(r.url || '') ? r.url : null, date, surge: false };
    if (r.source === 'trends') {
      for (const x of m.rising || []) { const v = surgeOf(x.value); add('trends', { ...base, url: null, title: x.query, metric: v >= 5000 ? 'busca em disparada' : `busca subindo ${x.value}`, hot: v >= 50, surge: v >= 200, eng: 1000 + v }); }
      for (const x of (m.top || []).slice(0, 6)) add('trends', { ...base, url: null, title: x.query, metric: 'busca comum, sem alta', hot: false, eng: num(x.value) });
    } else if (r.source === 'tiktok_tags') {
      add('tiktok_tags', { ...base, title: `#${r.title}`, metric: `${big(num(m.views))} views em 7 dias${m.direction === 'up' ? ', subindo' : ''}`, hot: m.direction === 'up', eng: num(m.views) * (m.direction === 'up' ? 3 : 1) });
    } else if (r.source === 'tiktok' || r.source === 'youtube') {
      add(r.source, { ...base, title: r.title, metric: `${big(num(m.plays))} views, ${big(num(m.comments))} comentários${m.short ? ', Short' : ''}`, hot: recent, eng: num(m.plays) });
    } else if (r.source === 'reddit') {
      // A coleta da aba Termos busca o ano todo: conversa velha não é tendência.
      if (days !== null && days > 90) continue;
      add('reddit', { ...base, title: `${r.title}${m.body ? `: ${m.body}` : ''}`, metric: `r/${m.community || '?'}, ${num(m.comments)} comentários`, hot: recent && num(m.comments) >= 10, eng: num(m.upvotes) + 2 * num(m.comments) });
    } else if (r.source === 'x') {
      add('x', { ...base, title: r.title, metric: `${big(num(m.likes))} curtidas`, hot: recent && num(m.likes) >= 100, eng: num(m.likes) + 2 * num(m.retweets) });
    } else if (r.source === 'amazon') {
      add('amazon', { ...base, title: r.title, metric: `${big(num(m.reviews))} avaliações${m.bestseller ? ', mais vendido' : ''}`, hot: false, eng: num(m.reviews) });
    }
  }
  const out: TrendItem[] = [];
  for (const [src, list] of by) {
    list.sort((a, b) => b.eng - a.eng);
    // Vídeo recente só conta como alta se está entre os mais vistos da fonte.
    const video = src === 'tiktok' || src === 'youtube';
    list.slice(0, LIMIT[src]).forEach(({ eng: _e, ...x }, i, a) => out.push({ ...x, hot: x.hot && (!video || i < Math.ceil(a.length / 2)), n: out.length + 1 }));
  }
  return out;
}

export function toTrendReport(json: any, items: TrendItem[]): TrendReport | null {
  const text = (v: any, n = 700) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
  const byN = new Map(items.map(i => [i.n, i]));
  const ids = (v: any): number[] => [...new Set((Array.isArray(v) ? v : []).map(Number).filter(n => byN.has(n)))].slice(0, 12);
  const raw = (Array.isArray(json?.assuntos) ? json.assuntos : []).slice(0, 10)
    .map((x: any) => ({ name: text(x?.nome, 120), text: text(x?.texto), why: text(x?.por_que), ids: ids(x?.itens) })).filter((x: any) => x.name && x.ids.length);
  const total = new Set(raw.flatMap((x: any) => x.ids)).size;
  const clusters: Cluster[] = raw.map((x: any) => {
    const mine = x.ids.map((n: number) => byN.get(n)!), hot = mine.filter((i: TrendItem) => i.hot);
    const pace: Pace = mine.some((i: TrendItem) => i.surge) || (hot.length >= 2 && new Set(hot.map((i: TrendItem) => i.src)).size >= 2) ? 'subindo' : hot.length ? 'sinal' : 'popular';
    return { ...x, pace, share: total ? x.ids.length / total : 0 };
  });
  const lists = Object.fromEntries(LISTS.map(l => [l.key, (Array.isArray(json?.[l.key]) ? json[l.key] : []).slice(0, 15)
    .map((x: any): Idea => ({ text: text(x?.texto, 400), pt: text(x?.pt, 400), why: text(x?.por_que, 400), ids: ids(x?.itens) })).filter((x: Idea) => x.text && x.ids.length)]));
  if (clusters.length < 2) return null;
  const rank: Record<Pace, number> = { subindo: 0, sinal: 1, popular: 2 };
  clusters.sort((a, b) => rank[a.pace] - rank[b.pace] || b.share - a.share);
  return { summary: text(json?.resumo, 1200), clusters, lists, dominant: clusters.find(c => c.share > 0.5)?.name || '', gaps: text(json?.faltou, 700) };
}

/** Resumo para a IA que escreve: tendência ajuda a escolher o caminho, não vira afirmação na página. */
export function trendsForCopy(r: TrendReport, items: TrendItem[]): string {
  const byN = new Map(items.map(i => [i.n, i]));
  const eg = (ids: number[]) => ids.map(n => byN.get(n)?.title).filter(Boolean).slice(0, 2).map(t => `"${String(t).slice(0, 110)}"`).join('; ');
  return [
    '### Tendências do nicho agora',
    'Use para escolher ângulo, abertura e palavras que o público está vendo. O mecanismo, a promessa e a história continuam sendo os da VSL: tendência que não combina com ela fica de fora. Não copie títulos de terceiros, não cite vídeos, canais ou famosos, e não escreva na página que algo "viralizou" ou está em alta. O que as pessoas dizem nos itens não é fato nem prova.',
    r.summary,
    '\nAssuntos:', ...r.clusters.map(c => `- ${c.name} (${PACE_LABEL[c.pace].toLowerCase()}): ${c.text.slice(0, 260)} | exemplos: ${eg(c.ids)}`),
    ...LISTS.filter(l => l.key !== 'titles' && r.lists[l.key]?.length).flatMap(l => [`\n${l.label}:`, ...r.lists[l.key].slice(0, 8).map(x => `- ${x.text.slice(0, 220)}`)]),
  ].filter(Boolean).join('\n').slice(0, 9000);
}
