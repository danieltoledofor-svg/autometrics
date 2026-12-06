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
  btn: 'h-8 px-3.5 rounded-lg text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 [&>svg]:shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-40',
  primary: 'bg-brand hover:bg-brand-hover text-white',
  secondary: 'bg-surface-1 border border-line text-ink hover:bg-surface-2',
  quiet: 'text-ink-subtle hover:text-ink hover:bg-surface-2',
  input: 'h-8 px-3 rounded-lg bg-surface-1 border border-line-strong text-sm text-ink placeholder:text-ink-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
  th: 'px-2.5 py-2 text-xs font-medium text-ink-subtle bg-surface-2 whitespace-nowrap text-right first:text-left',
  td: 'px-2.5 h-10 text-[13px] border-t border-line whitespace-nowrap text-right tabular-nums first:text-left',
  tag: 'inline-block rounded px-1.5 py-0.5 text-[11px] font-medium',
};

/**
 * Tabela legível no computador e no celular. No computador, os textos quebram
 * linha em vez de serem cortados; no celular, cada linha vira um cartão com o
 * nome em cima e os números em pares "rótulo: valor".
 */
export type Col<T> = {
  key: string;
  label: string;
  cell: (r: T) => React.ReactNode;
  /** Texto (nome, termo, campanha): alinha à esquerda e quebra linha. */
  text?: boolean;
  /** Vai no alto do cartão no celular, em destaque. */
  main?: boolean;
  /** No celular, ocupa a largura toda do cartão (textos longos). */
  wide?: boolean;
  /** Largura mínima no computador, para textos longos não ficarem espremidos. */
  min?: string;
  /** Chave de ordenação: o título da coluna vira botão. */
  sort?: string;
  tone?: (r: T) => string;
};

export function DataTable<T>({ cols, rows, rowKey, empty = 'Nada para mostrar.', sort, onSort, label }: {
  cols: Col<T>[]; rows: T[]; rowKey: (r: T) => string; empty?: string; sort?: string; onSort?: (k: string) => void; label?: string;
}) {
  const head = (c: Col<T>) => c.sort && onSort
    ? <button onClick={() => onSort(c.sort!)} className={`hover:text-ink ${sort === c.sort ? 'text-ink' : ''}`}>{c.label}{sort === c.sort ? ' ↓' : ''}</button>
    : c.label;
  const mains = cols.filter(c => c.main);
  const rest = cols.filter(c => !c.main);
  if (!rows.length) return <p className="px-3 py-6 text-center text-[13px] text-ink-subtle">{empty}</p>;
  return (
    <>
      {/* Computador */}
      <div className="hidden lg:block overflow-x-auto">
        <table className="w-full border-collapse" aria-label={label}>
          <thead><tr>{cols.map(c => (
            <th key={c.key} aria-sort={c.sort && sort === c.sort ? 'descending' : undefined}
              className={`px-2.5 py-2.5 text-xs leading-tight font-medium text-ink-subtle bg-surface-2 align-bottom ${c.text ? 'text-left' : 'text-right'}`}>{head(c)}</th>
          ))}</tr></thead>
          <tbody>{rows.map(r => (
            <tr key={rowKey(r)} className="hover:bg-surface-2 align-top">
              {cols.map(c => (
                <td key={c.key} style={c.min ? { minWidth: c.min } : undefined}
                  className={`px-2.5 py-2.5 text-[13px] leading-[1.45] border-t border-line ${c.text ? 'text-left break-words' : 'text-right tabular-nums whitespace-nowrap'} ${c.tone?.(r) || ''}`}>{c.cell(r)}</td>
              ))}
            </tr>
          ))}</tbody>
        </table>
      </div>
      {/* Celular */}
      <ul className="lg:hidden divide-y divide-line" aria-label={label}>
        {rows.map(r => (
          <li key={rowKey(r)} className="px-3.5 py-3">
            {mains.map(c => <div key={c.key} className={`text-[14px] leading-[1.45] text-ink break-words ${c.tone?.(r) || ''}`}>{c.cell(r)}</div>)}
            <dl className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-x-4 gap-y-2 mt-2">
              {rest.map(c => (
                <div key={c.key} className={`min-w-0 ${c.wide ? 'col-span-full' : ''}`}>
                  <dt className="text-[11px] text-ink-subtle">{c.label}</dt>
                  <dd className={`text-[13px] leading-[1.45] break-words tabular-nums ${c.tone?.(r) || 'text-ink-muted'}`}>{c.cell(r)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Ordem da tabela no celular, onde não há título de coluna para clicar. */
export function SortSelect({ value, options, onChange }: { value: string; options: { key: string; label: string }[]; onChange: (v: string) => void }) {
  return (
    <label className="lg:hidden flex items-center gap-2 text-[13px] text-ink-subtle">Ordenar por
      <select value={value} onChange={e => onChange(e.target.value)} className={`${cls.input} flex-1`}>
        {options.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { key: T; label: string }[]; onChange: (v: T) => void; label?: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap max-w-full bg-surface-1 border border-line rounded-lg p-0.5 gap-0.5">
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
