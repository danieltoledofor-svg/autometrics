/**
 * Regra da campanha nova com 30 cliques.
 *
 * Campanha com até 3 dias de criada que chega a 30 cliques já tem dados para a
 * primeira análise: ela aparece em vermelho na Dashboard. Só contam os cliques
 * do dia da criação até 3 dias depois. Quem chega aos 30 mais tarde não avisa.
 *
 * O dia da criação é a data de início no Google. Sem ela (conta ligada pelo
 * script), vale o dia em que a campanha entrou no painel, ou o primeiro dia
 * com números, se for antes: campanha antiga recém-importada não é nova.
 */

export const NEW_CAMPAIGN = {
  /** Dias depois da criação em que os cliques ainda contam. */
  maxAgeDays: 3,
  clicks: 30,
  /** Sem ser marcado como visto, o aviso sai da tela estes dias depois de a campanha chegar aos 30 cliques. */
  showDays: 3,
};

export interface ClickDay { date: string; clicks: number }

export interface NewCampaignAlert {
  /** Dia da criação (AAAA-MM-DD). */
  createdDay: string;
  /** Dia em que a soma chegou aos 30 cliques. */
  reachedDay: string;
  /** Dias entre a criação e a chegada aos 30 cliques (0 = no mesmo dia). */
  daysToReach: number;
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
  const last = addDays(createdDay, NEW_CAMPAIGN.maxAgeDays);
  let sum = 0;
  for (const d of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    if (d.date > last) break;
    sum += d.clicks;
    if (sum < NEW_CAMPAIGN.clicks) continue;
    if (daysBetween(d.date, today) > NEW_CAMPAIGN.showDays) return null;
    return { createdDay, reachedDay: d.date, daysToReach: Math.max(0, daysBetween(createdDay, d.date)) };
  }
  return null;
}
