import { supabaseAdmin } from '@/lib/googleAds/server';
import { addDays, fetchAll, todayIn } from '@/lib/analysis/compute';
import { containsPhrase, norm } from './text';

/**
 * Nichos da aba Termos e a campanha de cada nicho.
 *
 * Cada usuário tem a própria lista. Na primeira visita ela nasce com os nichos
 * de saúde que o afiliado costuma trabalhar; dá para criar, renomear e esconder.
 *
 * Campanha → nicho:
 *   1. marcação no nome ("[WL]", "[BP]"…), na ordem da lista;
 *   2. sem marcação: os termos que mais trouxeram clique nos últimos 60 dias.
 *      Ganha o nicho cujas palavras ("weight", "blood pressure"…) aparecem em
 *      pelo menos 30% desses cliques.
 * [EST 1%], [AQ] e outras marcações de estratégia não são nicho: a campanha
 * entra pelo nicho da outra marcação ou pelos termos.
 */

/** Grupos acima dos nichos: o que se anuncia (suplemento ou produto físico). */
export const GROUPS = [{ key: 'nutra', label: 'Nutra' }, { key: 'ecom', label: 'E-com' }] as const;
export type Group = typeof GROUPS[number]['key'];
export const isGroup = (v: any): v is Group => GROUPS.some(g => g.key === v);

export interface Niche {
  id: string; name: string; tags: string[]; words: string[]; position: number; hidden: boolean; category: Group;
  areas_seeded: boolean; market_queries: string[]; market_auto: boolean; market_sources: string[];
}

export const DEFAULT_NICHES: Omit<Niche, 'id' | 'position' | 'hidden' | 'category' | 'areas_seeded' | 'market_queries' | 'market_auto' | 'market_sources'>[] = [
  { name: 'Emagrecimento', tags: ['[WL]'], words: ['weight', 'lose weight', 'weight loss', 'belly fat', 'burn fat', 'fat burner', 'slim', 'diet', 'ozempic', 'mounjaro', 'wegovy', 'glp-1', 'metabolism', 'bariatric', 'emagrecer', 'adelgazar', 'bajar de peso'] },
  { name: 'Memória', tags: ['[MEM]', '[MEMORY]'], words: ['memory', 'brain', 'dementia', 'alzheimer', 'forgetful', 'cognitive', 'memoria'] },
  { name: 'Neuropatia', tags: ['[NEURO]'], words: ['neuropathy', 'nerve pain', 'nerve', 'tingling', 'numbness', 'neuropatia'] },
  { name: 'Pressão', tags: ['[BP]'], words: ['blood pressure', 'hypertension', 'high blood', 'pressao alta', 'presion arterial'] },
  { name: 'Ereção', tags: ['[ED]'], words: ['erectile', 'erection', 'impotence', 'libido', 'testosterone', 'viagra'] },
  { name: 'Articulações', tags: ['[JOINT]'], words: ['joint pain', 'joint', 'knee pain', 'arthritis', 'cartilage'] },
  { name: 'Tinnitus', tags: ['[TINNITUS]', '[TIN]'], words: ['tinnitus', 'ringing in ears', 'ringing ears', 'ear ringing', 'zumbido'] },
  { name: 'Próstata', tags: ['[PROSTATA]', '[PROSTATE]', '[PROST]'], words: ['prostate', 'bph', 'enlarged prostate', 'frequent urination', 'prostata'] },
  { name: 'Diabetes', tags: ['[DIABETES]', '[DIAB]'], words: ['diabetes', 'blood sugar', 'glucose', 'a1c', 'insulin resistance', 'diabetic'] },
];

const NICHE_COLS = 'id, name, tags, words, position, hidden, areas_seeded, market_queries, market_auto, market_sources';
/** Coluna do grupo (migration_termos_grupos.sql). Sem ela, tudo fica em Nutra. */
let missingAt = 0;
const hasCategory = () => Date.now() - missingAt > 10 * 60 * 1000; // tenta de novo a cada 10 min, para pegar a migração rodada
export const categoryReady = () => hasCategory();

