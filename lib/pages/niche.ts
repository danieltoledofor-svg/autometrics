/**
 * Pesquisa de psicologia do nicho (prompt do dono "Pesquisa de Psicologia
 * Comportamental de Nicho"), feita em cima de falas reais.
 *
 * A IA nunca escreve uma citação: ela só aponta o número da fala, e o texto e o
 * link vêm do que foi coletado. Ponto sem fala válida vira hipótese.
 */
export interface Evidence { n: number; text: string; source: string; url: string | null; date: string | null; thread: string }
export type Trust = 'alta' | 'media' | 'baixa' | 'hipotese';
export interface Insight { title: string; text: string; why: string; ids: number[]; trust: Trust }
export interface Report {
  summary: string;
  sections: Record<string, Insight[]>;
  scene: { text: string; query: string; ids: number[] };
  pt: Record<string, string>;
  gaps: string;
}

/** Seções do prompt do dono, na ordem dele. */
export const SECTIONS: { key: string; label: string; ask: string }[] = [
  { key: 'core', label: 'Psicologia central', ask: '3 a 5 padrões que mais explicam como este público pensa e sente' },
  { key: 'desires', label: 'Desejos', ask: '4 a 6: o que dizem querer (racional), o que querem de verdade (emocional) e o que está no fundo (dignidade, controle, alívio, pertencimento). Diga o tipo no título' },
  { key: 'journey', label: 'Progressão emocional', ask: '4 a 6 estágios da jornada, em ordem; em "por_que", o que empurra para o próximo' },
  { key: 'loops', label: 'Pensamentos que se repetem', ask: '5 a 8 frases e desculpas recorrentes; em "por_que", a função delas para a pessoa' },
  { key: 'sensory', label: 'Linguagem do sofrimento', ask: '6 a 10 expressões e comparações que usam para descrever o que sentem; no título, a expressão no idioma original' },
  { key: 'identity', label: 'Feridas de identidade', ask: '3 a 5 perdas de papel, orgulho, autonomia ou função' },
  { key: 'social', label: 'Reação dos outros', ask: '3 a 5: como família, colegas e médicos reagem, o que piora e o que alivia' },
  { key: 'beliefs', label: 'Crenças', ask: '5 a 8: limitantes, tidas como verdade e de esperança. Diga o tipo no título' },
  { key: 'objections', label: 'Desconfianças', ask: '3 a 6 motivos para não acreditar em mais uma solução, e o que já tentaram' },
  { key: 'profiles', label: 'Perfis', ask: '3 a 4 tipos de pessoa: nome curto no título; traços, emoção principal e o que já sabe sobre o problema no texto' },
];
export const TRUST_LABEL: Record<Trust, string> = { alta: 'Confiança alta', media: 'Confiança média', baixa: 'Confiança baixa', hipotese: 'Hipótese: sem fala que comprove' };

