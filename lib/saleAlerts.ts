"use client";

import { useSyncExternalStore } from 'react';
import { supabase } from './supabaseClient';

/**
 * Vendas que chegaram e o usuário ainda não marcou como vistas.
 *
 * Vale em qualquer tela: app/components/SaleAlerts.tsx (no layout) liga a
 * escuta e mostra o cartão da venda; a Dashboard mostra a lista no alto. A
 * venda fica pendente até ser fechada, mesmo que tenha chegado com o
 * Autometrics fechado — o que já foi visto fica guardado no navegador e vale
 * para todas as abas: fechar em uma fecha nas outras na hora, e o som de cada
 * venda toca uma vez só, em uma aba.
 *
 * A venda chega pelo aviso do banco na hora (postback_events) e, por garantia,
 * por uma olhada a cada 30 segundos: aviso perdido numa queda de conexão
 * aparece na olhada seguinte.
 */

export interface PendingSale {
  id: string;
  at: string;
  amount: number;
  currency: string;
  platform: string;
  productId: string;
  productName: string;
  campaignName: string;
  /** Chegou com esta tela aberta: ganha cartão e som. */
  fresh: boolean;
  /** O lembrete "vendas novas para ver" desta venda já foi fechado (ela segue na lista da Dashboard). */
  reminded: boolean;
}

/** Disparado na janela quando chega venda nova (detail: ids), para as telas atualizarem os números na hora. */
export const SALE_EVENT = 'autometrics:sale';

const LOOK_BACK_MS = 72 * 3600 * 1000;   // venda mais antiga que isso não volta a ser avisada
const NONE: PendingSale[] = [];

let pending: PendingSale[] = NONE;
let userId = '';
interface Ack { since: string; closed: string[]; reminded: string[] }
let ack: Ack = { since: '', closed: [], reminded: [] };
let firstLook = true, busy = false, again = false;
const names = new Map<string, { name: string; campaign: string }>();
const listeners = new Set<() => void>();

const emit = (next: PendingSale[]) => { pending = next.length ? next : NONE; listeners.forEach(l => l()); };
const ackKey = () => `autometrics_sales_ack_${userId}`;
const union = (a: string[], b: string[]) => [...new Set([...a, ...b])].slice(-300);
const readAck = (): Ack | null => {
  try {
    const saved = JSON.parse(localStorage.getItem(ackKey()) || 'null');
    if (!saved || typeof saved.since !== 'string' || Number.isNaN(Date.parse(saved.since))) return null;
    const list = (v: unknown) => Array.isArray(v) ? v.map(String) : [];
    return { since: saved.since, closed: list(saved.closed), reminded: list(saved.reminded) };
  } catch { return null; }
};
const saveAck = () => { try { localStorage.setItem(ackKey(), JSON.stringify(ack)); } catch { /* sem armazenamento */ } };
const loadAck = () => {
  const saved = readAck();
  ack = saved || { since: new Date().toISOString(), closed: [], reminded: [] };   // primeira vez: só o que chegar daqui para a frente
  if (!saved) saveAck();
};

/** Tira da tela o que já foi visto. */
const applyAck = () => {
  const closed = new Set(ack.closed), reminded = new Set(ack.reminded);
  const next = pending.filter(s => !closed.has(s.id)).map(s => s.reminded === reminded.has(s.id) ? s : { ...s, reminded: reminded.has(s.id) });
  if (next.length !== pending.length || next.some((s, i) => s !== pending[i])) emit(next);
};

/** Junta o que as outras abas já marcaram como visto. */
const syncAck = () => {
  if (!userId) return;
  const saved = readAck();
  if (!saved) return;
  ack = { since: saved.since, closed: union(saved.closed, ack.closed), reminded: union(saved.reminded, ack.reminded) };
  applyAck();
};

async function look() {
  if (!userId) return;
  if (busy) { again = true; return; }
  busy = true;
  syncAck();
  const uid = userId;
  try {
    const floor = new Date(Date.now() - LOOK_BACK_MS).toISOString();
    // O banco só devolve as vendas das campanhas do próprio usuário.
    const { data, error } = await supabase.from('postback_events')
      .select('id, product_id, amount, currency, source, created_at')
      .eq('event_type', 'sale').gt('created_at', ack.since > floor ? ack.since : floor)
      .order('created_at', { ascending: false }).limit(50);
    if (error || uid !== userId) return;
    let rows = (data || []).filter(r => !ack.closed.includes(String(r.id)));

    const unknown = [...new Set(rows.map(r => r.product_id).filter(id => id && !names.has(id)))];
    if (unknown.length) {
      const { data: products } = await supabase.from('products').select('id, name, google_ads_campaign_name').in('id', unknown);
      for (const p of products || []) names.set(p.id, { name: p.name || '', campaign: p.google_ads_campaign_name || '' });
      if (uid !== userId) return;
    }

    // Outra aba pode ter fechado a venda enquanto a consulta corria.
    syncAck();
    rows = rows.filter(r => !ack.closed.includes(String(r.id)));

    const before = new Map(pending.map(s => [s.id, s]));
    const next: PendingSale[] = rows.map(r => {
      const id = String(r.id), product = names.get(r.product_id);
      return {
        id, at: r.created_at, amount: Number(r.amount) || 0, currency: String(r.currency || 'USD').toUpperCase(), platform: r.source || 'Plataforma',
        productId: r.product_id, productName: product?.name || product?.campaign || 'Campanha', campaignName: product?.campaign || '',
        fresh: before.get(id)?.fresh ?? !firstLook, reminded: ack.reminded.includes(id),
      };
    });
    const arrived = firstLook ? [] : next.filter(s => !before.has(s.id)).map(s => s.id);
    firstLook = false;
    if (next.length !== pending.length || next.some((s, i) => s.id !== pending[i].id)) emit(next);
    if (arrived.length) window.dispatchEvent(new CustomEvent<string[]>(SALE_EVENT, { detail: arrived }));
  } finally {
    busy = false;
    if (again) { again = false; look(); }
  }
}

