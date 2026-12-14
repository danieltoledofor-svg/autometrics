"use client";

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Zap, ChevronDown, ChevronRight } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { isFast, minutesText, WINDOW_HOURS, type DeliverySpeed } from '@/lib/alerts/fastDelivery';
import { APP_CLOCK, timeInClock } from '@/lib/tracking/platformClock';
import type { Launch, AccountDelivery } from '@/lib/googleAds/delivery';

/**
 * Contas com entrega rápida (regra em lib/alerts/fastDelivery).
 *
 * Em cima, o aviso das subidas das últimas 48 horas que entregaram rápido, até
 * ser marcado como visto. Embaixo, fechada, a lista das contas que já
 * entregaram rápido nos últimos 30 dias, para escolher onde subir produto de
 * valor mais alto.
 */

const SEEN_KEY = 'autometrics_fast_delivery_seen';
const ALERT_HOURS = 48;
const SPEED_NAME: Record<DeliverySpeed, string> = {
  muito_rapida: 'Entrega muito rápida', rapida: 'Entrega rápida', normal: 'Entrega normal',
  devagar: 'Entrega devagar', aguardando: 'Ainda medindo',
};
const KIND_NAME: Record<string, string> = {
  criada: 'criada pelo Autometrics', duplicada: 'duplicada pelo Autometrics', ativada: 'ativada pelo painel', 'criada no Google': 'criada no Google',
};

const mccOf = (mcc: string | null) => (mcc?.trim() ? mcc : 'Contas Individuais');
const money = (v: number | null, currency: string | null) => v == null ? '' :
  new Intl.NumberFormat(currency === 'BRL' ? 'pt-BR' : 'en-US', { style: 'currency', currency: currency || 'USD', maximumFractionDigits: 0 }).format(v);
const when = (iso: string) => timeInClock(APP_CLOCK, new Date(iso));

