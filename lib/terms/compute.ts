import { supabaseAdmin } from '@/lib/googleAds/server';
import { addDays, fetchAll, todayIn } from '@/lib/analysis/compute';
import { campaignsByNiche, loadNiches, type Campaign, type Niche } from './niches';
import { containsPhrase, familyKey, hasSymbols, isStop, norm, titleCase, words } from './text';

/**
 * Aba Termos — os números, sem IA.
 *
 * Os termos de todas as campanhas do nicho, somados no banco (term_rollup).
 * Cada termo ganha:
 *   - área: a primeira área cujas palavras ele contém (a mais específica);
 *   - tipo: produto/marca (nome do produto da campanha), mecanismo (está numa
 *     área de mecanismo), cauda longa (5+ palavras) ou amplo;
 *   - sinais: vende bem / perto da meta / caro (pela meta de CPA das campanhas),
 *     só gasto (gastou uma meta sem vender), crescendo / caindo (cliques dos
 *     últimos 7 dias contra os 7 anteriores) e novo (primeiro clique há até 14 dias).
 *
 * Vendas do termo: conversões do Google das ações que não são checkout (o clique
 * não diz o termo, então não dá para usar a venda do postback). Checkout: as
 * conversões das ações de checkout — só contam nos termos cujas campanhas
 * medem checkout, senão "checkouts por venda" sairia errado.
 */

export type PeriodDays = 7 | 30 | 90;
export type Kind = 'mecanismo' | 'amplo' | 'cauda_longa' | 'produto';
export type Signal = 'vende_bem' | 'perto' | 'caro' | 'so_gasto' | 'crescendo' | 'caindo' | 'novo';

export interface Area { id: string; name: string; words: string[]; kind: 'mecanismo' | 'amplo' | 'produto'; status: string; source: string; evidence?: any }

export interface TermRow {
  term: string; family: string; area: string | null; kind: Kind; signals: Signal[];
  cost: number; clicks: number; impressions: number; sales: number; value: number; cpa: number | null; target: number | null;
  checkouts: number | null; campaigns: number; products: string[];
  cost_prev: number; clicks_prev: number; sales_prev: number;
  clicks_7: number; clicks_p7: number; growth: number | null; first_seen: string | null;
  translation?: string | null; variations?: number;
}

const n = (v: any) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const r2 = (x: number) => Math.round(x * 100) / 100;

export const SIGNAL_PT: Record<Signal, string> = {
  vende_bem: 'Vende bem', perto: 'Perto da meta', caro: 'Caro', so_gasto: 'Só gasto', crescendo: 'Crescendo', caindo: 'Caindo', novo: 'Novo',
};
export const KIND_PT: Record<Kind, string> = { mecanismo: 'Mecanismo', amplo: 'Amplo', cauda_longa: 'Cauda longa', produto: 'Produto/marca' };

export async function loadAreas(userId: string, nicheId: string): Promise<Area[]> {
  const { data, error } = await supabaseAdmin().from('term_areas').select('id, name, words, kind, status, source, evidence')
    .eq('user_id', userId).eq('niche_id', nicheId).order('created_at');
  if (error) throw new Error(error.message);
  return (data || []) as Area[];
}

/** A área do termo: a de palavra mais longa que ele contém. */
export function areaOf(term: string, areas: Area[]): Area | null {
  let best: Area | null = null, len = 0;
  for (const a of areas) {
    if (a.status !== 'ativa') continue;
    for (const w of a.words) {
      if (w && w.length > len && containsPhrase(term, w)) { best = a; len = w.length; }
    }
  }
  return best;
}

/**
 * Nome de produto ("alkamelt", "bloodpril"): palavra do nome das campanhas que,
 * nos termos, aparece quase só nas campanhas que têm essa palavra no nome.
 * "baking" está no nome de algumas campanhas, mas aparece nos termos de
 * dezenas de outras — então é mecanismo, não produto.
 * Mais as palavras das áreas do tipo produto, se o usuário criou alguma.
 */