const flat = (s: any) => String(s || '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const iso = (v: any) => { const d = new Date(v); return v && !isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : null; };
const BOT = /\b(i am a bot|this action was performed automatically|automoderator|contact the moderators|your (post|submission) (has been|was) removed)\b/i;
const AD = /(use (my )?code\b|promo code|affiliate|discount link|dm me for|link in (my )?bio)/i;

export const MAX_EVIDENCE = 170;
const MAX_CHARS = 60_000;
/** Falas aproveitáveis: sem robô, propaganda, texto apagado ou curto demais. Intercala as conversas para uma só não dominar. */
export function toEvidence(items: any[], material = ''): Evidence[] {
  const threads = new Map<string, Omit<Evidence, 'n'>[]>();
  const seen = new Set<string>();
  const add = (key: string, e: Omit<Evidence, 'n'>) => {
    const id = e.text.toLowerCase().slice(0, 160);
    if (e.text.length < 40 || /^\[(deleted|removed)\]/i.test(e.text) || BOT.test(e.text) || AD.test(e.text) || seen.has(id)) return;
    seen.add(id);
    threads.set(key, [...(threads.get(key) || []), e]);
  };
  // Colado pelo dono: cada linha ou bloco é uma fala.
  for (const block of material.split(/\n\s*\n|\r?\n/)) add('colado', { text: flat(block).slice(0, 700), source: 'Material colado', url: null, date: null, thread: '' });
  const sub = new Map<string, string>();
  for (const it of items) if (it?.type === 'post' && it.id) sub.set(it.id, it.subreddit || '');
  for (const it of items) {
    const link = (p: any) => (typeof p === 'string' && p.startsWith('/r/') ? `https://www.reddit.com${p}` : null);
    if (it?.type === 'comment' && it.author !== 'AutoModerator') {
      const name = sub.get(it.postId) || /^\/r\/([^/]+)/.exec(it.permalink || '')?.[1] || '';
      add(it.postId || 'x', { text: flat(it.body).slice(0, 700), source: `Reddit${name ? ` r/${name}` : ''}`, url: link(it.permalink), date: iso(it.createdAt), thread: flat(it.postTitle).slice(0, 160) });
    } else if (it?.type === 'post') {
      const title = flat(it.title);
      add(it.id || title, { text: `${title}. ${flat(it.selfText)}`.slice(0, 900), source: `Reddit${it.subreddit ? ` r/${it.subreddit}` : ''}`, url: link(it.permalink), date: iso(it.createdAt), thread: title.slice(0, 160) });
    }
  }
  const lists = [...threads.values()];
  const out: Evidence[] = [];
  let chars = 0;
  for (let i = 0; out.length < MAX_EVIDENCE && lists.some(l => i < l.length); i++) {
    for (const l of lists) {
      if (!l[i] || out.length >= MAX_EVIDENCE || chars + l[i].text.length > MAX_CHARS) continue;
      chars += l[i].text.length;
      out.push({ n: out.length + 1, ...l[i] });
    }
  }
  return out;
}

/** Confere a resposta da IA contra as falas: número que não existe sai, e a confiança não passa do que as falas sustentam. */
export function toReport(json: any, evidence: Evidence[]): Report | null {
  const text = (v: any, n = 900) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
  const byN = new Map(evidence.map(e => [e.n, e]));
  const ids = (v: any): number[] => [...new Set((Array.isArray(v) ? v : []).map(Number).filter(n => byN.has(n)))].slice(0, 6);
  const sections: Record<string, Insight[]> = {};
  let total = 0;
  for (const s of SECTIONS) {
    sections[s.key] = (Array.isArray(json?.[s.key]) ? json[s.key] : []).slice(0, 10).map((x: any) => {
      const found = ids(x?.falas);
      const threads = new Set(found.map(n => byN.get(n)!.thread || `colado${n}`)).size;
      const said = text(x?.confianca, 20).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const trust: Trust = !found.length ? 'hipotese' : threads < 2 ? 'baixa' : said === 'alta' && threads >= 3 ? 'alta' : said === 'baixa' ? 'baixa' : 'media';
      return { title: text(x?.titulo, 200), text: text(x?.texto), why: text(x?.por_que), ids: found, trust };
    }).filter((x: Insight) => x.title || x.text);
    total += sections[s.key].length;
  }
  if (total < 5) return null;
  const pt = Object.fromEntries(Object.entries(json?.traducoes && typeof json.traducoes === 'object' ? json.traducoes : {}).filter(([n]) => byN.has(Number(n))).map(([n, v]) => [n, text(v, 900)]).filter(([, v]) => v));
  return { summary: text(json?.resumo, 1200), sections, scene: { text: text(json?.cena?.texto, 2500), query: text(json?.cena?.busca, 200), ids: ids(json?.cena?.falas) }, pt, gaps: text(json?.faltou, 800) };
}

/** O mapa resumido para a IA que escreve. As falas entram só para calibrar a linguagem. */
export function researchForCopy(r: Report, evidence: Evidence[]): string {
  const byN = new Map(evidence.map(e => [e.n, e]));
  const out = [
    '### Psicologia do público (pesquisa em falas reais)',
    'Use para escolher a cena, a dor, as palavras e as dúvidas a responder. As falas abaixo são de pessoas reais que não conhecem o produto: NUNCA as publique, nem mudadas, como depoimento, comentário ou relato, e não diga que alguém disse isso. Itens marcados como hipótese não são fato.',
    r.summary,
  ];
  for (const s of SECTIONS) {
    const list = r.sections[s.key] || [];
    if (!list.length) continue;
    out.push(`\n${s.label}:`);
    for (const x of list) {
      const quote = x.ids.map(n => byN.get(n)?.text).filter(Boolean)[0];
      out.push(`- ${x.title}${x.text ? `: ${x.text.slice(0, 260)}` : ''}${x.trust === 'hipotese' ? ' (hipótese)' : ''}${quote ? ` | linguagem: "${quote.slice(0, 160)}"` : ''}`);
    }
  }
  if (r.scene.text) out.push(`\nCena de reconhecimento: ${r.scene.text}`);
  return out.join('\n').slice(0, 14_000);
}
