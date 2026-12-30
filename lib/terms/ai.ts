import { supabaseAdmin } from '@/lib/googleAds/server';
import { aiEnabled, askJson } from '@/lib/ai/openrouter';
import { jevChoose, jevEnabled } from '@/lib/ai/jev';
import { formatMoney } from '@/lib/analysis/labels';
import { byArea, KIND_PT, listRows, SIGNAL_PT, summary, suggestAreas, type Base, type TermRow } from './compute';
import { COUNTRIES, LANGS, marketSummary, scopeOf, TIKTOK_CATS } from './market';
import { detectTrends } from './trends';
import { hasSymbols, norm, words } from './text';

/**
 * IA da aba Termos (OpenRouter, função "termos", modelo barato por padrão) e o Jev.
 *
 * - leitura do nicho: o que os números dizem, em poucos pontos;
 * - mercado × campanhas: assuntos em alta fora do Google cruzados com o que já foi testado;
 * - plano de teste: termos para começar e evitar, ângulos e grupos, a partir do histórico;
 * - tradução: termos em escrita de símbolos (japonês, coreano…), guardada para sempre;
 * - Jev: "padrão firme" ou "pode ser acaso" para os termos que vendem ou só gastam.
 *
 * A IA nunca inventa número: recebe a lista com números e devolve só os
 * índices escolhidos e o texto; os números da tela saem do código.
 */

const RULES = `Regras de linguagem, obrigatórias:
- Português do Brasil simples e direto, frases curtas. Nada de jargão ou palavra em inglês (proibido: insight, performance, cluster, funil, mismatch, compliance, "custo por ação"). Siglas do dia a dia valem: CPA, CPC, CTR.
- Os termos de pesquisa ficam como as pessoas digitaram (em inglês ou outra língua), entre aspas.
- Não invente números: use só os que vierem no pedido, sem refazer conta.
- Pouca venda (1 ou 2): diga que ainda é cedo para concluir.
- Fale das "campanhas do nicho". Nunca cite outros usuários ou contas.`;

const r2 = (x: number) => Math.round(x * 100) / 100;

function line(r: TermRow, money: (v: number) => string, areaName: (id: string | null) => string) {
  const parts = [`"${r.term}"`, areaName(r.area), KIND_PT[r.kind], `${r.campaigns} camp.`, `${r.clicks} cliques`, `gasto ${money(r.cost)}`, `${r.sales} vendas`];
  if (r.cpa !== null) parts.push(`CPA ${money(r.cpa)}`);
  if (r.target) parts.push(`meta ${money(r.target)}`);
  if (r.checkouts !== null && r.checkouts > 0) parts.push(`${r.checkouts} checkouts`);
  parts.push(`cliques 7d ${r.clicks_7} vs ${r.clicks_p7} antes`);
  if (r.signals.length) parts.push(r.signals.map(s => SIGNAL_PT[s]).join(', '));
  if (r.translation) parts.push(`tradução: ${r.translation}`);
  return parts.join(' · ');
}

// ── Leitura do nicho ───────────────────────────────────────────────────────

