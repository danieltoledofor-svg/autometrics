"use client";

import React, { useState } from 'react';
import { ExternalLink, Loader2 } from 'lucide-react';
import { cls, usd, when, KIND_LABEL } from './shared';

const STATUS: Record<string, { label: string; cls: string }> = {
  gerando: { label: 'IA escrevendo', cls: 'bg-brand/15 text-brand-text' },
  erro: { label: 'Falhou', cls: 'bg-neg/10 text-neg' },
};

/** Minhas páginas: clonadas e criadas, com onde cada uma foi publicada. */
export function Lista({ pages, onOpen }: { pages: any[]; onOpen: (id: string) => void }) {
  const [kind, setKind] = useState('');
  const [q, setQ] = useState('');
  const list = pages.filter(p => (!kind || p.kind === kind) && (!q || `${p.name} ${p.published_url || ''} ${p.source_url || ''}`.toLowerCase().includes(q.toLowerCase())));
  const names = new Map(pages.map(p => [p.id, p.name]));
  const kinds = [...new Set(pages.map(p => p.kind))];

  if (!pages.length) return <div className={`${cls.card} p-8 text-center text-[13px] text-ink-subtle`}>Nenhuma página ainda. Comece por <strong>Criar página</strong> ou pelo <strong>Clonador</strong>.</div>;
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar por nome ou endereço" className={`${cls.input} flex-1 min-w-[200px]`} aria-label="Buscar páginas" />
        <select value={kind} onChange={e => setKind(e.target.value)} className={cls.input} aria-label="Tipo">
          <option value="">Todos os tipos</option>
          {kinds.map(k => <option key={k} value={k}>{KIND_LABEL[k] || k}</option>)}
        </select>
      </div>
      <div className={`${cls.card} divide-y divide-line`}>
        {list.map(p => (
          <div key={p.id} className="flex flex-wrap sm:flex-nowrap items-center gap-3 px-4 py-3 hover:bg-surface-2">
            <button onClick={() => onOpen(p.id)} className="flex-1 min-w-0 text-left">
              <div className="text-[14px] font-medium text-ink truncate">{p.name}</div>
              <div className="text-xs text-ink-subtle truncate">
                {KIND_LABEL[p.kind] || p.kind} · {when(p.updated_at)}{p.model ? ` · ${p.model.split('/')[1]} ${usd(p.cost_usd)}` : ''}{p.source_url ? ` · de ${p.source_url}` : ''}{p.vsl_id && names.has(p.vsl_id) ? ` · abre a VSL: ${names.get(p.vsl_id)}` : ''}{p.flow === 'true' && p.status === 'pronta' && !p.published_url ? ` · falta: ${p.copy_ok !== 'true' ? 'aprovar a copy' : (p.images_ok ?? p.data_ok) !== 'true' ? 'imagens' : p.data_ok !== 'true' ? 'dados da página' : p.vsl_id ? 'publicar' : 'página da VSL ou publicar'}` : ''}
              </div>
            </button>
            {STATUS[p.status] && <span className={`${cls.tag} ${STATUS[p.status].cls} inline-flex items-center gap-1`}>{p.status === 'gerando' && <Loader2 size={11} className="animate-spin" aria-hidden="true" />}{STATUS[p.status].label}</span>}
            {p.published_url
              ? <a href={p.published_url} target="_blank" rel="noopener noreferrer" className="text-xs text-brand-text inline-flex items-center gap-1 max-w-[260px] truncate">{p.published_url.replace(/^https:\/\//, '')} <ExternalLink size={12} aria-hidden="true" /></a>
              : <span className="text-xs text-ink-subtle">não publicada</span>}
          </div>
        ))}
        {!list.length && <div className="p-6 text-center text-[13px] text-ink-subtle">Nada com esse filtro.</div>}
      </div>
    </div>
  );
}
