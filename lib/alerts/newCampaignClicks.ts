/**
 * Regra da campanha nova: hora de analisar.
 *
 * Só vale para campanha criada a partir de RULE_START (dia do pedido). As que
 * já existiam antes, ativas, pausadas ou ativadas de novo, ficam de fora.
 *
 * - chegou: somou 30 cliques do dia da criação até 3 dias depois.
 * - devagar: completou 4 dias sem ter chegado aos 30 cliques nesse prazo.
 *
 * O dia da criação é a data de início no Google. Sem ela (conta ligada pelo
 * script), vale o dia em que a campanha entrou no painel, ou o primeiro dia
 * com números, se for antes: campanha antiga recém-importada não é nova.
 */

export const NEW_CAMPAIGN = {
  /** Primeiro dia de criação que conta. */
  ruleStart: '2026-12-28',
  /** Dias depois da criação em que os cliques contam para o prazo. */
  maxAgeDays: 3,
  clicks: 30,
  /** Sem ser marcado como visto, o aviso sai da tela quando a campanha completa estes dias. */
  dropAfterDays: 30,
};

export interface ClickDay { date: string; clicks: number }

export interface NewCampaignAlert {
  kind: 'chegou' | 'devagar';
  /** Dia da criação (AAAA-MM-DD). */
  createdDay: string;
  /** Dias completos desde a criação. */
  ageDays: number;
  /** Dia em que a soma chegou aos 30 cliques (só em "chegou"). */
  reachedDay: string | null;
}

/** Soma dias a uma data AAAA-MM-DD. */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);

export function creationDay(googleStart: string | null, addedDay: string, days: ClickDay[]): string {
  if (googleStart) return googleStart.slice(0, 10);
  return days.reduce((min, d) => (d.date < min ? d.date : min), addedDay);
}

export function newCampaignAlert(createdDay: string, days: ClickDay[], today: string): NewCampaignAlert | null {
  if (createdDay < NEW_CAMPAIGN.ruleStart) return null;
  const ageDays = daysBetween(createdDay, today);
  if (ageDays > NEW_CAMPAIGN.dropAfterDays) return null;
  const last = addDays(createdDay, NEW_CAMPAIGN.maxAgeDays);
  let sum = 0;
  for (const d of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    if (d.date > last) break;
    sum += d.clicks;
    if (sum >= NEW_CAMPAIGN.clicks) return { kind: 'chegou', createdDay, ageDays, reachedDay: d.date };
  }
  return ageDays > NEW_CAMPAIGN.maxAgeDays ? { kind: 'devagar', createdDay, ageDays, reachedDay: null } : null;
}
