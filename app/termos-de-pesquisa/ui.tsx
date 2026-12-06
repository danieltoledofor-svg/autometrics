"use client";

import React from 'react';
import { supabase } from '@/lib/supabaseClient';

/** Peças comuns da aba Termos, no padrão do guia visual (DESIGN.md). */

export async function api(path: string, init: RequestInit = {}) {
  const { data: { session } } = await supabase.auth.getSession();
  const res = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}`, ...(init.headers || {}) },
  });
  return { ok: res.ok, status: res.status, body: await res.json().catch(() => ({})) };
}
export const post = (body: any) => api('/api/terms', { method: 'POST', body: JSON.stringify(body) });

export const symbolOf = (cur?: string) => (cur === 'BRL' ? 'R$' : cur === 'EUR' ? '€' : cur === 'GBP' ? '£' : 'US$');
export const moneyFn = (cur?: string) => (v: number | null | undefined, digits = 2) => (v === null || v === undefined ? '—'
  : `${symbolOf(cur)} ${Number(v).toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`);
export const int = (v: number | null | undefined) => (v === null || v === undefined ? '—' : Math.round(Number(v)).toLocaleString('pt-BR'));
export const qty = (v: number | null | undefined) => (v === null || v === undefined ? '—' : (Math.round(Number(v) * 10) / 10).toLocaleString('pt-BR'));
export const ddmm = (d?: string | null) => (d ? d.slice(0, 10).split('-').reverse().slice(0, 2).join('/') : '');
export const when = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
export const usd = (v: number | null | undefined) => (v === null || v === undefined ? '' : `US$ ${Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}`);

export const SIGNAL: Record<string, { label: string; cls: string; help: string }> = {
  vende_bem: { label: 'Vende bem', cls: 'bg-pos/10 text-pos', help: 'Vendeu com custo por venda dentro da meta de CPA das campanhas' },
  perto: { label: 'Perto da meta', cls: 'bg-surface-3 text-ink-subtle', help: 'Vendeu com custo por venda até 25% acima da meta' },
  caro: { label: 'Caro', cls: 'bg-warn/10 text-warn', help: 'Vendeu, mas com custo por venda mais de 25% acima da meta' },
  so_gasto: { label: 'Só gasto', cls: 'bg-neg/10 text-neg', help: 'Gastou mais que a meta de CPA e não vendeu' },
  crescendo: { label: 'Crescendo', cls: 'bg-brand/15 text-brand-text', help: 'Cliques dos últimos 7 dias pelo menos 30% acima dos 7 anteriores' },
  caindo: { label: 'Caindo', cls: 'bg-surface-3 text-ink-subtle', help: 'Cliques dos últimos 7 dias 40% ou mais abaixo dos 7 anteriores' },
  novo: { label: 'Novo', cls: 'bg-brand/15 text-brand-text', help: 'Primeiro clique há 14 dias ou menos' },
};
export const KIND: Record<string, string> = { mecanismo: 'Mecanismo', amplo: 'Amplo', cauda_longa: 'Cauda longa', produto: 'Produto/marca' };

export const cls = {
  card: 'bg-surface-1 border border-line rounded-xl',
  label: 'text-xs font-medium text-ink-subtle',
  help: 'text-xs text-ink-subtle',
  h2: 'text-[15px] font-medium text-ink',
  btn: 'h-8 px-3.5 rounded-lg text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-40',
  primary: 'bg-brand hover:bg-brand-hover text-white',
  secondary: 'bg-surface-1 border border-line text-ink hover:bg-surface-2',
  quiet: 'text-ink-subtle hover:text-ink hover:bg-surface-2',
  input: 'h-8 px-3 rounded-lg bg-surface-1 border border-line-strong text-sm text-ink placeholder:text-ink-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
  th: 'px-2.5 py-2 text-xs font-medium text-ink-subtle bg-surface-2 whitespace-nowrap text-right first:text-left',
  td: 'px-2.5 h-10 text-[13px] border-t border-line whitespace-nowrap text-right tabular-nums first:text-left',
  tag: 'inline-block rounded px-1.5 py-0.5 text-[11px] font-medium',
};

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { key: T; label: string }[]; onChange: (v: T) => void; label?: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex bg-surface-1 border border-line rounded-lg p-0.5 gap-0.5">
      {options.map(o => (
        <button key={o.key} aria-pressed={value === o.key} onClick={() => onChange(o.key)}
          className={`px-2.5 py-1 rounded-md text-[13px] font-medium whitespace-nowrap ${value === o.key ? 'bg-surface-3 text-ink' : 'text-ink-subtle hover:text-ink'}`}>{o.label}</button>
      ))}
    </div>
  );
}

export function Signals({ list }: { list: string[] }) {
  return <span className="inline-flex flex-wrap gap-1">{list.map(s => <span key={s} title={SIGNAL[s]?.help} className={`${cls.tag} ${SIGNAL[s]?.cls || ''} whitespace-nowrap`}>{SIGNAL[s]?.label || s}</span>)}</span>;
}

export function Growth({ c7, p7 }: { c7: number; p7: number }) {
  if (!c7 && !p7) return <span className="text-ink-faint">—</span>;
  if (!p7) return <span className="text-pos">novo</span>;
  const g = Math.round((c7 / p7 - 1) * 100);
  if (Math.abs(g) < 5) return <span className="text-ink-subtle">= {g}%</span>;
  return <span className={g > 0 ? 'text-pos' : 'text-neg'}>{g > 0 ? '▲' : '▼'} {Math.abs(g)}%</span>;
}

export function Kpi({ label, value, sub, tone }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: 'pos' | 'neg' }) {
  return (
    <div className={`${cls.card} p-4 min-w-0`}>
      <div className={cls.label}>{label}</div>
      <div className={`text-2xl font-semibold mt-1 tabular-nums ${tone === 'pos' ? 'text-pos' : tone === 'neg' ? 'text-neg' : 'text-ink'}`}>{value}</div>
      {sub ? <div className="text-xs mt-0.5 text-ink-subtle">{sub}</div> : null}
    </div>
  );
}

/** Variação contra o período anterior; `lowerIsBetter` para custo por venda. */
export function Delta({ now, before, lowerIsBetter, unit = '%' }: { now: number | null; before: number | null; lowerIsBetter?: boolean; unit?: string }) {
  if (now === null || before === null || !before) return null;
  const pct = Math.round((now / before - 1) * 100);
  if (!pct) return <span>igual ao período anterior</span>;
  const good = lowerIsBetter ? pct < 0 : pct > 0;
  return <span><span className={good ? 'text-pos' : 'text-neg'}>{pct > 0 ? '▲' : '▼'} {Math.abs(pct)}{unit}</span> vs. período anterior</span>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className={`${cls.card} p-6 text-sm text-ink-subtle`}>{children}</div>;
}

export function ErrorBox({ text }: { text: string }) {
  if (!text) return null;
  return <div role="alert" className="rounded-xl border border-neg/30 bg-neg/5 px-4 py-3 text-[13px] text-neg">{text}</div>;
}
