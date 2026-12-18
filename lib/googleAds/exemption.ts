/**
 * Pedido de exceção de política numa palavra-chave: o Google recusa a palavra,
 * diz qual política e qual trecho, e aceita o mesmo pedido de volta com essa
 * chave. Usado pela rota (lib/googleAds/manage) e pelas telas.
 */
export interface PolicyExemption {
  /** A palavra-chave recusada e o tipo dela. */
  texto: string; tipo: 'EXACT' | 'PHRASE' | 'BROAD';
  /** A chave do Google: nome interno da política e o trecho que a fere. */
  politica: string; trecho: string;
  /** Como o Google apresenta a política, e se ele diz que aceita exceção nela. */
  nome?: string; descricao?: string; aceita?: boolean;
}
export const exemptionId = (e: PolicyExemption) => [e.texto.trim().toLowerCase(), e.tipo, e.politica, e.trecho].join('|');

/** Lê a lista que veio da tela, sem confiar no formato. */
export function readExemptions(raw: any): PolicyExemption[] {
  return (Array.isArray(raw) ? raw : []).slice(0, 500)
    .filter(e => e && ['EXACT', 'PHRASE', 'BROAD'].includes(e.tipo) && e.texto && e.politica)
    .map(e => ({ texto: String(e.texto), tipo: e.tipo, politica: String(e.politica), trecho: String(e.trecho || '') }));
}