/** Liga a escuta de vendas. Chamado uma vez, pelo layout. Devolve como desligar. */
export function startSaleAlerts(): () => void {
  let channel: ReturnType<typeof supabase.channel> | null = null;

  const setUser = (id: string) => {
    if (id === userId) return;
    if (channel) { supabase.removeChannel(channel); channel = null; }
    userId = id; firstLook = true; names.clear(); emit(NONE);
    if (!id) return;
    loadAck();
    channel = supabase.channel(`sale-alerts-${id}`)
      .on('postgres_changes' as any, { event: 'INSERT', schema: 'public', table: 'postback_events' },
        (payload: any) => { if (payload.new?.event_type === 'sale') look(); })
      .subscribe();
    look();
  };

  supabase.auth.getSession().then(({ data: { session } }) => setUser(session?.user?.id || ''));
  const { data: auth } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user?.id || ''));
  const visible = () => { if (!document.hidden) { syncAck(); look(); } };
  // O navegador avisa as outras abas quando uma delas grava o "visto".
  const stored = (e: StorageEvent) => {
    if (!userId || e.key !== ackKey()) return;
    const saved = readAck();
    syncAck();
    // Duas abas gravando no mesmo instante: a última apagaria o "visto" da outra. Quem perdeu grava de novo.
    if (saved && Date.now() - mine.at < 5000 && mine.ids.some(id => !saved[mine.list].includes(id))) saveAck();
  };
  window.addEventListener('storage', stored);
  const timer = setInterval(visible, 30 * 1000);
  document.addEventListener('visibilitychange', visible);

  return () => {
    auth.subscription.unsubscribe();
    clearInterval(timer);
    document.removeEventListener('visibilitychange', visible);
    window.removeEventListener('storage', stored);
    if (channel) supabase.removeChannel(channel);
    userId = ''; emit(NONE);
  };
}

/** O último "visto" desta aba, para conferir se outra não o apagou. */
let mine = { at: 0, list: 'closed' as 'closed' | 'reminded', ids: [] as string[] };

const mark = (list: 'closed' | 'reminded', ids: string[]) => {
  mine = { at: Date.now(), list, ids };
  syncAck();                                     // sem isso, apagaria o "visto" gravado por outra aba
  ack = { ...ack, [list]: union(ack[list], ids) };
  saveAck();
  applyAck();
};

/** Marca uma venda como vista, em todas as abas: ela some do cartão e da lista da Dashboard. */
export function closeSale(id: string) { mark('closed', [id]); }

/** Marca todas como vistas. */
export function closeAllSales() { mark('closed', pending.map(s => s.id)); }

/** Fecha o lembrete destas vendas em todas as abas. Elas seguem na lista da Dashboard. */
export function closeReminder(ids: string[]) { mark('reminded', ids); }

const SOUND_THROTTLE_MS = 3000;   // várias vendas juntas não viram barulho

/**
 * Toca o som da venda em uma aba só. As abas entram em fila: a primeira que
 * conseguir tocar anota a venda, e as outras veem a anotação e ficam quietas.
 * Aba em que o navegador ainda não liberou o áudio não anota, e a vez passa.
 */
export async function ringOnce(ids: string[], play: () => Promise<boolean>): Promise<void> {
  const key = `autometrics_sales_rung_${userId}`;
  const ring = async () => {
    let rung = { at: 0, ids: [] as string[] };
    try {
      const saved = JSON.parse(localStorage.getItem(key) || 'null');
      if (saved && Array.isArray(saved.ids)) rung = { at: Number(saved.at) || 0, ids: saved.ids.map(String) };
    } catch { /* sem armazenamento */ }
    syncAck();
    if (ids.every(id => rung.ids.includes(id) || ack.closed.includes(id))) return;
    const justRang = Math.abs(Date.now() - rung.at) < SOUND_THROTTLE_MS;
    if (!justRang && !await play()) return;
    try { localStorage.setItem(key, JSON.stringify({ at: justRang ? rung.at : Date.now(), ids: union(rung.ids, ids) })); } catch { /* sem armazenamento */ }
  };
  if (navigator.locks) await navigator.locks.request(key, ring);
  else await ring();
}

export function usePendingSales(): PendingSale[] {
  return useSyncExternalStore(
    listener => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    () => pending,
    () => NONE,
  );
}