function productWords(b: Base): Set<string> {
  const generic = new Set(b.niche.words.flatMap(w => words(w)));
  const named = new Map<string, Set<string>>();
  for (const c of b.campaigns) {
    for (const w of words(c.name.replace(/\[[^\]]*\]/g, ' '))) {
      if (w.length < 5 || !/^[a-z]+$/.test(w) || generic.has(w) || isStop(w)) continue;
      if (!named.has(w)) named.set(w, new Set());
      named.get(w)!.add(c.id);
    }
  }
  const seen = new Map<string, Set<string>>();
  for (const r of b.rows) {
    for (const w of new Set(words(r.term))) {
      if (!named.has(w)) continue;
      if (!seen.has(w)) seen.set(w, new Set());
      for (const p of r.products) seen.get(w)!.add(p);
    }
  }
  const out = new Set<string>();
  for (const [w, camps] of seen) {
    const own = [...camps].filter(p => named.get(w)!.has(p)).length;
    if (own / camps.size >= 0.6) out.add(w);
  }
  for (const a of b.areas) if (a.kind === 'produto' && a.status === 'ativa') for (const w of a.words) out.add(norm(w));
  return out;
}

export function kindOf(term: string, area: Area | null, product: Set<string>): Kind {
  const ws = words(term);
  const t = ` ${ws.join(' ')} `;
  if (ws.some(w => product.has(w)) || [...product].some(p => p.includes(' ') && t.includes(` ${p} `)) || area?.kind === 'produto') return 'produto';
  if (area && area.kind === 'mecanismo') return 'mecanismo';
  if (ws.length >= 5) return 'cauda_longa';
  return 'amplo';
}

export interface Options { niche: string; days: PeriodDays }

export interface Base {
  niche: Niche; niches: Niche[]; areas: Area[]; currency: string; other_currency: number;
  campaigns: Campaign[]; period: { from: string; to: string; prev_from: string; days: number; today: string };
  rows: TermRow[]; targets: Map<string, number>; checkout: Set<string>;
}

const memo = new Map<string, { at: number; base: Base }>();

