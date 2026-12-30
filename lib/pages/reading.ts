/**
 * Leitura da VSL: a transcrição vira os dados do cluster e do formulário.
 *
 * Os critérios vêm da skill analisador-vsl e do prompt de dissecação de VSL do
 * dono (mecanismos, crença, prova, objeções, persona, tom; nada da oferta) e do
 * guia-copy-leitura. A leitura fica na linha da
 * transcrição (page_transcripts.analysis): é daquela VSL e volta com ela.
 *
 * As palavras-chave são da campanha, não da VSL: só o dono preenche.
 */
export interface VslField { key: string; label: string; ask: string; group: 'form' | 'cluster' | 'mechanism' | 'strategy' | 'story'; long?: boolean }

export const VSL_FIELDS = [
  { key: 'niche', group: 'form', label: 'Nicho / condição', ask: 'a condição ou o problema de que a VSL trata, em português, em poucas palavras. Ex.: neuropatia nos pés' },
  { key: 'product', group: 'form', label: 'Produto', ask: 'o nome exato do produto vendido, sem preço nem oferta' },
  { key: 'pain', group: 'cluster', label: 'Dor (sintoma, medo)', ask: 'o sintoma ou medo principal, NO IDIOMA DA VSL, curto, do jeito que a pessoa escreveria numa busca. Ex.: burning feet at night' },
  { key: 'solution', group: 'cluster', label: 'Linha de solução (clínica, natural, caseira…)', ask: 'o tipo de solução que a VSL defende, NO IDIOMA DA VSL, curto, do jeito que a pessoa escreveria numa busca, sem o nome do produto. Ex.: home remedy for nerve pain' },
  { key: 'problemMechanism', group: 'mechanism', long: true, label: 'Mecanismo do problema', ask: 'o nome exato que a VSL dá à causa raiz (no idioma dela) e, em uma frase em português, o que essa causa faz no corpo ou na vida da pessoa' },
  { key: 'solutionMechanism', group: 'mechanism', long: true, label: 'Mecanismo da solução', ask: 'o nome exato que a VSL dá à solução (no idioma dela) e, em uma frase em português, como ela resolve a causa' },
  { key: 'bigIdea', group: 'strategy', long: true, label: 'Ideia central', ask: 'a tese da VSL em uma frase, no formato: não é [o que se pensa], é [a causa], e a saída é [a solução]' },
  { key: 'belief', group: 'strategy', long: true, label: 'Crença quebrada → nova verdade', ask: 'a crença comum que a VSL ataca e a que põe no lugar, separadas por →' },
  { key: 'curiousElement', group: 'strategy', long: true, label: 'Elemento curioso', ask: 'o apelido que o público guarda (truque, ritual, receita, objeto), no idioma da VSL, e como ele se liga ao mecanismo. Não é o nome do produto' },
  { key: 'whyFailed', group: 'strategy', long: true, label: 'Por que o resto não funcionou', ask: 'como a VSL explica que as tentativas anteriores da pessoa falharam sem ser culpa dela' },
  { key: 'proof', group: 'strategy', long: true, label: 'Prova principal', ask: 'a prova mais forte que a VSL mostra de fato (demonstração, estudo citado, relato, número), com os termos dela' },
  { key: 'objections', group: 'strategy', long: true, label: 'Objeções quebradas', ask: 'as principais dúvidas que a VSL responde e como responde cada uma' },
  { key: 'awareness', group: 'strategy', long: true, label: 'O que o leitor já sabe', ask: 'um destes, com o motivo em poucas palavras: só sente o problema; procura solução; conhece o produto; não percebeu o problema. Se vierem palavras-chave, decida por elas' },
  { key: 'subPersonas', group: 'strategy', long: true, label: 'Outros perfis que a VSL alcança', ask: 'de 2 a 3 perfis além do principal, cada um com a dor e o que o faria assistir' },
  { key: 'doubts', group: 'strategy', long: true, label: 'Onde a VSL gera desconfiança', ask: 'os trechos ou afirmações que podem soar exagerados ou confusos, para a página não repetir. Só diagnóstico, sem sugerir texto' },
  { key: 'persona', group: 'story', long: true, label: 'Persona', ask: 'com quem a VSL fala: perfil, idade e momento de vida' },
  { key: 'emotionalPain', group: 'story', long: true, label: 'Dor emocional e frustração', ask: 'o que a pessoa sente e o que já tentou sem resultado' },
  { key: 'desire', group: 'story', long: true, label: 'Desejo principal', ask: 'o que a pessoa quer voltar a fazer, ter ou sentir' },
  { key: 'character', group: 'story', long: true, label: 'Personagem', ask: 'quem conta a história ou passa por ela: nome e papel' },
  { key: 'promise', group: 'story', long: true, label: 'Promessa', ask: 'o que a VSL promete, com os termos dela' },
  { key: 'enemy', group: 'story', long: true, label: 'Inimigo comum', ask: 'quem ou o que a VSL aponta como culpado' },
  { key: 'origin', group: 'story', long: true, label: 'Origem da descoberta', ask: 'onde e como a solução foi descoberta' },
  { key: 'authorities', group: 'story', long: true, label: 'Autoridades citadas', ask: 'médicos, especialistas, universidades e órgãos citados, com a função de cada um' },
  { key: 'triggers', group: 'story', long: true, label: 'Gatilhos mentais', ask: 'os principais gatilhos e como cada um aparece' },
  { key: 'tone', group: 'story', long: true, label: 'Tom da VSL', ask: 'o tom dominante e os secundários: emocional, investigativo, científico, fofoca, confessional ou jornalístico' },
  { key: 'angle', group: 'cluster', label: 'Ângulo / gancho', ask: 'uma frase com o ângulo central: o que a VSL defende ou ataca' },
] as const satisfies readonly VslField[];