export async function nicheReading(userId: string, b: Base, areaId?: string | null) {
  if (!aiEnabled()) throw new Error('A IA não está ligada neste servidor.');
  const money = (v: number) => formatMoney(v, b.currency);
  const areaName = (id: string | null) => b.areas.find(a => a.id === id)?.name || 'sem área';
  const rows = areaId ? b.rows.filter(r => r.area === areaId) : b.rows;
  const s = summary(b, rows);
  const pick = (signal: string, sort: string, n: number) => listRows({ ...b, rows }, { signal, sort, families: true, limit: n }).rows;
  const areas = byArea(b).areas.map(a => `- ${a.name} (${a.kind}): ${a.terms} termos, gasto ${money(a.cost)}, ${a.sales} vendas${a.cpa ? `, CPA ${money(a.cpa)}` : ''}, crescendo ${a.growing}, só gasto ${a.waste}`).join('\n');
  const sugg = suggestAreas(b, 5).map(x => `- "${x.phrase}": ${x.terms} termos, ${x.campaigns} campanhas, ${x.clicks} cliques, ${x.sales} vendas${x.emerging ? ', SURGINDO' : ''}`).join('\n');
  const prompt = [
    `NICHO: ${b.niche.name}${areaId ? ` · ÁREA: ${areaName(areaId)}` : ''} · ${b.campaigns.length} campanhas · últimos ${b.period.days} dias (${b.period.from} a ${b.period.to}).`,
    `TOTAL: ${s.terms} termos com clique, ${s.selling} venderam (antes: ${s.selling_prev}), gasto ${money(s.cost)}, ${s.sales} vendas, CPA ${s.cpa ? money(s.cpa) : '—'} (antes: ${s.cpa_prev ? money(s.cpa_prev) : '—'}), ${s.growing} crescendo, ${s.waste} só gasto (${money(s.waste_cost)}).`,
    s.checkout ? `CHECKOUT (campanhas que medem): ${s.checkout.checkouts} checkouts, ${s.checkout.per_sale ?? '—'} checkouts por venda, ${money(s.checkout.cost_per_checkout)} por checkout.` : 'CHECKOUT: as campanhas não medem.',
    areaId ? '' : `ÁREAS:\n${areas || '(nenhuma)'}`,
    areaId ? '' : `TRECHOS NOVOS SEM ÁREA:\n${sugg || '(nenhum)'}`,
    `MAIS VENDERAM:\n${pick('', 'sales', 15).filter(r => r.sales > 0).map(r => line(r, money, areaName)).join('\n') || '(nenhum)'}`,
    `CRESCENDO:\n${pick('crescendo', 'growth', 10).map(r => line(r, money, areaName)).join('\n') || '(nenhum)'}`,
    `SÓ GASTO:\n${pick('so_gasto', 'cost', 10).map(r => line(r, money, areaName)).join('\n') || '(nenhum)'}`,
    `CAROS:\n${pick('caro', 'cost', 8).map(r => line(r, money, areaName)).join('\n') || '(nenhum)'}`,
  ].filter(Boolean).join('\n\n');
  let usage = { model: '', cost: 0 };
  const out = await askJson<{ pontos: { titulo: string; texto: string }[] }>({
    fn: 'termos', userId, maxTokens: 1400, onUsage: u => { usage = u; },
    system: `Você lê os termos de pesquisa de um nicho de campanhas do Google Ads de um afiliado (produtos de saúde) e aponta o que funciona, o que está crescendo e o que só gasta, comparando mecanismos (áreas), termos amplos, cauda longa e nome de produto.

${RULES}
- Até 5 pontos, do mais importante ao menos. Cada ponto: título curto (até 8 palavras) e texto de até 2 frases com os números.
- Se houver trecho SURGINDO sem área, diga que é um mecanismo novo aparecendo.

Responda só JSON: {"pontos":[{"titulo":"...","texto":"..."}]}`,
    user: prompt,
  });
  const content = { pontos: (out.pontos || []).slice(0, 5).map(p => ({ titulo: String(p.titulo || ''), texto: String(p.texto || '') })) };
  const { data } = await supabaseAdmin().from('term_readings').insert({
    user_id: userId, niche_id: b.niche.id, area_id: areaId || null, period: `d${b.period.days}`, content, model: usage.model, cost_usd: usage.cost,
  }).select('id, content, model, cost_usd, created_at, period, area_id').single();
  return data;
}

export async function lastReading(userId: string, nicheId: string, kind: 'nicho' | 'mercado', areaId?: string | null) {
  let q = supabaseAdmin().from('term_readings').select('id, content, model, cost_usd, created_at, period, area_id').eq('user_id', userId).eq('niche_id', nicheId);
  // 'paginas': tendências pedidas na aba Páginas (app/api/pages/trends), com outro formato.
  q = kind === 'mercado' ? q.eq('period', 'mercado') : q.neq('period', 'mercado').neq('period', 'paginas');
  q = areaId ? q.eq('area_id', areaId) : q.is('area_id', null);
  const { data } = await q.order('created_at', { ascending: false }).limit(1);
  return data?.[0] || null;
}

// ── Mercado × campanhas ────────────────────────────────────────────────────