export function FastDeliveryAlerts({ selectedMcc }: { selectedMcc: string }) {
  const [data, setData] = useState<{ launches: Launch[]; accounts: AccountDelivery[] } | null>(null);
  const [seen, setSeen] = useState<string[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try { const s = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); if (Array.isArray(s)) setSeen(s); } catch { /* sem armazenamento */ }
    let alive = true;
    const load = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/google-ads/delivery', { headers: { Authorization: `Bearer ${session?.access_token || ''}` } }).catch(() => null);
      const body = await res?.json().catch(() => null);
      if (alive && res?.ok && Array.isArray(body?.launches)) setData(body);
    };
    load();
    const timer = setInterval(load, 10 * 60 * 1000);
    return () => { alive = false; clearInterval(timer); };
  }, []);

  const markSeen = (key: string) => {
    const next = [...seen, key].slice(-500);
    setSeen(next);
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(next)); } catch { /* sem armazenamento */ }
  };

  const inMcc = (mcc: string | null) => selectedMcc === 'all' || mccOf(mcc) === selectedMcc;
  const alerts = useMemo(() => (data?.launches || []).filter(l =>
    l.result && isFast(l.result.speed) && inMcc(l.mcc) && !seen.includes(l.key)
    && Date.now() - new Date(l.launched_at).getTime() < ALERT_HOURS * 3600e3,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [data, seen, selectedMcc]);
  const fastAccounts = useMemo(() => (data?.accounts || []).filter(a => a.fast_launches > 0 && inMcc(a.mcc)),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [data, selectedMcc]);
  const launchesOf = (customer: string) => (data?.launches || []).filter(l => l.customer_id === customer);

  if (!data || (!alerts.length && !fastAccounts.length)) return null;

  const line = (l: Launch) => {
    const r = l.result!;
    return (
      <>
        {KIND_NAME[l.kind] || l.kind} em {when(l.launched_at)}. Primeira impressão {minutesText(r.firstImpressionMin)}, primeiro clique {minutesText(r.firstClickMin)};
        {' '}{r.clicks} {r.clicks === 1 ? 'clique' : 'cliques'} e {r.impressions} impressões nas primeiras {WINDOW_HOURS} h
        {r.hoursObserved < WINDOW_HOURS ? ` (passaram ${Math.floor(r.hoursObserved)} h até agora)` : ''}.
        {l.budget ? <> Orçamento {money(l.budget, l.currency)}/dia{l.target_cpa ? `, CPA ${money(l.target_cpa, l.currency)}` : ''}.</> : null}
      </>
    );
  };

  return (
    <>
      {alerts.length > 0 && (
        <div className="rounded-xl border border-pos/30 bg-pos/5 mb-4 overflow-hidden">
          <div className="flex items-center gap-2 px-4 pt-3 pb-2 text-pos">
            <Zap size={15} aria-hidden="true" />
            <span className="text-[13px] font-medium">Conta com entrega rápida · {alerts.length}</span>
            <span className="text-xs text-ink-subtle">pode ser uma conta boa: dê preferência a ela para produtos de valor mais alto</span>
          </div>
          {alerts.map(l => {
            const acc = data.accounts.find(a => a.customer_id === l.customer_id);
            return (
              <div key={l.key} className="flex items-start gap-3 px-4 py-2 border-t border-pos/15">
                <div className="flex-1 min-w-0">
                  <div className="text-[11px] font-medium text-pos flex flex-wrap gap-x-2">
                    <span>{SPEED_NAME[l.result!.speed]}</span>
                    {l.low_value && <span>· teste de valor baixo, sinal mais forte</span>}
                    {acc?.new_account && <span>· conta nova</span>}
                  </div>
                  <div className="text-[13px] font-medium text-ink break-words">
                    Conta {l.account} <span className="font-normal text-ink-subtle">({mccOf(l.mcc)})</span>
                  </div>
                  <div className="text-xs text-ink-subtle">
                    {l.product_id
                      ? <Link href={`/products/${l.product_id}`} target="_blank" rel="noopener noreferrer" className="text-ink hover:underline">{l.name}</Link>
                      : <span className="text-ink">{l.name}</span>}
                    {' '}· {line(l)}
                  </div>
                </div>
                <button onClick={() => markSeen(l.key)} className="shrink-0 px-2.5 py-1 rounded-md text-xs font-medium border border-line text-ink-subtle hover:text-ink hover:bg-surface-2 transition-colors">
                  Visto
                </button>
              </div>
            );
          })}
        </div>
      )}

      {fastAccounts.length > 0 && (
        <div className="rounded-xl border border-line bg-surface-1 mb-4 overflow-hidden">
          <button onClick={() => setOpen(o => !o)} aria-expanded={open}
            className="w-full flex items-center gap-2 px-4 py-2.5 text-left hover:bg-surface-2 transition-colors">
            {open ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
            <Zap size={14} className="text-pos" aria-hidden="true" />
            <span className="text-[13px] font-medium text-ink">Contas com entrega rápida nos últimos 30 dias · {fastAccounts.length}</span>
          </button>
          {open && fastAccounts.map(a => (
            <div key={a.customer_id} className="px-4 py-2 border-t border-line">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-[13px] font-medium text-ink">{a.name}</span>
                <span className="text-xs text-ink-subtle">{mccOf(a.mcc)}{a.new_account ? ' · conta nova' : ''}</span>
                <span className="text-xs text-pos">Rápida em {a.fast_launches} de {a.launches} {a.launches === 1 ? 'subida' : 'subidas'}{a.best === 'muito_rapida' ? ' · a melhor foi muito rápida' : ''}</span>
              </div>
              {launchesOf(a.customer_id).filter(l => l.result && isFast(l.result.speed)).slice(0, 3).map(l => (
                <div key={l.key} className="text-xs text-ink-subtle">
                  {l.product_id
                    ? <Link href={`/products/${l.product_id}`} target="_blank" rel="noopener noreferrer" className="text-ink hover:underline">{l.name}</Link>
                    : <span className="text-ink">{l.name}</span>}
                  {l.low_value ? ' · valor baixo' : ''} · {line(l)}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
