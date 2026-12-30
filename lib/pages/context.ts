import { supabaseAdmin } from '@/lib/googleAds/server';
import { bannedOf, DEFAULT_RULES, maskAvoid, withDecisions, type Rule } from './avoid';
import { researchForCopy } from './niche';
import { readingForAds } from './reading';
import { trendsForCopy } from './trends';

/**
 * O que a aba Páginas sabe (leitura da VSL, psicologia do público, tendências,
 * restrições de copy), para quem escreve: as páginas e os anúncios.
 */
const missingTable = (e: any) => /relation .* does not exist|schema cache|Could not find the table/i.test(e?.message || '');

/** As restrições de copy da conta: uma linha só em page_templates, com a lista em JSON. */
export const RULES_KIND = 'restricoes';
export async function loadRules(db: any, userId: string): Promise<Rule[]> {
  const { data, error } = await db.from('page_templates').select('instructions').eq('user_id', userId).eq('kind', RULES_KIND).limit(1);
  // Sem ler a lista, seguir com outra poderia citar o que foi proibido.
  if (error && !missingTable(error)) throw new Error('Não foi possível ler as suas restrições de copy. Tente de novo.');
  if (!data?.[0]) return DEFAULT_RULES;
  try { return JSON.parse(data[0].instructions); } catch { throw new Error('A lista de restrições guardada está com problema.'); }
}

/** Psicologia do público ligada à página. Apagada ou ainda em andamento: a página segue sem ela. */
export async function researchOf(db: any, userId: string, id: any): Promise<string> {
  if (!id) return '';
  const { data } = await db.from('niche_research').select('report, evidence').eq('id', String(id)).eq('user_id', userId).maybeSingle();
  return data?.report ? `\n${researchForCopy(data.report, data.evidence || [])}` : '';
}

/** Tendências do nicho ligadas à página (term_readings, period 'paginas'). */
export async function trendsOf(db: any, userId: string, id: any): Promise<string> {
  if (!id) return '';
  const { data } = await db.from('term_readings').select('content').eq('id', String(id)).eq('user_id', userId).eq('period', 'paginas').maybeSingle();
  return data?.content?.report ? `\n${trendsForCopy(data.content.report, data.content.items || [])}` : '';
}

export interface AdContextIds { vsl?: string; pesquisa?: string; tendencia?: string }
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const cleanAdIds = (v: any): AdContextIds => Object.fromEntries(['vsl', 'pesquisa', 'tendencia'].filter(k => UUID.test(String(v?.[k] || ''))).map(k => [k, String(v[k])]));

/** Material para a IA dos anúncios. Os nomes das restrições de copy saem daqui antes de ela ler. */
export async function adContext(userId: string, ids: AdContextIds, topo: boolean): Promise<{ texto: string; transcricao: string }> {
  if (!ids.vsl && !ids.pesquisa && !ids.tendencia) return { texto: '', transcricao: '' };
  const db = supabaseAdmin();
  const [rules, vsl, research, trends] = await Promise.all([
    loadRules(db, userId),
    ids.vsl ? db.from('page_transcripts').select('text, analysis').eq('id', ids.vsl).eq('user_id', userId).maybeSingle() : Promise.resolve({ data: null, error: null }),
    researchOf(db, userId, ids.pesquisa),
    // No fundo de funil quem busca já conhece o produto: tendência não ajuda.
    topo ? trendsOf(db, userId, ids.tendencia) : Promise.resolve(''),
  ]);
  if (ids.vsl && !vsl.data) throw new Error('A VSL escolhida não foi encontrada na aba Páginas. Escolha de novo.');
  const banned = bannedOf(withDecisions(rules));
  const mask = (t: string) => maskAvoid(t, banned);
  return {
    texto: mask([vsl.data?.analysis ? readingForAds(vsl.data.analysis, topo) : '', research.trim(), trends.trim()].filter(Boolean).join('\n\n')),
    transcricao: mask(String(vsl.data?.text || '')),
  };
}

/** O que dá para escolher no criador de campanhas. Tabela que ainda não existe conta como vazia. */
export async function adChoices(userId: string) {
  const db = supabaseAdmin();
  const list = async (q: any) => (await q).data || [];
  const [pages, vsls, pesquisas, tendencias] = await Promise.all([
    list(db.from('pages').select('id, name, kind, published_url, lang:inputs->>lang, vsl:inputs->>transcriptId, pesquisa:inputs->>researchId, tendencia:inputs->>trendId').eq('user_id', userId).eq('status', 'pronta').in('kind', ['bridge', 'vsl', 'advertorial']).order('updated_at', { ascending: false }).limit(60)),
    list(db.from('page_transcripts').select('id, name, created_at').eq('user_id', userId).eq('status', 'pronta').not('analysis', 'is', null).order('created_at', { ascending: false }).limit(50)),
    list(db.from('niche_research').select('id, niche, created_at').eq('user_id', userId).eq('status', 'pronta').order('created_at', { ascending: false }).limit(50)),
    list(db.from('term_readings').select('id, created_at, niche:content->>niche').eq('user_id', userId).eq('period', 'paginas').eq('content->>status', 'pronta').order('created_at', { ascending: false }).limit(50)),
  ]);
  return { paginas: pages.filter((p: any) => p.vsl || p.pesquisa || p.tendencia), vsls, pesquisas, tendencias };
}