/** Quanto do assunto já apareceu nas campanhas do nicho. */
export function testedOf(b: Base, topic: string) {
  const ws = words(topic).filter(w => w.length > 2);
  if (!ws.length) return { terms: 0, clicks: 0, sales: 0, cost: 0, cpa: null as number | null };
  const rows = b.rows.filter(r => { const t = ` ${words(r.term).join(' ')} `; return ws.every(w => t.includes(` ${w}`)); });
  const sales = r2(rows.reduce((s, r) => s + r.sales, 0)), cost = r2(rows.reduce((s, r) => s + r.cost, 0));
  return { terms: rows.length, clicks: rows.reduce((s, r) => s + r.clicks, 0), sales, cost, cpa: sales > 0 ? r2(cost / sales) : null };
}

export async function marketCross(userId: string, b: Base) {
  if (!aiEnabled()) throw new Error('A IA não está ligada neste servidor.');
  const sc = scopeOf(b.niche);
  const [m, found] = await Promise.all([marketSummary(b.niche.id, userId, sc), detectTrends(userId, b)]);
  if (!found.trends.length) throw new Error('Ainda não há coleta do mercado neste nicho (ou ela não trouxe nada que se repita entre as fontes).');
  const money = (v: number) => formatMoney(v, b.currency);
  const areas = byArea(b).areas.map(a => `- ${a.name}: ${a.sales} vendas, CPA ${a.cpa ? money(a.cpa) : '—'}, ${a.terms} termos`).join('\n');
  const SRC_PT: Record<string, string> = { trends: 'Google Trends', tiktok_tags: 'hashtag em alta no TikTok', tiktok: 'vídeos TikTok', reddit: 'Reddit', x: 'X', amazon: 'Amazon' };
  const list = found.trends.map((t, i) => {
    const sig = [t.rising ? `Trends ${t.rising}` : '', t.tiktok_up ? 'hashtag subindo no TikTok' : '', t.change && t.change !== 'estável' ? `desde a coleta anterior: ${t.change}` : ''].filter(Boolean).join('; ');
    const tested = t.tested.terms ? `${t.tested.terms} termos nas campanhas, ${t.tested.sales} vendas${t.tested.cpa ? `, ${money(t.tested.cpa)}/venda` : ''}` : 'nunca apareceu nas campanhas';
    return `${i + 1}. "${t.phrase}" — ${t.sources.map(s => SRC_PT[s]).join(' + ')}; ${t.mentions} menções${sig ? `; ${sig}` : ''}; ${tested}\n   ex.: ${t.examples.map(e => `[${SRC_PT[e.src]}] ${e.title}`).join(' | ').slice(0, 400)}`;
  }).join('\n');
  const prompt = [
    `NICHO: ${b.niche.name}. MERCADO: ${sc.countries.map(c => COUNTRIES.find(x => x.code === c)?.name || c).join(', ')}, buscas em ${LANGS.find(l => l.code === sc.lang)?.name.toLowerCase() || sc.lang}. ÁREAS (mecanismos) já trabalhadas nas campanhas:\n${areas || '(nenhuma)'}`,
    `TRECHOS QUE SE REPETEM ENTRE AS FONTES AGORA (do mais forte para o mais fraco):\n${list}`,
    m.tiktok_tags.length ? `HASHTAGS EM ALTA NO TIKTOK (${TIKTOK_CATS.find(c => c.id === sc.tiktok)?.name || 'todas as categorias'}; ${sc.countries.join(', ')}; 7 dias), para contexto: ${m.tiktok_tags.slice(0, 20).map(t => `#${t.tag}${t.direction === 'up' ? '↑' : ''}`).join(' ')}` : '',
  ].filter(Boolean).join('\n\n');
  let usage = { model: '', cost: 0 };
  const out = await askJson<{ movimento: string; assuntos: { assunto: string; busca: string; fontes: string[]; forca: number; momento: string; o_que_dizem: string; idx?: number }[]; dores: string[] }>({
    fn: 'termos', userId, maxTokens: 2000, onUsage: u => { usage = u; },
    system: `Você lê o que está sendo falado agora fora do Google (Google Trends, TikTok, Reddit, X, Amazon) num nicho (produto de saúde ou produto físico de e-commerce) e aponta as tendências do momento para um afiliado que anuncia no Google.

${RULES}
- A lista vem de um contador de palavras: tem ruído (palavras soltas genéricas). Junte as que são o mesmo assunto ("apple cider vinegar" e "acv"), ignore as genéricas e fique com o que é mecanismo, ingrediente, receita, produto, dor ou promessa.
- "movimento": 2 ou 3 frases curtas dizendo o que está se mexendo agora no nicho e o que isso sugere. Cite números da lista.
- "assuntos": até 8 tendências, da mais forte para a mais fraca. "busca" é como a pessoa digitaria no Google, na língua do mercado, de 1 a 4 palavras. "fontes" só entre: trends, tiktok_tags, tiktok, reddit, x, amazon (as que aparecem na lista). "forca" de 1 a 5. "momento": "nascendo" (sinal novo ou subindo forte, poucas fontes), "em alta" (várias fontes e subindo) ou "constante" (muito falado, sem sinal de subida). "o_que_dizem": 1 frase sobre o que as pessoas falam ou procuram. "idx": o número do trecho da lista que mais representa o assunto.
- "dores": até 4 frases curtas com as dores ou dúvidas que mais aparecem.

Responda só JSON: {"movimento":"...","assuntos":[{"assunto":"...","busca":"...","fontes":["trends"],"forca":3,"momento":"nascendo","o_que_dizem":"...","idx":1}],"dores":["..."]}`,
    user: prompt,
  });
  const content = {
    movimento: String(out.movimento || ''),
    assuntos: (out.assuntos || []).slice(0, 8).map(a => ({
      assunto: String(a.assunto || ''), busca: String(a.busca || a.assunto || ''),
      fontes: (a.fontes || []).filter(f => ['trends', 'tiktok_tags', 'tiktok', 'reddit', 'x', 'amazon'].includes(f)),
      forca: Math.max(1, Math.min(5, Math.round(Number(a.forca) || 1))), momento: ['nascendo', 'em alta', 'constante'].includes(a.momento) ? a.momento : 'constante',
      o_que_dizem: String(a.o_que_dizem || ''),
      exemplos: (found.trends[(Number(a.idx) || 0) - 1]?.examples || []).slice(0, 3),
    })),
    dores: (out.dores || []).slice(0, 4).map(String),
  };
  const { data } = await supabaseAdmin().from('term_readings').insert({
    user_id: userId, niche_id: b.niche.id, period: 'mercado', content, model: usage.model, cost_usd: usage.cost,
  }).select('id, content, model, cost_usd, created_at, period, area_id').single();
  return data;
}

