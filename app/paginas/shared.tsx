"use client";

import React from 'react';
import { api } from '@/app/termos-de-pesquisa/ui';

export { api, cls, ErrorBox, Seg } from '@/app/termos-de-pesquisa/ui';

/** Peças comuns da aba Páginas. */

export const post = (body: any) => api('/api/pages', { method: 'POST', body: JSON.stringify(body) });

export const usd = (v: number | null | undefined, digits = 3) => (v === null || v === undefined ? '—'
  : `US$ ${Number(v).toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`);

export const when = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export const KIND_LABEL: Record<string, string> = {
  bridge: 'Bridge page', vsl: 'Página da VSL', advertorial: 'Advertorial', ecom: 'E-com', clone: 'Clone', skill: 'Skill de copy',
};

export const inputCls = 'h-10 px-3 rounded-lg bg-surface-1 border border-line-strong text-sm text-ink placeholder:text-ink-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand w-full';
export const areaCls = 'px-3 py-2 rounded-lg bg-surface-1 border border-line-strong text-[13px] text-ink placeholder:text-ink-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand w-full font-mono leading-relaxed';

export function Field({ label, help, children, wide }: { label: string; help?: React.ReactNode; children: React.ReactNode; wide?: boolean }) {
  return (
    <label className={`grid gap-1.5 content-start ${wide ? 'sm:col-span-2' : ''}`}>
      <span className="text-xs font-medium text-ink-subtle">{label}</span>
      {children}
      {help && <span className="text-xs text-ink-subtle">{help}</span>}
    </label>
  );
}

export function Text({ value, onChange, placeholder, type = 'text' }: { value: string; onChange: (v: string) => void; placeholder?: string; type?: string }) {
  return <input type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} className={inputCls} />;
}

export function Area({ value, onChange, placeholder, rows = 4 }: { value: string; onChange: (v: string) => void; placeholder?: string; rows?: number }) {
  return <textarea value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} rows={rows} className={areaCls} />;
}

/** Lê um arquivo do computador como texto (HTML, .md, .txt). */
export function FileText({ label, accept, onText }: { label: string; accept: string; onText: (text: string, name: string) => void }) {
  return (
    <label className="h-8 px-3.5 rounded-lg text-sm font-medium inline-flex items-center gap-1.5 bg-surface-1 border border-line text-ink hover:bg-surface-2 cursor-pointer w-fit">
      {label}
      <input type="file" accept={accept} className="sr-only" onChange={async e => {
        const f = e.target.files?.[0];
        if (f) onText(await f.text(), f.name);
        e.target.value = '';
      }} />
    </label>
  );
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'ok' | 'warn'; children: React.ReactNode }) {
  const c = tone === 'ok' ? 'border-pos/30 bg-pos/5 text-pos' : tone === 'warn' ? 'border-warn/30 bg-warn/5 text-warn' : 'border-line bg-surface-2 text-ink-muted';
  return <div className={`rounded-xl border px-4 py-3 text-[13px] ${c}`}>{children}</div>;
}
