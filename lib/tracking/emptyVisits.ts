import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Visitas que o Safari entregou sem nada na URL.
 *
 * A proteção do Safari às vezes esconde do am.js os parâmetros da URL e a origem: a visita
 * fica sem campanha, e a venda dela também (caso da 268838, em 30/12/2026). O Google, porém,
 * informa o clique (google_ads_clicks), e o gclid que começa com "EAIaIQ" traz a hora da busca.
 *
 * A visita fica com a campanha quando, nos segundos antes dela, só uma campanha daquela mesma
 * página teve clique do mesmo aparelho sem visita guardada. Com dúvida, nada é ligado.
 */

const WINDOW_MS = 60_000;                // da busca no Google até a página abrir
const MAX_AGE_MS = 72 * 3600_000;        // o mesmo prazo da segunda chance das vendas
/** O Google leva perto de uma hora para informar os cliques: antes disso, outra campanha poderia aparecer. */
const MIN_AGE_MS = 60 * 60_000;
const DAY_MS = 86400_000;

/** Hora (ms) guardada dentro do gclid, ou null quando o formato não a traz. */
export function gclidTime(gclid: string): number | null {
  if (!gclid.startsWith('EAIaIQ')) return null;
  const b = Buffer.from(gclid, 'base64url');
  // 10 02 1a 21 0a tam 0a tam 08 <microssegundos em varint>
  if (b.length < 17 || b[8] !== 0x08) return null;
  let value = 0, scale = 1;
  for (let i = 9; i < 18 && i < b.length; i++) {
    value += (b[i] & 127) * scale;
    scale *= 128;
    if (b[i] < 128) {
      const ms = value / 1000;
      return ms > Date.UTC(2020, 0, 1) && ms < Date.UTC(2100, 0, 1) ? ms : null;
    }
  }
  return null;
}

export interface EmptyVisit { id: string; at: number; device: string | null }
export interface LooseClick { gclid: string; productId: string; device: string | null; at: number }

/** Visita → campanha e, quando só um clique serve, o gclid. Só o que não deixa dúvida. */
export function matchVisits(visits: EmptyVisit[], clicks: LooseClick[], windowMs = WINDOW_MS) {
  const fits = (v: EmptyVisit, c: LooseClick) => !!v.device && v.device === c.device && v.at >= c.at && v.at - c.at <= windowMs;
  const out: { id: string; productId: string; gclid: string | null }[] = [];
  for (const v of visits) {
    const mine = clicks.filter(c => fits(v, c));
    if (!mine.length || new Set(mine.map(c => c.productId)).size > 1) continue;
    // Duas visitas vazias para o mesmo clique: não dá para saber de qual é.
    if (visits.some(o => o.id !== v.id && mine.some(c => fits(o, c)))) continue;
    out.push({ id: v.id, productId: mine[0].productId, gclid: mine.length === 1 ? mine[0].gclid : null });
  }
  return out;
}

/** Lê tudo, de mil em mil. */
async function all(page: (from: number, to: number) => PromiseLike<{ data: any[] | null; error: any }>) {
  const rows: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data || []));
    if ((data || []).length < 1000) return rows;
  }
}

/** Agendador: liga as visitas vazias do Safari. Com `dryRun`, só devolve o que faria. */
export async function linkEmptyVisits(db: SupabaseClient, deadline: number, dryRun = false) {
  const now = Date.now(), report = { pending: 0, linked: 0, matches: [] as any[] };
  const empty = await all((a, b) => db.from('tracking_clicks').select('id, user_id, landing_url, device, created_at')
    .is('product_id', null).is('campaign_id', null).is('gclid', null).eq('browser', 'Safari').eq('is_bot', false).like('click_id', 'am\\_%')
    .gte('created_at', new Date(now - MAX_AGE_MS).toISOString()).order('created_at').order('id').range(a, b));
  report.pending = empty.length;

  const groups = new Map<string, any[]>();                         // por login e página
  for (const v of empty) if (v.landing_url) { const k = `${v.user_id}|${v.landing_url}`; groups.set(k, [...(groups.get(k) || []), v]); }

  const one = async (rows: any[]) => {
    const { user_id: userId, landing_url: url } = rows[0];
    const times = rows.map(r => Date.parse(r.created_at)), iso = (ms: number) => new Date(ms).toISOString();
    const from = Math.min(...times) - DAY_MS, to = Math.max(...times) + DAY_MS;

    // Campanhas que levam gente a esta página, pelas visitas que chegaram completas.
    const seen = await all((a, b) => db.from('tracking_clicks').select('product_id').eq('user_id', userId).eq('landing_url', url)
      .not('product_id', 'is', null).gte('created_at', iso(from)).lte('created_at', iso(to)).order('created_at').order('id').range(a, b));
    const productIds = [...new Set(seen.map(r => r.product_id as string))];
    if (!productIds.length) return;

    const found = await all((a, b) => db.from('google_ads_clicks').select('gclid, product_id, device').in('product_id', productIds).like('gclid', 'EAIaIQ%')
      .gte('date', iso(from).slice(0, 10)).lte('date', iso(to).slice(0, 10)).order('gclid').order('product_id').range(a, b));
    const near = found.map(c => ({ gclid: c.gclid, productId: c.product_id, device: c.device, at: gclidTime(c.gclid) || 0 }))
      .filter(c => times.some(t => t >= c.at && t - c.at <= WINDOW_MS));
    if (!near.length) return;

    // Clique que já tem visita não é de mais ninguém.
    const used = new Set<string>();
    for (let i = 0; i < near.length; i += 100) {
      const { data, error } = await db.from('tracking_clicks').select('gclid').eq('user_id', userId).in('gclid', near.slice(i, i + 100).map(c => c.gclid));
      if (error) throw new Error(error.message);
      for (const r of data || []) used.add(r.gclid);
    }

    const visits = rows.map(r => ({ id: r.id, at: Date.parse(r.created_at), device: r.device }));
    const matches = matchVisits(visits, near.filter(c => !used.has(c.gclid)))
      .filter(m => now - visits.find(v => v.id === m.id)!.at >= MIN_AGE_MS);
    if (!matches.length) return;
    const { data: products } = await db.from('products').select('id, google_ads_campaign_id').eq('user_id', userId).in('id', matches.map(m => m.productId));
    for (const m of matches) {
      const owner = (products || []).find(p => p.id === m.productId);
      if (!owner) continue;                                        // só campanha do mesmo login
      report.matches.push(m);
      if (dryRun) continue;
      const { error } = await db.from('tracking_clicks')
        .update({ product_id: owner.id, campaign_id: owner.google_ads_campaign_id, traffic: 'pago', ...(m.gclid ? { gclid: m.gclid } : {}) })
        .eq('id', m.id).is('product_id', null);
      if (error) throw new Error(error.message);
      report.linked++;
    }
  };
  // Quatro páginas por vez, das visitas mais recentes para as mais antigas.
  const queue = [...groups.values()].sort((a, b) => Date.parse(b[b.length - 1].created_at) - Date.parse(a[a.length - 1].created_at));
  await Promise.all([0, 1, 2, 3].map(async () => { while (queue.length && Date.now() < deadline) await one(queue.shift()!); }));
  return report;
}