// ── Plano de teste ─────────────────────────────────────────────────────────

export async function testPlan(userId: string, b: Base, input: string) {
  if (!aiEnabled()) throw new Error('A IA não está ligada neste servidor.');
  const money = (v: number) => formatMoney(v, b.currency);
  const areaName = (id: string | null) => b.areas.find(a => a.id === id)?.name || 'sem área';
  const good = listRows(b, { sort: 'sales', limit: 400 }).rows.filter(r => r.sales >= 1 && r.signals.some(s => s === 'vende_bem' || s === 'perto')).slice(0, 70);
  const bad = listRows(b, { signal: 'so_gasto', sort: 'cost', limit: 50 }).rows;
  const market = await lastReading(userId, b.niche.id, 'mercado');
  const areas = byArea(b).areas.map(a => `- ${a.name} (${a.kind}): ${a.sales} vendas, CPA ${a.cpa ? money(a.cpa) : '—'}, ${a.terms} termos`).join('\n');
  const prompt = [
    `O QUE VAI SER TESTADO: ${input}`,
    `NICHO: ${b.niche.name} · histórico de ${b.campaigns.length} campanhas, últimos ${b.period.days} dias.`,
    `ÁREAS:\n${areas || '(nenhuma)'}`,
    `TERMOS QUE VENDERAM (índice: dados):\n${good.map((r, i) => `B${i}: ${line(r, money, areaName)}`).join('\n') || '(nenhum)'}`,
    `TERMOS QUE SÓ GASTARAM:\n${bad.map((r, i) => `W${i}: ${line(r, money, areaName)}`).join('\n') || '(nenhum)'}`,
    market ? `MERCADO (última leitura):\n${(market.content?.assuntos || []).map((a: any) => `- ${a.assunto} (${a.fontes.join(', ')}, força ${a.forca}): ${a.o_que_dizem}`).join('\n')}\nDores: ${(market.content?.dores || []).join(' | ')}` : 'MERCADO: sem coleta.',
  ].join('\n\n');
  let usage = { model: '', cost: 0 };
  const out = await askJson<any>({
    fn: 'termos', userId, maxTokens: 2200, onUsage: u => { usage = u; },
    system: `Você ajuda um afiliado a montar a primeira versão de uma campanha de pesquisa no Google Ads para um teste novo, usando o que já vendeu e o que só gastou nas campanhas do mesmo nicho.

${RULES}
- "comece": até 10 índices B (termos que venderam) mais parecidos com o que vai ser testado (mesmo mecanismo, mesma dor, mesmo público).
- "evite": até 10 índices W que viram palavra negativa desde o início.
- "palavras_novas": até 12 palavras-chave novas em inglês (ou na língua dos termos), ligadas ao que vai ser testado, que ainda não estão na lista; "tipo" é EXACT ou PHRASE.
- "angulos": até 4 frases com ângulos para os anúncios, tirados do mercado e dos termos que venderam.
- "grupos": 2 ou 3 grupos de anúncios: nome, tipo (mecanismo, cauda longa, amplo ou produto), o que entra e por quê (1 frase, com número se houver).
- "fora": até 3 coisas que ficam fora do teste, com o porquê em 1 frase.
- "resumo": 2 frases.

Responda só JSON: {"resumo":"...","comece":["B0"],"evite":["W0"],"palavras_novas":[{"texto":"...","tipo":"PHRASE"}],"angulos":["..."],"grupos":[{"nome":"...","tipo":"...","o_que_entra":"...","por_que":"..."}],"fora":[{"nome":"...","por_que":"..."}]}`,
    user: prompt,
  });
  const pickIdx = (list: any[], prefix: string, from: TermRow[]) => [...new Set((list || []).map(String))]
    .map(x => Number(x.replace(prefix, ''))).filter(i => Number.isInteger(i) && from[i]).map(i => from[i]);
  const rowOut = (r: TermRow) => ({ term: r.term, area: areaName(r.area), kind: r.kind, sales: r.sales, cost: r.cost, cpa: r.cpa, campaigns: r.campaigns, checkouts: r.checkouts });
  const content = {
    resumo: String(out.resumo || ''),
    comece: pickIdx(out.comece, 'B', good).slice(0, 10).map(rowOut),
    evite: pickIdx(out.evite, 'W', bad).slice(0, 10).map(rowOut),
    palavras_novas: (out.palavras_novas || []).slice(0, 12).map((k: any) => ({ texto: String(k.texto || '').trim(), tipo: k.tipo === 'EXACT' ? 'EXACT' : 'PHRASE' })).filter((k: any) => k.texto),
    angulos: (out.angulos || []).slice(0, 4).map(String),
    grupos: (out.grupos || []).slice(0, 3).map((g: any) => ({ nome: String(g.nome || ''), tipo: String(g.tipo || ''), o_que_entra: String(g.o_que_entra || ''), por_que: String(g.por_que || '') })),
    fora: (out.fora || []).slice(0, 3).map((g: any) => ({ nome: String(g.nome || ''), por_que: String(g.por_que || '') })),
    base: { campanhas: b.campaigns.length, dias: b.period.days, moeda: b.currency },
  };
  const { data } = await supabaseAdmin().from('term_plans').insert({
    user_id: userId, niche_id: b.niche.id, input: input.slice(0, 1000), content, model: usage.model, cost_usd: usage.cost,
  }).select('id, input, content, model, cost_usd, created_at').single();
  return data;
}