/** Os termos do nicho no período, já com área, tipo e sinais. Guardado por 5 minutos. */
export async function loadBase(userId: string, o: Options, fresh = false): Promise<Base | { empty: true; niches: Niche[]; niche: Niche | null; reason: string }> {
  const niches = await loadNiches(userId);
  const niche = niches.find(x => x.id === o.niche) || niches.find(x => !x.hidden) || null;
  if (!niche) return { empty: true, niches, niche: null, reason: 'Nenhum nicho.' };
  const key = `${userId}|${niche.id}|${o.days}`;
  const hit = memo.get(key);
  if (!fresh && hit && Date.now() - hit.at < 5 * 60 * 1000) {
    hit.base.areas = await loadAreas(userId, niche.id);
    hit.base.niche = niche; hit.base.niches = niches;
    classify(hit.base);
    return hit.base;
  }

  const db = supabaseAdmin();
  const all = await campaignsByNiche(userId, niches);
  const inNiche = all.filter(c => c.niche === niche.id);
  if (!inNiche.length) return { empty: true, niches, niche, reason: 'Nenhuma campanha caiu neste nicho ainda. Confira as marcações e as palavras do nicho.' };
  // Uma moeda só: somar dólar com real daria um número sem sentido.
  const byCur = new Map<string, number>();
  for (const c of inNiche) byCur.set(c.currency, (byCur.get(c.currency) || 0) + 1);
  const currency = [...byCur].sort((a, b) => b[1] - a[1])[0][0];
  const campaigns = inNiche.filter(c => c.currency === currency);

  const today = todayIn('America/Sao_Paulo');
  const to = addDays(today, -1);
  const from = addDays(to, -(o.days - 1));
  const prevFrom = addDays(from, -o.days);
  const recent = addDays(to, -6);
  const seenFrom = addDays(to, -180);
  const ids = campaigns.map(c => c.id);

  const raw: any[] = [];
  const jobs: (() => Promise<void>)[] = [];
  for (let i = 0; i < ids.length; i += 60) {
    const chunk = ids.slice(i, i + 60);
    jobs.push(async () => { raw.push(...await fetchAll((a, b) => db.rpc('term_rollup', { p_ids: chunk, p_from: from, p_to: to, p_prev_from: prevFrom, p_recent: recent, p_seen_from: seenFrom }).range(a, b))); });
  }
  const days: any[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    jobs.push(async () => { days.push(...await fetchAll((a, b) => db.from('daily_metrics').select('product_id, date, cost, google_conversions, target_cpa, bidding_strategy, google_conversion_actions').in('product_id', chunk).gte('date', addDays(to, -29)).lte('date', to).range(a, b))); });
  }
  const queue = [...jobs];
  await Promise.all(Array.from({ length: 4 }, async () => { for (let j = queue.shift(); j; j = queue.shift()) await j(); }));

  // Meta de CPA de cada campanha: a última meta dos 30 dias; sem meta, o CPA da campanha; sem venda, o do nicho.
  const targets = new Map<string, number>();
  const sums = new Map<string, { cost: number; conv: number }>();
  const lastTarget = new Map<string, { date: string; v: number }>();
  // Campanha que mede checkout: alguma ação de conversão com nome de checkout nos últimos 30 dias.
  const checkoutOk = new Set<string>();
  for (const d of days) {
    if (d.google_conversion_actions && Object.keys(d.google_conversion_actions).some(k => /(check|(^|[^a-z])ck)/i.test(k))) checkoutOk.add(d.product_id);
    const s = sums.get(d.product_id) || { cost: 0, conv: 0 };
    s.cost += n(d.cost); s.conv += n(d.google_conversions); sums.set(d.product_id, s);
    if (n(d.target_cpa) > 0 && !/ROAS|CONVERSION_VALUE/i.test(String(d.bidding_strategy || ''))) {
      const cur = lastTarget.get(d.product_id);
      if (!cur || d.date > cur.date) lastTarget.set(d.product_id, { date: d.date, v: n(d.target_cpa) });
    }
  }
  let nCost = 0, nConv = 0;
  for (const s of sums.values()) { nCost += s.cost; nConv += s.conv; }
  const nicheCpa = nConv > 0 ? nCost / nConv : 0;
  for (const id of ids) {
    const t = lastTarget.get(id)?.v;
    const s = sums.get(id);
    targets.set(id, t || (s && s.conv > 0 ? s.cost / s.conv : nicheCpa));
  }

  // O mesmo termo pode vir de mais de um pedaço de campanhas: junta.
  const merged = new Map<string, any>();
  for (const r of raw) {
    const k = String(r.term || '');
    if (!k) continue;
    const cur = merged.get(k);
    if (!cur) { merged.set(k, { ...r, products: [...(r.products || [])] }); continue; }
    for (const f of ['cost', 'clicks', 'impressions', 'conversions', 'conv_value', 'checkouts', 'cost_prev', 'clicks_prev', 'conv_prev', 'clicks_7', 'clicks_p7', 'cost_7', 'conv_7']) cur[f] = n(cur[f]) + n(r[f]);
    cur.products.push(...(r.products || []));
    if (r.first_seen && (!cur.first_seen || r.first_seen < cur.first_seen)) cur.first_seen = r.first_seen;
  }
  const rows: TermRow[] = [...merged.values()].map(r => {
    const products: string[] = [...new Set<string>(r.products || [])];
    const ts = products.map(p => targets.get(p) || 0).filter(x => x > 0);
    const target = ts.length ? ts.reduce((a, b) => a + b, 0) / ts.length : (nicheCpa || null);
    const sales = n(r.conversions);
    return {
      term: r.term, family: familyKey(r.term), area: null, kind: 'amplo', signals: [],
      cost: r2(n(r.cost)), clicks: n(r.clicks), impressions: n(r.impressions), sales: r2(sales), value: r2(n(r.conv_value)),
      cpa: sales > 0 ? r2(n(r.cost) / sales) : null, target: target ? r2(target) : null,
      checkouts: products.length && products.every(p => checkoutOk.has(p)) ? r2(n(r.checkouts)) : null,
      campaigns: products.length, products,
      cost_prev: r2(n(r.cost_prev)), clicks_prev: n(r.clicks_prev), sales_prev: r2(n(r.conv_prev)),
      clicks_7: n(r.clicks_7), clicks_p7: n(r.clicks_p7),
      growth: n(r.clicks_p7) > 0 ? r2(n(r.clicks_7) / n(r.clicks_p7) - 1) : (n(r.clicks_7) > 0 ? null : 0),
      first_seen: r.first_seen || null,
    };
  });

  const base: Base = {
    niche, niches, areas: await loadAreas(userId, niche.id), currency, other_currency: inNiche.length - campaigns.length,
    campaigns, period: { from, to, prev_from: prevFrom, days: o.days, today }, rows, targets, checkout: checkoutOk,
  };
  classify(base);
  memo.set(key, { at: Date.now(), base });
  return base;
}