export async function loadNiches(userId: string): Promise<Niche[]> {
  const db = supabaseAdmin();
  const cols: string = hasCategory() ? `${NICHE_COLS}, category` : NICHE_COLS;
  let { data, error }: { data: any[] | null; error: any } = await db.from('term_niches').select(cols).eq('user_id', userId).order('position');
  if (error && /category/.test(error.message)) {
    missingAt = Date.now();
    ({ data, error } = await db.from('term_niches').select(NICHE_COLS).eq('user_id', userId).order('position'));
  }
  if (error) throw new Error(/term_niches|areas_seeded|market_/.test(error.message) ? 'MIGRATION' : error.message);
  if (data && data.length) return (data as any[]).map(n => ({ ...n, category: isGroup(n.category) ? n.category : 'nutra' })) as Niche[];
  const rows = DEFAULT_NICHES.map((n, i) => ({ ...n, user_id: userId, position: i }));
  const ins = await db.from('term_niches').insert(rows).select(NICHE_COLS);
  if (ins.error) throw new Error(ins.error.message);
  return (ins.data || []).sort((a: any, b: any) => a.position - b.position).map((n: any) => ({ ...n, category: 'nutra' })) as Niche[];
}

export interface Campaign { id: string; name: string; currency: string; niche: string | null; via: 'marcacao' | 'termos' | null }

const cache = new Map<string, { at: number; key: string; list: Campaign[] }>();

/** Campanhas do usuário com o nicho de cada uma. Guardado por 30 minutos (a lista de nichos muda a chave). */
export async function campaignsByNiche(userId: string, niches: Niche[]): Promise<Campaign[]> {
  const key = niches.map(n => `${n.id}:${n.tags.join(',')}:${n.words.join(',')}:${n.hidden}`).join('|');
  const hit = cache.get(userId);
  if (hit && hit.key === key && Date.now() - hit.at < 30 * 60 * 1000) return hit.list;

  const db = supabaseAdmin();
  const products = await fetchAll((a, b) => db.from('products').select('id, name, currency').eq('user_id', userId).range(a, b));
  const active = niches.filter(n => !n.hidden);
  const byTag = (name: string) => {
    const up = name.toUpperCase();
    return active.find(n => n.tags.some(t => t.trim() && up.includes(t.trim().toUpperCase()))) || null;
  };

  const list: Campaign[] = products.map(p => {
    const n = byTag(String(p.name || ''));
    return { id: p.id, name: String(p.name || ''), currency: String(p.currency || 'USD').toUpperCase(), niche: n?.id || null, via: n ? 'marcacao' : null };
  });

  // Sem marcação: os termos mais clicados nos últimos 180 dias dizem o nicho.
  const since = addDays(todayIn('America/Sao_Paulo'), -180);
  const ids = list.filter(c => !c.niche).map(c => c.id);
  const top: any[] = [];
  for (let i = 0; i < ids.length; i += 40) {
    const chunk = ids.slice(i, i + 40);
    top.push(...await fetchAll((a, b) => db.rpc('term_campaign_top', { p_ids: chunk, p_from: since, p_limit: 25 }).range(a, b)));
  }
  const byCampaign = new Map<string, { term: string; clicks: number }[]>();
  for (const r of top) {
    if (!byCampaign.has(r.product_id)) byCampaign.set(r.product_id, []);
    byCampaign.get(r.product_id)!.push({ term: norm(r.term), clicks: Number(r.clicks) || 0 });
  }
  for (const c of list) {
    if (c.niche) continue;
    // Palavra do nicho no próprio nome da campanha ("[TOPO] MEMORY …") também vale.
    const byName = active.find(n => n.words.some(w => containsPhrase(c.name, w)));
    if (byName) { c.niche = byName.id; c.via = 'termos'; continue; }
    const terms = byCampaign.get(c.id) || [];
    const total = terms.reduce((s, t) => s + t.clicks, 0);
    if (total < 5) continue;
    let best: { id: string; clicks: number } | null = null;
    for (const n of active) {
      const clicks = terms.filter(t => n.words.some(w => containsPhrase(t.term, w))).reduce((s, t) => s + t.clicks, 0);
      if (!best || clicks > best.clicks) best = { id: n.id, clicks };
    }
    if (best && best.clicks >= total * 0.3) { c.niche = best.id; c.via = 'termos'; }
  }
  cache.set(userId, { at: Date.now(), key, list });
  return list;
}

export function forgetCampaigns(userId: string) {
  cache.delete(userId);
}