// ── Tradução ───────────────────────────────────────────────────────────────

/** Traduções já guardadas para os termos pedidos. */
export async function translationsFor(terms: string[]): Promise<Map<string, string>> {
  const want = [...new Set(terms.filter(hasSymbols).map(norm))];
  const out = new Map<string, string>();
  for (let i = 0; i < want.length; i += 200) {
    const { data } = await supabaseAdmin().from('term_translations').select('term, translation').in('term', want.slice(i, i + 200));
    for (const r of data || []) if (r.translation) out.set(r.term, r.translation);
  }
  return out;
}

/** Traduz (e guarda) os termos em escrita de símbolos que ainda não têm tradução. Até 80 por vez. */
export async function translateMissing(userId: string, terms: string[]): Promise<Map<string, string>> {
  const known = await translationsFor(terms);
  const missing = [...new Set(terms.filter(hasSymbols).map(norm))].filter(t => !known.has(t)).slice(0, 80);
  if (!missing.length || !aiEnabled()) return known;
  const out = await askJson<{ itens: { i: number; lingua: string; traducao: string }[] }>({
    fn: 'termos', userId, maxTokens: 2500,
    system: `Traduza para o português do Brasil termos de pesquisa do Google. Tradução curta e literal do que a pessoa quis buscar. Diga a língua em português (japonês, coreano, chinês, russo, árabe…).
Responda só JSON: {"itens":[{"i":0,"lingua":"japonês","traducao":"..."}]}`,
    user: missing.map((t, i) => `${i}: ${t}`).join('\n'),
  });
  const rows = (out.itens || []).filter(x => missing[x.i] && x.traducao).map(x => ({ term: missing[x.i], language: String(x.lingua || ''), translation: String(x.traducao).slice(0, 200) }));
  if (rows.length) await supabaseAdmin().from('term_translations').upsert(rows, { onConflict: 'term' });
  for (const r of rows) known.set(r.term, r.translation);
  return known;
}