/** Área, tipo e sinais (refeito quando as áreas mudam). */
export function classify(b: Base) {
  const product = productWords(b);
  const newSince = addDays(b.period.to, -13);
  for (const r of b.rows) {
    const area = areaOf(r.term, b.areas);
    r.area = area?.id || null;
    r.kind = kindOf(r.term, area, product);
    const s: Signal[] = [];
    if (r.sales >= 1 && r.target) {
      const ratio = r.cpa! / r.target;
      s.push(ratio <= 1 ? 'vende_bem' : ratio <= 1.25 ? 'perto' : 'caro');
    } else if (r.sales < 1 && r.target && r.cost >= r.target) s.push('so_gasto');
    if (r.clicks_7 >= 5 && r.clicks_7 >= r.clicks_p7 * 1.3 && r.clicks_7 - r.clicks_p7 >= 3) s.push('crescendo');
    else if (r.clicks_p7 >= 5 && r.clicks_7 <= r.clicks_p7 * 0.6) s.push('caindo');
    if (r.first_seen && r.first_seen >= newSince) s.push('novo');
    r.signals = s;
  }
}

export interface ListFilter { area?: string; kind?: string; signal?: string; q?: string; families?: boolean; sort?: string; limit?: number }

/** Filtra, junta famílias e ordena. */
export function listRows(b: Base, f: ListFilter): { rows: TermRow[]; total: number } {
  const q = norm(f.q || '');
  let rows = b.rows.filter(r =>
    (!f.area || (f.area === 'none' ? !r.area : r.area === f.area))
    && (!f.kind || r.kind === f.kind)
    && (!f.signal || r.signals.includes(f.signal as Signal))
    && (!q || r.term.includes(q)));
  if (f.families) {
    const fam = new Map<string, TermRow[]>();
    for (const r of rows) { if (!fam.has(r.family)) fam.set(r.family, []); fam.get(r.family)!.push(r); }
    rows = [...fam.values()].map(list => list.length === 1 ? list[0] : joinFamily(list));
    if (f.signal) rows = rows.filter(r => r.signals.includes(f.signal as Signal) || r.variations);
  }
  const sort = f.sort || 'cost';
  const key = (r: TermRow) => sort === 'sales' ? r.sales * 1e6 + r.cost : sort === 'clicks' ? r.clicks : sort === 'growth' ? (r.clicks_7 - r.clicks_p7) : sort === 'cpa' ? -(r.cpa ?? 1e9) : sort === 'cpc' ? (r.clicks >= 5 ? 1e6 + r.cost / r.clicks : r.clicks ? r.cost / r.clicks : 0) : r.cost;
  rows.sort((a, c) => key(c) - key(a));
  return { rows: rows.slice(0, f.limit || 200), total: rows.length };
}

function joinFamily(list: TermRow[]): TermRow {
  const head = [...list].sort((a, b) => b.clicks - a.clicks)[0];
  const sum = (k: keyof TermRow) => r2(list.reduce((s, r) => s + n(r[k]), 0));
  const products = [...new Set(list.flatMap(r => r.products))];
  const sales = sum('sales'), cost = sum('cost');
  const ck = list.every(r => r.checkouts !== null) ? sum('checkouts') : null;
  const out: TermRow = {
    ...head, cost, clicks: sum('clicks'), impressions: sum('impressions'), sales, value: sum('value'),
    cpa: sales > 0 ? r2(cost / sales) : null, checkouts: ck, products, campaigns: products.length,
    cost_prev: sum('cost_prev'), clicks_prev: sum('clicks_prev'), sales_prev: sum('sales_prev'),
    clicks_7: sum('clicks_7'), clicks_p7: sum('clicks_p7'),
    first_seen: list.map(r => r.first_seen).filter(Boolean).sort()[0] || null,
    variations: list.length - 1,
  };
  out.growth = out.clicks_p7 > 0 ? r2(out.clicks_7 / out.clicks_p7 - 1) : (out.clicks_7 > 0 ? null : 0);
  const s: Signal[] = [];
  if (out.sales >= 1 && out.target) { const ratio = out.cpa! / out.target; s.push(ratio <= 1 ? 'vende_bem' : ratio <= 1.25 ? 'perto' : 'caro'); }
  else if (out.target && out.cost >= out.target) s.push('so_gasto');
  if (out.clicks_7 >= 5 && out.clicks_7 >= out.clicks_p7 * 1.3 && out.clicks_7 - out.clicks_p7 >= 3) s.push('crescendo');
  else if (out.clicks_p7 >= 5 && out.clicks_7 <= out.clicks_p7 * 0.6) s.push('caindo');
  if (head.signals.includes('novo') && list.every(r => r.signals.includes('novo'))) s.push('novo');
  out.signals = s;
  out.term = head.term;
  return out;
}