export type VslKey = (typeof VSL_FIELDS)[number]['key'];
export type VslValues = Record<VslKey, string>;
export const VSL_KEYS = VSL_FIELDS.map(f => f.key) as VslKey[];
export const VSL_BLANK = Object.fromEntries(VSL_KEYS.map(k => [k, ''])) as VslValues;
export const labelOf = (k: string) => VSL_FIELDS.find(f => f.key === k)?.label || k;
/** Os campos novos: os outros já têm linha própria nos pedidos à IA. */
export const VSL_EXTRA = VSL_FIELDS.filter(f => f.group === 'mechanism' || f.group === 'strategy' || f.group === 'story');

/** Sobe quando a leitura ganha dados novos: a tela avisa que vale ler de novo. */
export const READING_VERSION = 2;
export interface Reading { v?: number; fields: VslValues; guessed: VslKey[]; /** Corrigidos pelo dono: a releitura não troca. */ corrected?: VslKey[]; keywords: string; model: string; cost: number; at: string; edited?: boolean }

export const MIN_TRANSCRIPT = 500;
export const MAX_READ = 300_000;

export const cleanValues = (raw: any): VslValues => Object.fromEntries(VSL_KEYS.map(k => [k, (typeof raw?.[k] === 'string' ? raw[k] : '').replace(/\s+/g, ' ').trim().slice(0, 1500)])) as VslValues;
export const missingIn = (v: VslValues) => VSL_KEYS.filter(k => !v[k].trim());

/** Resposta da IA → valores limpos e quais são inferência. Nulo quando não veio nada aproveitável. */
export function parseReading(json: any): { fields: VslValues; guessed: VslKey[] } | null {
  if (!json || typeof json !== 'object') return null;
  const src = json.dados && typeof json.dados === 'object' ? json.dados : json;
  const value = (k: string) => { const v = src[k]; return typeof v === 'string' ? v : v?.origem === 'nao_tem' ? '' : Array.isArray(v?.valor) ? v.valor.join('; ') : v?.valor; };
  const fields = cleanValues(Object.fromEntries(VSL_KEYS.map(k => [k, value(k)])));
  if (missingIn(fields).length === VSL_KEYS.length) return null;
  return { fields, guessed: VSL_KEYS.filter(k => fields[k] && src[k]?.origem === 'inferencia') };
}

/**
 * Põe a leitura no formulário. O que o dono escreveu à mão fica; o que veio de
 * uma leitura anterior (last) sai, para o dado de uma VSL não sobrar na outra.
 */
export function applyReading(cur: VslValues, next: VslValues, last: VslValues | null, force: VslKey[] = []): { values: VslValues; kept: VslKey[] } {
  const values = { ...VSL_BLANK };
  const kept: VslKey[] = [];
  for (const k of VSL_KEYS) {
    const mine = !!cur[k].trim() && cur[k] !== (last?.[k] || '') && !force.includes(k);
    values[k] = mine ? cur[k] : next[k];
    if (mine && next[k] && next[k] !== cur[k]) kept.push(k);
  }
  return { values, kept };
}

/** Leitura guardada antes de um dado existir: completa com vazio, para não parecer mudança do dono. */
export const loadReading = (r: Reading): Reading => ({ ...r, fields: cleanValues(r.fields) });

/** Releitura: o que o dono corrigiu e guardou nesta VSL continua valendo. */
export function keepCorrections(next: { fields: VslValues; guessed: VslKey[] }, old?: Reading | null) {
  const corrected = (old?.corrected || []).filter(k => VSL_KEYS.includes(k) && old!.fields[k]?.trim());
  const fields = { ...next.fields };
  for (const k of corrected) fields[k] = old!.fields[k];
  return { fields, guessed: next.guessed.filter(k => !corrected.includes(k)), corrected };
}

/** Correções guardadas: marca o que mudou; campo apagado volta a ser da IA. */
export function saveCorrections(old: Reading, raw: any): Reading {
  const before = cleanValues(old.fields), fields = cleanValues(raw);
  const corrected = VSL_KEYS.filter(k => fields[k] && (fields[k] !== before[k] || old.corrected?.includes(k)));
  return { ...old, fields, corrected, guessed: (old.guessed || []).filter(k => fields[k] && fields[k] === before[k]), edited: true };
}

/** A leitura da VSL para quem escreve anúncio. `causa` avisa que o topo não fala de causa nos títulos. */
export function readingForAds(r: Reading, topo: boolean): string {
  const f = cleanValues(r.fields);
  const skip = new Set<string>(topo ? ['product'] : []);
  return [
    'LEITURA DA VSL (feita na aba Páginas e conferida pelo afiliado; é daqui que saem o mecanismo, a promessa e o nome das coisas):',
    ...VSL_FIELDS.filter(x => f[x.key as VslKey] && !skip.has(x.key)).map(x => `- ${x.label}: ${f[x.key as VslKey].slice(0, 500)}`),
    topo ? 'O mecanismo do problema e a crença servem para você entender o vídeo: não escreva sobre causa nem "por quê" nos títulos. O que está em "Onde a VSL gera desconfiança" não entra no anúncio.'
      : 'Use para escolher quais dúvidas responder e com que palavras. Preço, desconto, frete, garantia e prazo saem SÓ dos dados do pedido, nunca daqui.',
  ].join('\n');
}