// ── Jev ────────────────────────────────────────────────────────────────────

const PATTERN = {
  padrao: {
    type: 'choice',
    instructions: 'An affiliate studies Google Ads search terms of one health niche across many campaigns. Is the result of this search term a reliable pattern, or could it be chance?',
    criteria: {
      firme: 'Reliable pattern: enough spend and sales, and it shows up in more than one campaign, so it is safe to use in the next campaigns.',
      acaso: 'Could be chance: few sales, little spend, or only one campaign; it may not repeat.',
    },
  },
};
const salesBucket = (c: number) => (c <= 0 ? 'no sales' : c < 1.5 ? 'about 1 sale' : c < 4 ? 'a few sales (2-3)' : c < 10 ? 'several sales (4-9)' : 'many sales (10 or more)');
const campBucket = (n: number) => (n <= 1 ? 'only 1 campaign' : n <= 3 ? '2-3 campaigns' : '4 or more campaigns');
function vsTarget(r: TermRow) {
  if (!r.target) return 'no target';
  if (r.sales >= 1) { const x = r.cpa! / r.target; return x < 0.8 ? 'cost per sale clearly below the target' : x <= 1.1 ? 'cost per sale close to the target' : x <= 1.5 ? 'cost per sale somewhat above the target' : 'cost per sale far above the target'; }
  const x = r.cost / r.target; return x < 1 ? 'spent less than one target sale' : x < 2 ? 'spent 1 to 2 target sales without selling' : 'spent more than 2 target sales without selling';
}

const jevCache = new Map<string, { at: number; out: Record<string, 'firme' | 'acaso'> }>();

/** Jev nos termos com sinal de venda ou de desperdício (até 24). Guardado por 30 minutos. */
export async function jevTerms(userId: string, b: Base): Promise<Record<string, 'firme' | 'acaso'>> {
  if (!jevEnabled()) return {};
  const key = `${userId}|${b.niche.id}|${b.period.days}`;
  const hit = jevCache.get(key);
  if (hit && Date.now() - hit.at < 30 * 60 * 1000) return hit.out;
  const rows = [
    ...listRows(b, { sort: 'sales', limit: 14 }).rows.filter(r => r.sales >= 1),
    ...listRows(b, { signal: 'so_gasto', sort: 'cost', limit: 10 }).rows,
  ];
  const out: Record<string, 'firme' | 'acaso'> = {};
  const queue = [...rows];
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let r = queue.shift(); r; r = queue.shift()) {
      const a = await jevChoose({ userId, productId: null }, {
        item_type: 'search term', sales: salesBucket(r.sales), versus_target: vsTarget(r), found_in: campBucket(r.campaigns),
        sales_source: 'google conversions', clicks_trend: r.clicks_7 > r.clicks_p7 * 1.3 ? 'growing' : r.clicks_7 < r.clicks_p7 * 0.6 ? 'falling' : 'stable',
      }, PATTERN, 'padrao', ['firme', 'acaso']);
      if (a) out[r.term] = a.choice as 'firme' | 'acaso';
    }
  }));
  jevCache.set(key, { at: Date.now(), out });
  return out;
}