/** Números do alto da tela, com o período anterior para comparar. */
export function summary(b: Base, rows: TermRow[] = b.rows) {
  const sum = (k: keyof TermRow, list = rows) => r2(list.reduce((s, r) => s + n(r[k]), 0));
  const cost = sum('cost'), sales = sum('sales'), costPrev = sum('cost_prev'), salesPrev = sum('sales_prev');
  const ckRows = rows.filter(r => r.checkouts !== null);
  const ck = sum('checkouts', ckRows), ckSales = sum('sales', ckRows), ckCost = sum('cost', ckRows);
  const waste = rows.filter(r => r.signals.includes('so_gasto'));
  return {
    terms: rows.filter(r => r.clicks > 0).length,
    selling: rows.filter(r => r.sales >= 1).length,
    selling_prev: rows.filter(r => r.sales_prev >= 1).length,
    cost, sales, cpa: sales > 0 ? r2(cost / sales) : null,
    cpa_prev: salesPrev > 0 ? r2(costPrev / salesPrev) : null,
    growing: rows.filter(r => r.signals.includes('crescendo')).length,
    waste: waste.length, waste_cost: sum('cost', waste),
    // Checkout: só dos termos cujas campanhas medem checkout, e só com venda suficiente para a conta valer.
    checkout: ckRows.length && ck > 0 ? {
      checkouts: ck, per_sale: ckSales >= 3 ? r2(ck / ckSales) : null, cost_per_checkout: r2(ckCost / ck),
      share: cost > 0 ? r2(ckCost / cost) : 0,
    } : null,
    campaigns: b.campaigns.length,
  };
}

/** Por área: o resumo de cada uma (chips e leitura da IA). */
export function byArea(b: Base) {
  const out = b.areas.filter(a => a.status === 'ativa').map(a => {
    const rows = b.rows.filter(r => r.area === a.id);
    return { id: a.id, name: a.name, kind: a.kind, source: a.source, words: a.words, ...summary(b, rows) };
  });
  const none = b.rows.filter(r => !r.area);
  return { areas: out, none: summary(b, none) };
}

/**
 * Quadro de decisão: os termos (ou famílias) com mais gasto, cada um num quadro.
 *   escalar  = vende dentro da meta e os cliques sobem;
 *   manter   = vende dentro da meta, cliques parados ou caindo;
 *   observar = acima da meta (ou sem venda) e os cliques sobem;
 *   cortar   = acima da meta (ou sem venda) e os cliques param ou caem.
 * ratio = custo por venda ÷ meta (sem venda: gasto ÷ meta).
 */
export function mapPoints(b: Base, rows: TermRow[]) {
  return rows.filter(r => r.target && r.cost > 0).slice(0, 160).map(r => {
    const ratio = r.sales >= 1 ? r.cpa! / r.target! : r.cost / r.target!;
    const within = r.sales >= 1 && ratio <= 1;
    const up = r.clicks_7 > r.clicks_p7;
    const box = within ? (up ? 'escalar' : 'manter') : (up ? 'observar' : 'cortar');
    return {
      term: r.term, box, ratio: r2(ratio), clicks: r.clicks, cost: r2(r.cost), sales: r.sales, cpa: r.cpa, target: r.target,
      cpc: r.clicks ? r2(r.cost / r.clicks) : null, clicks_7: r.clicks_7, clicks_p7: r.clicks_p7, signals: r.signals, variations: r.variations || 0,
    };
  });
}

// ── Mecanismos novos: trechos que se repetem e ainda não têm área ─────────────

export interface Suggestion { phrase: string; name: string; terms: number; campaigns: number; clicks: number; clicks_7: number; clicks_p7: number; sales: number; cost: number; first_seen: string | null; examples: string[]; emerging: boolean }

/**
 * Trechos de 1 a 3 palavras que aparecem em vários termos e várias campanhas e
 * não caem em nenhuma área (nem foram recusados). Palavras do próprio nicho
 * ("weight loss"), de produto e genéricas não contam.
 * "Surgindo" = cliques subindo e boa parte dos termos é nova.
 */
