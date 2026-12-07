/**
 * Dono do Autometrics: uma conta só, fixa no código. É a única que abre o
 * painel de consumo da IA, troca o modelo de cada função e usa a aba Páginas.
 * Não vem de variável de ambiente de propósito: ninguém mais entra na lista
 * sem mudar o código. Serve no servidor e no navegador (o e-mail não é segredo;
 * quem decide o acesso de verdade é a API, que confere o usuário do token).
 */
export const OWNER_EMAIL = 'dcalmeida431@gmail.com';

export function isOwner(email?: string | null): boolean {
  return !!email && email.trim().toLowerCase() === OWNER_EMAIL;
}
