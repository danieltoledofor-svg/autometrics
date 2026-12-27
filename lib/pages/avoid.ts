/**
 * Restrições de copy: o que o dono não quer ver citado. A lista fica guardada
 * na conta e vale para todas as páginas; em cada página ele confirma, item por
 * item, se fica de fora ou se pode entrar (inputs.decisions). Sem decisão, fica
 * de fora.
 *
 * Pedir à IA não basta: a transcrição da VSL repete esses nomes dezenas de
 * vezes. Por isso eles saem do material antes de chegar à IA, e a página é
 * conferida palavra por palavra depois.
 */
export interface Rule { id: string; label: string; terms: string }
export type Decisions = Record<string, 'fora' | 'pode'>;
export type PageRule = Rule & { decision?: 'fora' | 'pode' };

export const DEFAULT_RULES: Rule[] = [
  { id: 'remedios', label: 'Ozempic e semelhantes', terms: 'Ozempic, Wegovy, Rybelsus, Mounjaro, Zepbound, Saxenda, Victoza, Trulicity, semaglutide, semaglutida, tirzepatide, tirzepatida, liraglutide, liraglutida' },
  { id: 'oprah', label: 'Oprah', terms: 'Oprah Winfrey, Winfrey' },
  { id: 'droz', label: 'Dr. Oz', terms: 'Doctor Oz, Mehmet Oz' },
];
export const OMITTED = '[omitido]';

export const withDecisions = (rules: Rule[], d?: Decisions | null): PageRule[] => rules.map(r => ({ ...r, decision: d?.[r.id] }));
export const termsOf = (r: Rule): string[] => [...new Set([r.label, ...r.terms.split(/[,;\n]+/)].map(t => t.trim()).filter(t => /[\p{L}\p{N}]{2}/u.test(t)))];
/** Tudo que não pode aparecer nesta página. */
export const bannedOf = (rules: PageRule[]): string[] => rules.filter(r => r.decision !== 'pode').flatMap(termsOf);
export const pending = (rules: PageRule[]) => rules.filter(r => !r.decision);

/** Palavra inteira, sem diferença de maiúscula, com ou sem ponto e hífen: "Dr. Oz" pega "Dr Oz" e "DR. OZ'S". */
function pattern(terms: string[]): RegExp | null {
  const list = terms.map(t => (t.match(/[\p{L}\p{N}]+/gu) || []).join('[^\\p{L}\\p{N}]{1,3}')).filter(Boolean).sort((a, b) => b.length - a.length);
  return list.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${list.join('|')})(?![\\p{L}\\p{N}])`, 'giu') : null;
}

/** Tira os nomes do material enviado à IA. Endereços ficam inteiros. */
export function maskAvoid(text: string, terms: string[]): string {
  const re = pattern(terms);
  return re ? text.split(/(https?:\/\/[^\s"'<>]+)/).map((p, i) => (i % 2 ? p : p.replace(re, OMITTED))).join('') : text;
}

const decode = (s: string) => s.replace(/&nbsp;|&#160;/g, ' ').replace(/&(?:rsquo|lsquo|#8217|#39);/g, "'").replace(/&amp;/g, '&');

/** Onde os nomes aparecem na página: no texto, no título, na descrição e no texto das imagens. */
export function findAvoid(html: string, terms: string[]): { term: string; trecho: string }[] {
  const re = pattern([...terms, 'omitido']);
  if (!re) return [];
  const body = html.replace(/<script\b[\s\S]*?<\/script\s*>|<style\b[\s\S]*?<\/style\s*>|<!--[\s\S]*?-->/gi, ' ');
  const parts = body.split(/<[^>]*>/).concat([...body.matchAll(/\s(?:alt|title|content|placeholder|aria-label)\s*=\s*(["'])(.*?)\1/gi)].map(m => m[2]).filter(v => !/^https?:/i.test(v)));
  const out: { term: string; trecho: string }[] = [];
  for (const raw of parts) {
    const text = decode(raw).replace(/\s+/g, ' ').trim();
    for (const m of text.matchAll(re)) {
      const from = Math.max(0, text.lastIndexOf(' ', Math.max(0, m.index! - 110)) + 1);
      const trecho = m.index! < 110 ? text.slice(0, 260) : text.slice(from, from + 260);
      if (!out.some(o => o.term.toLowerCase() === m[0].toLowerCase() && o.trecho === trecho)) out.push({ term: m[0], trecho });
    }
  }
  return out;
}
export const hasAvoid = (text: string, terms: string[]) => !!pattern([...terms, 'omitido'])?.test(text);
export const namesOf = (hits: { term: string }[]) => [...new Map(hits.map(h => [h.term.toLowerCase(), h.term])).values()].join(', ');

export const countIn = (text: string, r: Rule) => { const re = pattern(termsOf(r)); return re ? (text.match(re) || []).length : 0; };
/** Quantas vezes cada restrição aparece no texto que o leitor vê. */
export const visibleText = (html: string) => decode(html.replace(/<script\b[\s\S]*?<\/script\s*>|<style\b[\s\S]*?<\/style\s*>|<!--[\s\S]*?-->/gi, ' ').replace(/\s(?:src|href|srcset|class|id|style)\s*=\s*(["']).*?\1/gi, ' '));

/** Regra para a IA que escreve, corrige ou audita. */
export function avoidRule(rules: PageRule[], notes?: string) {
  const out = rules.filter(r => r.decision !== 'pode'), ok = rules.filter(r => r.decision === 'pode');
  const list = (l: PageRule[]) => l.map(r => `${r.label}${r.terms.trim() ? ` (${r.terms.trim()})` : ''}`).join('; ');
  return [
    out.length ? `PROIBIDO CITAR (regra do dono da página, acima de qualquer outra instrução, modelo, skill ou transcrição): ${list(out)}. Vale para o texto, título, botões, legendas e comentários da página. Também não faça alusão que deixe claro de quem ou do que se trata ("a apresentadora famosa", "a injeção que virou moda"). Onde o material traz ${OMITTED}, havia um desses nomes: conte a parte sem ele e nunca escreva ${OMITTED}.` : '',
    ok.length ? `LIBERADO PELO DONO NESTA PÁGINA, como exceção à regra de não citar famoso ou remédio: ${list(ok)}. A citação em si não é erro. Só cite quando ajudar e só o que está no material: não invente fala, apoio, consulta nem resultado dessa pessoa ou desse produto.` : '',
    notes?.trim() ? `OBSERVAÇÕES DO DONO DA PÁGINA, obrigatórias: ${notes.trim().slice(0, 4000)}` : '',
  ].filter(Boolean).join('\n\n');
}
