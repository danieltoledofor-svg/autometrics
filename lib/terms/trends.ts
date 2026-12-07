import { supabaseAdmin } from '@/lib/googleAds/server';
import type { Base } from './compute';
import { isStop, titleCase, words } from './text';
import { inScope, runCountry, scopeOf, selectRuns, SHARED, unescapeText } from './market';

/**
 * Tendências do nicho: o que está sendo falado agora, cruzando as fontes da
 * Apify (Google Trends, TikTok em alta, vídeos do TikTok, Reddit, X, Amazon).
 *
 * Cada texto coletado vira trechos de 1 a 3 palavras; cada hashtag vira um
 * trecho também ("#bellyfat" encontra "belly fat"). Um trecho ganha força
 * quando aparece em mais de uma fonte, quando tem engajamento, quando o
 * Google Trends diz que a busca sobe, quando a hashtag sobe no TikTok e
 * quando surgiu (ou cresceu) desde a coleta anterior da mesma fonte.
 * Para cada tendência diz quanto disso já foi testado nas campanhas.
 */

type Src = 'trends' | 'tiktok_tags' | 'tiktok' | 'reddit' | 'x' | 'amazon';
const SRC: Src[] = ['trends', 'tiktok_tags', 'tiktok', 'reddit', 'x', 'amazon'];

const GENERIC = new Set(('loss lose losing lost weight fat diet fast quick natural naturally pill pills supplement supplements remedy remedies cure treatment home '
  + 'women men woman man girl girls guy guys over after day days week weeks month months year years night morning recipe recipes trick tricks hack hacks plan way ways tips tip help doctor '
  + 'reviews review buy price cost free side effects effect amazon walmart reddit youtube video videos does work works working really get got without with old age '
  + 'lower reduce down bring cause causes food foods eat eating ate product products ingredient ingredients medication medicine drink drinks water new real fake legit '
  + 'official website site order online usa us best good great better bad easy simple quickly daily pound pounds lbs kg control symptoms signs normal level levels '
  + 'fyp foryou foryoupage fy viral trending tiktok tiktokshop trend explore reels shorts pov story storytime motivation motivated inspiration journey update life lifestyle '
  + 'love like know want need make made going go time first last one two three thing things people everyone someone anyone body health healthy wellness '
  + 'today now just still even much many more most very really also only every need think feel feeling look looking start started help helps helped '
  + 'post posts comment comments share link bio follow page account channel creator creators content check '
  + 'while them they their there these those then than when where what which who whom whose why how about into onto from upon results result tried trying try '
  + 'so too high low slow fast faster quick quickly keep kept disrupted drug drugs thing stuff way lot lots big small little long short full part whole'
).split(' '));

/** Palavras vazias de outras línguas (espanhol, português, alemão, francês, italiano), para mercados fora do inglês. */
const FOREIGN = new Set(('el la los las un una unos unas y o de del al en con por para sin sobre que como mas muy es son esta este esto estos estas ese esa lo le les se su sus mi tu yo nos ya hay ser fue cuando donde porque pero tambien todo todos todas cada '
  + 'o a os as um uma uns umas e ou do da dos das no na nos nas em com por para sem sobre que como mais muito e sao esta este isso esse essa seu sua seus suas meu minha voce nao sim ja tem ter foi quando onde porque mas tambem tudo todos todas cada '
  + 'der die das den dem des ein eine einer eines einem einen und oder von vom zu zum zur mit fur auf aus bei nach uber unter ist sind war wie was wer wenn dass nicht auch noch nur sehr mehr ich du sie wir ihr es sich mein dein sein ihr '
  + 'le la les un une des du de et ou au aux en dans avec par pour sans sur que qui quoi comme plus tres est sont cette ce ces mon ton son ma ta sa mes tes ses je tu il elle nous vous ils elles pas ne aussi tout tous '
  + 'il lo la gli le un uno una dei delle degli di da del dello della in con per senza su che come piu molto sono questa questo quello mio tuo suo non anche tutto tutti'
).split(' '));

/** Não começam nem terminam um trecho ("weight so", "so fast"). */
const EDGE = new Set('so too very fast faster quick quickly really just also even still much many more most'.split(' '));

const STRONG = new Set(['ozempic', 'mounjaro', 'wegovy', 'zepbound', 'glp']);

interface Doc { src: Src; query: string | null; text: string; tags: string[]; eng: number; url: string | null; title: string; at: string | null; rising?: number; up?: boolean }
interface Cand {
  key: string; forms: Map<string, number>; srcs: Map<Src, { docs: number; eng: number }>; examples: { src: Src; title: string; url: string | null; eng: number }[];
  rising: number; tiktokUp: boolean; recent: number; docs: number;
}

