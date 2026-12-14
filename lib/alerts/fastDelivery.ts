/**
 * Regra da entrega rápida.
 *
 * Algumas contas do Google entregam muito mais rápido que as outras: a campanha
 * sobe e em minutos ou poucas horas já tem impressões e cliques. Essas contas
 * costumam ser boas para qualquer produto, então valem as campanhas de valor
 * mais alto. O sinal é ainda mais forte quando a campanha é um teste de valor
 * baixo (orçamento pequeno, como as de 1%).
 *
 * A conta só é marcada com o que aconteceu nas primeiras horas depois de a
 * campanha subir (criada, duplicada ou ativada), lido hora a hora do Google.
 * A marca sai assim que os números passam do limite: não espera as 6 horas.
 */

/** Uma hora do relatório do Google, já em horário UTC. */
export interface HourPoint {
  /** Início da hora (ms, UTC). */
  start: number;
  impressions: number;
  clicks: number;
  cost: number;
}

export type DeliverySpeed = 'muito_rapida' | 'rapida' | 'normal' | 'devagar' | 'aguardando';

export interface DeliveryResult {
  speed: DeliverySpeed;
  /** Minutos da subida até a hora da primeira impressão (0 = na mesma hora). */
  firstImpressionMin: number | null;
  firstClickMin: number | null;
  /** Totais da janela de 6 horas depois da subida (ou do que já passou dela). */
  impressions: number;
  clicks: number;
  cost: number;
  /** Horas da janela que já passaram (até 6). */
  hoursObserved: number;
}

/** Tamanho da janela olhada depois da subida. */
export const WINDOW_HOURS = 6;
const HOUR = 60 * 60 * 1000;

/**
 * Limites. Muito rápida: primeiro clique na primeira hora e 10 cliques nas 6
 * horas. Rápida: primeiro clique em até 2 horas e 5 cliques, ou 10 cliques
 * nas 6 horas em qualquer ritmo. Devagar: passaram as 6 horas sem clique e
 * com menos de 10 impressões.
 */
export const LIMITS = { fastClickMin: 120, fastClicks: 5, veryFastClickMin: 59, manyClicks: 10, slowImpressions: 10 };

export function deliverySpeed(launchedAt: number, hours: HourPoint[], now = Date.now()): DeliveryResult {
  // A hora em que a campanha subiu conta inteira: o Google só diz a hora, não o minuto.
  const launchHour = Math.floor(launchedAt / HOUR) * HOUR;
  const end = launchedAt + WINDOW_HOURS * HOUR;
  const inside = hours
    .filter(h => h.start >= launchHour && h.start < end)
    .sort((a, b) => a.start - b.start);

  const minutesTo = (h?: HourPoint) => h ? Math.max(0, Math.round((h.start - launchedAt) / 60000)) : null;
  const firstImpressionMin = minutesTo(inside.find(h => h.impressions > 0));
  const firstClickMin = minutesTo(inside.find(h => h.clicks > 0));
  const impressions = inside.reduce((s, h) => s + h.impressions, 0);
  const clicks = inside.reduce((s, h) => s + h.clicks, 0);
  const cost = inside.reduce((s, h) => s + h.cost, 0);
  const hoursObserved = Math.max(0, Math.min(WINDOW_HOURS, (now - launchedAt) / HOUR));

  let speed: DeliverySpeed;
  if (firstClickMin !== null && firstClickMin <= LIMITS.veryFastClickMin && clicks >= LIMITS.manyClicks) speed = 'muito_rapida';
  else if ((firstClickMin !== null && firstClickMin <= LIMITS.fastClickMin && clicks >= LIMITS.fastClicks) || clicks >= LIMITS.manyClicks) speed = 'rapida';
  // O relatório por hora do Google chega com algumas horas de atraso: só
  // chama de devagar quando a janela inteira já passou e mais 3 horas.
  else if (now < end + 3 * HOUR) speed = 'aguardando';
  else if (clicks === 0 && impressions < LIMITS.slowImpressions) speed = 'devagar';
  else speed = 'normal';

  return { speed, firstImpressionMin, firstClickMin, impressions, clicks, cost, hoursObserved };
}

export const isFast = (s: DeliverySpeed) => s === 'muito_rapida' || s === 'rapida';

/** "na 1ª hora", "na 3ª hora": o Google só diz a hora, então não dá para dizer o minuto. */
export function minutesText(min: number | null): string {
  if (min === null) return 'ainda não';
  return `na ${Math.floor(min / 60) + 1}ª hora`;
}

/**
 * Início da hora `hour` do dia `date` no fuso `timeZone`, em ms UTC. O Google
 * entrega segments.date e segments.hour no fuso da conta.
 */
export function zonedHourToUtc(date: string, hour: number, timeZone: string | null): number {
  const guess = Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10), hour);
  if (!timeZone) return guess;
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(new Date(guess));
    const get = (t: string) => Number(parts.find(p => p.type === t)?.value);
    const asZone = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
    return guess - (asZone - guess);
  } catch {
    return guess;
  }
}

/** Dia (AAAA-MM-DD) de um instante no fuso da conta. */
export function dayIn(ms: number, timeZone: string | null): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timeZone || 'UTC' }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString().slice(0, 10);
  }
}