export function suggestAreas(b: Base, max = 8): Suggestion[] {
  const known = b.areas.flatMap(a => a.words.map(w => words(w).join(' ')));
  const nicheWords = new Set(b.niche.words.flatMap(w => words(w)));
  const product = productWords(b);
  const generic = new Set(('loss lose losing weight fat belly diet fast quick natural naturally pill pills supplement supplements remedy remedies cure treatment home '
    + 'women men woman man over after day days week weeks night morning recipe recipes trick tricks hack plan way ways tips help doctor reviews review buy price cost free '
    + 'side effects effect amazon walmart reddit 2025 2026 2027 youtube video does work really get without with old age 40 50 60 70 high low natural '
    + 'lower lowering reduce reducing down bring cause causes caused food foods eat eating product products ingredient ingredients medication medications medicine '
    + 'drink drinks water shot shots new old real fake legit scam official website site buy order online usa us canada uk australia number one'
    + ' fastest easy easiest simple naturally quickly overnight daily per pound pounds lbs kg control controlled immediately instantly instant permanently forever '
    + 'symptoms symptom signs normal level levels range chart test').split(' '));
  const ok = (w: string) => !isStop(w) && !nicheWords.has(w) && !generic.has(w) && !product.has(w) && !/^\d+$/.test(w) && !hasSymbols(w);
  const cand = new Map<string, { terms: Set<string>; products: Set<string>; clicks: number; c7: number; p7: number; sales: number; cost: number; first: string | null; newTerms: number }>();
  const newSince = addDays(b.period.to, -20);
  for (const r of b.rows) {
    if (r.area) continue;
    const ws = words(r.term);
    const grams = new Set<string>();
    for (let size = 1; size <= 3; size++) {
      for (let i = 0; i + size <= ws.length; i++) {
        const g = ws.slice(i, i + size);
        if (!ok(g[0]) || !ok(g[g.length - 1])) continue;
        if (size === 1 && g[0].length < 4) continue;
        grams.add(g.join(' '));
      }
    }
    for (const g of grams) {
      if (known.some(k => k && (` ${g} `.includes(` ${k} `) || ` ${k} `.includes(` ${g} `)))) continue;
      const c = cand.get(g) || { terms: new Set(), products: new Set(), clicks: 0, c7: 0, p7: 0, sales: 0, cost: 0, first: null, newTerms: 0 };
      c.terms.add(r.term); r.products.forEach(p => c.products.add(p));
      c.clicks += r.clicks; c.c7 += r.clicks_7; c.p7 += r.clicks_p7; c.sales += r.sales; c.cost += r.cost;
      if (r.first_seen && (!c.first || r.first_seen < c.first)) c.first = r.first_seen;
      if (r.first_seen && r.first_seen >= newSince) c.newTerms++;
      cand.set(g, c);
    }
  }
  const refused = new Set(b.areas.filter(a => a.status === 'recusada').flatMap(a => a.words.map(w => words(w).join(' '))));
  let list = [...cand].filter(([g, c]) => c.terms.size >= 4 && c.products.size >= 2 && c.clicks >= 20 && !refused.has(g))
    .map(([g, c]) => ({
      phrase: g, name: titleCase(g), terms: c.terms.size, campaigns: c.products.size, clicks: c.clicks, clicks_7: c.c7, clicks_p7: c.p7,
      sales: r2(c.sales), cost: r2(c.cost), first_seen: c.first, examples: [...c.terms].slice(0, 5),
      emerging: c.c7 >= Math.max(20, c.p7 * 1.5) && c.newTerms >= c.terms.size * 0.4,
    }));
  // Trecho maior que cobre quase tudo do menor ganha ("bariatric yogurt" no lugar de "yogurt").
  list = list.filter(s => !list.some(o => o !== s && o.phrase.includes(s.phrase) && o.terms >= s.terms * 0.7));
  list = list.filter(s => !list.some(o => o !== s && s.phrase.includes(o.phrase) && s.terms < o.terms * 0.7 && o.terms >= s.terms));
  const score = (s: Suggestion) => s.clicks * (s.emerging ? 2 : 1) + s.sales * 50;
  return list.sort((a, c) => score(c) - score(a)).slice(0, max);
}
