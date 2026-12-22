/**
 * Palavras-chave negativas: o que uma negativa bloqueia entre as palavras-chave ativas.
 *
 * Diferente da palavra-chave comum, a negativa não pega variações próximas (plural, sinônimo):
 * exata barra só a busca igual; frase barra a busca que contém as palavras juntas e nessa ordem; ampla
 * barra a busca que contém todas as palavras, em qualquer ordem. Sem acesso ao servidor: a tela usa direto.
 */
export type NegativeMatch = 'EXACT' | 'PHRASE' | 'BROAD';
/** `grupo_id` vazio = vale na campanha toda. */
export interface Negative { id: string; texto: string; tipo: NegativeMatch; grupo_id: string; grupo: string }
export interface ActiveKeyword { texto: string; tipo: NegativeMatch; grupo_id: string; grupo: string }

const words = (t: string) => t.toLowerCase().trim().split(/\s+/).filter(Boolean);

export function blocks(negative: { text: string; match: NegativeMatch }, search: string): boolean {
  const n = words(negative.text), s = words(search);
  if (!n.length) return false;
  if (negative.match === 'EXACT') return n.join(' ') === s.join(' ');
  if (negative.match === 'PHRASE') return ` ${s.join(' ')} `.includes(` ${n.join(' ')} `);
  return n.every(w => s.includes(w));
}

/** As palavras-chave ativas que a negativa atinge, no grupo escolhido ou na campanha toda. */
export const hits = (negative: { text: string; match: NegativeMatch }, keywords: ActiveKeyword[], groupId = '') =>
  keywords.filter(k => (!groupId || k.grupo_id === groupId) && blocks(negative, k.texto));
