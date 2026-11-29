import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Cliques informados pelo Google (google_ads_clicks).
 *
 * A mesma conta do Google pode estar em dois logins do Autometrics. Cada login
 * tem a própria campanha, então o mesmo gclid aparece uma vez por campanha
 * (migration_cliques_dois_logins.sql) e toda busca precisa dizer de quem é.
 */

export interface GoogleClickRow {
  gclid: string;
  product_id: string;
  date: string;
  keyword_text: string | null;
  match_type: string | null;
  ad_group_id: string | null;
  device: string | null;
}

/** Grava os cliques. Devolve a mensagem de erro, ou null. */
export async function saveGoogleClicks(db: SupabaseClient, rows: GoogleClickRow[]): Promise<string | null> {
  const { error } = await db.from('google_ads_clicks').upsert(rows, { onConflict: 'gclid,product_id' });
  if (!error) return null;
  if (error.code !== '42P10') return error.message;
  // Antes da migração o gclid é único no banco inteiro: guarda só os novos,
  // para nunca passar o clique de um login para o outro.
  const { error: old } = await db.from('google_ads_clicks').upsert(rows, { onConflict: 'gclid', ignoreDuplicates: true });
  return old?.message || null;
}

/** Campanha deste login dona de um dos cliques. `known`: algum login tem o clique. */
export async function findClickOwner(db: SupabaseClient, userId: string, gclids: string[]) {
  if (!gclids.length) return { known: false, product: null };
  const { data: clicks } = await db.from('google_ads_clicks').select('product_id').in('gclid', gclids);
  const ids = [...new Set((clicks || []).map(c => c.product_id as string))];
  if (!ids.length) return { known: false, product: null };
  const { data } = await db.from('products').select('id, currency, google_ads_campaign_id').in('id', ids).eq('user_id', userId).limit(1);
  return { known: true, product: data?.[0] || null };
}
