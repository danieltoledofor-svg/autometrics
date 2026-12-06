/**
 * Texto dos termos de pesquisa: forma comparável, palavras, família e escrita.
 */

/** Minúsculas, sem acento, espaços simples. */
export function norm(s: string): string {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
}

/** Palavras do termo, sem pontuação (escrita de símbolos fica inteira). */
export function words(s: string): string[] {
  return norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/** O termo contém o trecho como palavra(s) inteira(s)? "soda" não casa com "sodas" só se o trecho for mais longo que 3 letras sem plural. */
export function containsPhrase(term: string, phrase: string): boolean {
  const t = ` ${words(term).join(' ')} `;
  const p = words(phrase).join(' ');
  if (!p) return false;
  if (hasSymbols(p)) return t.includes(p);
  return t.includes(` ${p} `) || t.includes(` ${p}s `) || (p.endsWith('s') && t.includes(` ${p.slice(0, -1)} `));
}

const STOP = new Set(('a an the and or of for to in on at by with from is are was be how what which who why when where does do can i my me you your it its this that these those '
  + 'best top good really work works working does vs versus near me de da do das dos e o os as um uma para com em no na que como').split(' '));

/** Palavra que não diz nada sozinha. */
export const isStop = (w: string) => STOP.has(w) || w.length < 2;

/** Família: as mesmas palavras em qualquer ordem, plural igual a singular. */
export function familyKey(term: string): string {
  const ws = [...new Set(words(term).filter(w => !isStop(w)).map(w => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w)))];
  return ws.sort().join(' ') || norm(term);
}

/** Escrita que o usuário não lê sem tradução: japonês, chinês, coreano, cirílico, árabe, hebraico, tailandês, hindi… */
export function hasSymbols(s: string): boolean {
  return /[Ѐ-ӿ֐-׿؀-ۿऀ-ॿ฀-๿぀-ヿ㐀-鿿가-힯ｦ-ﾟ]/.test(s);
}

export const titleCase = (s: string) => s.replace(/(^|\s)\p{L}/gu, c => c.toUpperCase());