const num = (v: any) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const keyOf = (phrase: string) => phrase.replace(/\s+/g, '').replace(/(ies)$/, 'y').replace(/([^s])s$/, '$1');
/** "Breakout" → 5000; "+300%" → 300; "100" → 100. */
const risingValue = (v: string) => /breakout/i.test(v) ? 5000 : num(String(v).replace(/[^\d.]/g, ''));

/** Trechos de 1 a 3 palavras do texto, sem palavra vazia nas pontas. */
function phrases(text: string, skip0: Set<string>): string[] {
  // A busca no singular também cobre o plural ("heater" → "heaters").
  const skip = { has: (w: string) => skip0.has(w) || skip0.has(w.replace(/(ies)$/, 'y').replace(/([^s])s$/, '$1')) || skip0.has(`${w}s`) } as Set<string>;
  const ws = words(text);
  const out = new Set<string>();
  for (let n = 1; n <= 3; n++) {
    for (let i = 0; i + n <= ws.length; i++) {
      const g = ws.slice(i, i + n);
      if (isStop(g[0]) || isStop(g[g.length - 1]) || EDGE.has(g[0]) || EDGE.has(g[g.length - 1]) || FOREIGN.has(g[0]) || FOREIGN.has(g[g.length - 1])) continue;
      if (g.every(w => GENERIC.has(w) || skip.has(w) || isStop(w) || FOREIGN.has(w) || /^\d+$/.test(w))) continue;
      if (n === 1 && (GENERIC.has(g[0]) || skip.has(g[0]) || g[0].length < 4 || onlyCommon(g[0], skip))) continue;
      out.add(g.join(' '));
    }
  }
  return [...out];
}

/** A hashtag é feita só de palavras comuns ou do nicho? ("weightlossjourney" = weight + loss + journey) */
function onlyCommon(tag: string, skip: Set<string>) {
  const ok = (w: string) => GENERIC.has(w) || skip.has(w);
  const can: boolean[] = [true];
  for (let i = 1; i <= tag.length; i++) {
    can[i] = false;
    for (let j = Math.max(0, i - 14); j <= i - 2 && !can[i]; j++) if (can[j] && ok(tag.slice(j, i))) can[i] = true;
  }
  return can[tag.length];
}

async function runsOf(userId: string, niche: any) {
  const db = supabaseAdmin();
  const sc = scopeOf(niche);
  const own = await selectRuns(cols => db.from('term_market_runs').select(cols).eq('niche_id', niche.id).eq('status', 'pronta')
    .in('source', SRC.filter(s => !SHARED.includes(s as any))).order('started_at', { ascending: false }).limit(120));
  const shared = await selectRuns(cols => db.from('term_market_runs').select(cols).eq('user_id', userId).eq('status', 'pronta')
    .in('source', SHARED).order('started_at', { ascending: false }).limit(40));
  // Uma coleta atual por fonte e país (só do alcance escolhido); a anterior só serve de comparação se buscou as mesmas coisas.
  const cur = new Map<string, { id: string; src: Src; q: string }>(), prev = new Map<string, string>();
  const qkey = (q: any) => [...(q || [])].map((x: string) => x.toLowerCase().trim()).sort().join('|');
  for (const r of [...own, ...shared]) {
    if (!inScope(r, sc)) continue;
    const k = `${r.source}|${runCountry(r) || ''}`;
    const c = cur.get(k);
    if (!c) cur.set(k, { id: r.id, src: r.source as Src, q: qkey(r.queries) });
    else if (!prev.has(k) && qkey(r.queries) === c.q) prev.set(k, r.id);
  }
  return {
    cur: [...cur.values()].map(c => ({ id: c.id, src: c.src })),
    prev: [...prev].map(([k, id]) => ({ id, src: k.split('|')[0] as Src })),
  };
}

async function docsOf(runIds: string[]): Promise<Map<string, Doc[]>> {
  const out = new Map<string, Doc[]>();
  if (!runIds.length) return out;
  const { data } = await supabaseAdmin().from('term_market_items').select('run_id, source, query, title, url, metrics, posted_at').in('run_id', runIds).limit(3000);
  for (const raw of data || []) {
    const i = { ...raw, title: unescapeText(raw.title) };
    const m = i.metrics || {};
    const list = out.get(i.run_id) || [];
    const src = i.source as Src;
    if (src === 'trends') {
      for (const x of m.rising || []) list.push({ src, query: i.query || null, text: x.query, tags: [], eng: risingValue(x.value), url: null, title: `${x.query} (${x.value})`, at: null, rising: risingValue(x.value) });
      for (const x of m.top || []) list.push({ src, query: i.query || null, text: x.query, tags: [], eng: num(x.value), url: null, title: x.query, at: null });
    } else if (src === 'tiktok_tags') {
      list.push({ src, query: i.query || null, text: '', tags: [i.title], eng: num(m.views), url: i.url, title: `#${i.title}`, at: null, up: m.direction === 'up' });
    } else if (src === 'tiktok') {
      list.push({ src, query: i.query || null, text: i.title || '', tags: (m.hashtags || []).map((h: string) => String(h).toLowerCase()), eng: num(m.plays), url: i.url, title: i.title, at: i.posted_at });
    } else if (src === 'reddit') {
      list.push({ src, query: i.query || null, text: `${i.title} ${m.body || ''}`, tags: [], eng: num(m.upvotes) + 2 * num(m.comments), url: i.url, title: i.title, at: i.posted_at });
    } else if (src === 'x') {
      list.push({ src, query: i.query || null, text: i.title || '', tags: (String(i.title).match(/#\w+/g) || []).map(t => t.slice(1).toLowerCase()), eng: num(m.likes) + 2 * num(m.retweets), url: i.url, title: i.title, at: i.posted_at });
    } else if (src === 'amazon') {
      list.push({ src, query: i.query || null, text: i.title || '', tags: [], eng: num(m.reviews) * (m.bestseller ? 2 : 1), url: i.url, title: i.title, at: null });
    }
    out.set(i.run_id, list);
  }
  return out;
}

function gather(docs: Doc[], allQueries: Set<string>) {
  const cands = new Map<string, Cand>();
  for (const d of docs) {
    // As palavras da própria busca estão em todo resultado dela; não são tendência.
    const skip = d.query ? new Set(words(d.query)) : allQueries;
    const seen = new Set<string>();
    const add = (form: string, isTag: boolean) => {
      const key = keyOf(form);
      if (key.length < 4 || seen.has(key)) return;
      seen.add(key);
      let c = cands.get(key);
      if (!c) { c = { key, forms: new Map(), srcs: new Map(), examples: [], rising: 0, tiktokUp: false, recent: 0, docs: 0 }; cands.set(key, c); }
      // A forma com espaços ("belly fat") vale mais para mostrar do que a hashtag ("bellyfat").
      c.forms.set(form, (c.forms.get(form) || 0) + (isTag ? 0.5 : 1));
      const s = c.srcs.get(d.src) || { docs: 0, eng: 0 };
      s.docs++; s.eng += d.eng; c.srcs.set(d.src, s);
      c.docs++;
      if (d.rising) c.rising = Math.max(c.rising, d.rising);
      if (d.up) c.tiktokUp = true;
      if (d.at && Date.now() - new Date(d.at).getTime() < 7 * 24 * 3600 * 1000) c.recent++;
      if (c.examples.length < 12 && d.title) c.examples.push({ src: d.src, title: d.title, url: d.url, eng: d.eng });
    };
    for (const p of phrases(d.text, skip)) add(p, false);
    for (const t of d.tags) {
      const tag = t.replace(/[^a-z0-9]/g, '');
      if (tag.length >= 4 && !onlyCommon(tag, skip)) add(tag, true);
    }
  }
  return cands;
}

export interface Trend {
  phrase: string; strength: number; level: 'forte' | 'nascendo' | 'em conversa'; sources: Src[]; mentions: number;
  rising: string | null; tiktok_up: boolean; change: 'nova' | 'subindo' | 'caindo' | 'estável' | null; recent: number;
  examples: { src: Src; title: string; url: string | null }[];
  tested: { terms: number; clicks: number; sales: number; cost: number; cpa: number | null };
}

export async function detectTrends(userId: string, b: Base): Promise<{ trends: Trend[]; sources: Src[] }> {
  const { cur, prev } = await runsOf(userId, b.niche);
  const docsByRun = await docsOf([...cur, ...prev].map(r => r.id));
  const docs = cur.flatMap(r => docsByRun.get(r.id) || []);
  const before = prev.flatMap(r => docsByRun.get(r.id) || []);
  const skip = new Set(b.niche.market_queries.flatMap(q => words(q)));
  const now = gather(docs, skip);
  const old = gather(before, skip);
  const hadPrev = new Set(prev.map(r => r.src));

  // Engajamento relativo dentro de cada fonte (uma curtida no X não vale uma view no TikTok).
  const maxEng = new Map<Src, number>();
  for (const c of now.values()) for (const [s, v] of c.srcs) maxEng.set(s, Math.max(maxEng.get(s) || 0, v.eng));
  const nicheTag = (key: string) => b.niche.words.some(w => key.includes(keyOf(w))) || [...skip].some(w => w.length >= 5 && key.includes(w));

  const scored: (Trend & { key: string })[] = [];
  for (const c of now.values()) {
    const sources = [...c.srcs.keys()];
    // Hashtag em alta da Saúde em geral só entra se for do nicho ou aparecer em outra fonte.
    if (sources.length === 1 && sources[0] === 'tiktok_tags' && !nicheTag(c.key)) continue;
    let strength = sources.length * 3;
    for (const [s, v] of c.srcs) { const mx = maxEng.get(s) || 1; strength += Math.log10(1 + v.eng) / Math.log10(1 + mx); }
    const risingBonus = c.rising >= 5000 ? 3 : c.rising >= 200 ? 2 : c.rising >= 50 ? 1 : 0;
    strength += risingBonus + (c.tiktokUp ? 2 : 0);
    let change: Trend['change'] = null;
    const o = old.get(c.key);
    const comparable = sources.filter(s => hadPrev.has(s));
    if (comparable.length) {
      const nowN = comparable.reduce((sum, s) => sum + (c.srcs.get(s)?.docs || 0), 0);
      const oldN = comparable.reduce((sum, s) => sum + (o?.srcs.get(s)?.docs || 0), 0);
      change = !oldN ? 'nova' : nowN >= oldN * 1.5 ? 'subindo' : nowN <= oldN * 0.6 ? 'caindo' : 'estável';
      strength += change === 'nova' ? 1.5 : change === 'subindo' ? 1 : change === 'caindo' ? -1 : 0;
    }
    if (c.docs < 2 && !risingBonus && !c.tiktokUp) continue;
    if (sources.length < 2 && !risingBonus && !c.tiktokUp && change !== 'nova') continue;
    const phrase = [...c.forms].sort((x, y) => (y[0].includes(' ') ? 1 : 0) - (x[0].includes(' ') ? 1 : 0) || y[1] - x[1])[0][0];
    const level: Trend['level'] = sources.length >= 3 || (sources.length >= 2 && (risingBonus >= 2 || c.tiktokUp)) ? 'forte'
      : risingBonus || c.tiktokUp || change === 'nova' ? 'nascendo' : 'em conversa';
    scored.push({
      key: c.key, phrase, strength: Math.round(strength * 10) / 10, level, sources, mentions: c.docs,
      rising: c.rising >= 5000 ? 'Breakout' : c.rising ? `+${Math.round(c.rising)}%` : null, tiktok_up: c.tiktokUp, change, recent: c.recent,
      examples: c.examples.sort((x, y) => y.eng - x.eng).filter((e, i, a) => a.findIndex(z => z.src === e.src) === i || i < 3).slice(0, 4).map(({ src, title, url }) => ({ src, title: String(title).slice(0, 140), url })),
      tested: tested(b, phrase),
    });
  }
  // Pedaços do mesmo trecho ("apple", "cider", "apple cider vinegar") viram um só: fica o mais longo.
  scored.sort((x, y) => y.strength - x.strength || y.phrase.length - x.phrase.length);
  const kept: typeof scored = [];
  for (const t of scored) {
    // Mesmas palavras em outra ordem ("heater portable space" = "portable space heater") também são o mesmo trecho.
    const bag = (p: string) => words(p).map(w => keyOf(w)).sort().join(' ');
    const sameWords = kept.find(k => bag(k.phrase) === bag(t.phrase));
    if (sameWords) continue;
    const twin = kept.find(k => (k.key.includes(t.key) || t.key.includes(k.key)) && Math.min(k.mentions, t.mentions) >= Math.max(k.mentions, t.mentions) * 0.6);
    if (twin) { if (t.key.length > twin.key.length && t.strength >= twin.strength - 0.5) Object.assign(twin, t); continue; }
    kept.push(t);
    if (kept.length >= 25) break;
  }
  return { trends: kept.map(({ key, ...t }) => ({ ...t, phrase: STRONG.has(key) ? titleCase(t.phrase) : t.phrase })), sources: SRC.filter(s => cur.some(r => r.src === s)) };
}

/** Quanto da tendência já foi testado nas campanhas do nicho (termos que contêm as palavras dela). */
function tested(b: Base, phrase: string) {
  const ws = words(phrase).filter(w => !isStop(w));
  const r2 = (v: number) => Math.round(v * 100) / 100;
  if (!ws.length) return { terms: 0, clicks: 0, sales: 0, cost: 0, cpa: null };
  const joined = ws.join('');
  const rows = b.rows.filter(r => { const t = ` ${words(r.term).join(' ')} `; return ws.every(w => t.includes(` ${w}`)) || (ws.length === 1 && t.replace(/\s/g, '').includes(joined)); });
  const sales = r2(rows.reduce((s, r) => s + r.sales, 0)), cost = r2(rows.reduce((s, r) => s + r.cost, 0));
  return { terms: rows.length, clicks: rows.reduce((s, r) => s + r.clicks, 0), sales, cost, cpa: sales > 0 ? r2(cost / sales) : null };
}
