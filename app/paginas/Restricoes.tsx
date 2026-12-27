"use client";

import React, { useState } from 'react';
import { Check, Loader2, Plus, Trash2 } from 'lucide-react';
import { countIn, pending, withDecisions, type Decisions, type Rule } from '@/lib/pages/avoid';
import { cls, ErrorBox, Field, post, Seg, Text } from './shared';

/**
 * Restrições da copy. A lista é da conta e volta em toda página; a decisão de
 * deixar de fora ou deixar entrar é confirmada aqui, página por página.
 */
export function Restricoes({ rules, decisions, onDecide, onRules, places, help, busy = false }: {
  rules: Rule[]; decisions: Decisions; onDecide: (d: Decisions) => void; onRules: () => Promise<any>; places: { label: string; text: string }[]; help: string; busy?: boolean;
}) {
  const [label, setLabel] = useState('');
  const [terms, setTerms] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const waiting = pending(withDecisions(rules, decisions));

  const store = async (next: Partial<Rule>[]) => {
    setSaving(true); setError('');
    const { ok, body } = await post({ action: 'rules_save', rules: next });
    if (!ok) setError(body.error || 'Não foi possível guardar a lista.'); else await onRules();
    setSaving(false);
    return ok;
  };
  const add = async () => { if (await store([...rules, { label, terms }])) { setLabel(''); setTerms(''); } };

  return (
    <div className={`${cls.card} p-4 grid gap-3`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h2 className={cls.h2}>Restrições da copy</h2>
          <p className={cls.help}>{help}</p>
        </div>
        {waiting.length > 0 && <button type="button" onClick={() => onDecide(Object.fromEntries(waiting.map(r => [r.id, 'fora'])))} disabled={busy} className={`${cls.btn} ${cls.primary}`}><Check size={15} aria-hidden="true" /> Confirmar: não citar {waiting.length === 1 ? 'este item' : `os ${waiting.length} itens`}</button>}
      </div>

      {rules.map(r => {
        const d = decisions[r.id];
        const found = places.map(p => ({ label: p.label, n: countIn(p.text, r) })).filter(p => p.n > 0);
        return (
          <div key={r.id} className={`rounded-lg border p-3 flex flex-wrap items-center gap-3 ${d ? 'border-line' : 'border-warn/50'}`}>
            <div className="flex-1 min-w-[200px]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[14px] font-medium text-ink">{r.label}</span>
                {!d && <span className={`${cls.tag} bg-warn/10 text-warn`}>Falta confirmar</span>}
                {found.map(p => <span key={p.label} className={`${cls.tag} bg-surface-3 text-ink-subtle`}>{p.n}× {p.label}</span>)}
              </div>
              {r.terms && <p className={`${cls.help} break-words`}>{r.terms}</p>}
            </div>
            <Seg label={`Decisão sobre ${r.label}`} value={d || ('' as any)} onChange={(v: 'fora' | 'pode') => { if (!busy) onDecide({ [r.id]: v }); }} options={[{ key: 'fora', label: 'Não citar' }, { key: 'pode', label: 'Pode citar nesta página' }]} />
            <button type="button" aria-label={`Apagar ${r.label} da lista`} title="Apagar da lista" disabled={saving} onClick={() => { if (confirm(`Apagar "${r.label}" da sua lista? Ela deixa de valer em todas as páginas. Para liberar só aqui, use "Pode citar nesta página".`)) store(rules.filter(x => x.id !== r.id)); }} className={`${cls.btn} ${cls.quiet} px-2 hover:text-neg`}><Trash2 size={15} aria-hidden="true" /></button>
          </div>
        );
      })}
      {!rules.length && <p className="text-[13px] text-ink-muted">Nenhuma restrição na lista.</p>}

      <details>
        <summary className="text-[13px] font-medium text-ink cursor-pointer">Adicionar uma restrição à lista</summary>
        <div className="grid sm:grid-cols-[1fr_1fr_auto] gap-3 items-end mt-3">
          <Field label="O que não quer citar"><Text value={label} onChange={setLabel} placeholder="Ex.: Harvard" /></Field>
          <Field label="Outros nomes da mesma coisa (opcional)"><Text value={terms} onChange={setTerms} placeholder="Separe por vírgula" /></Field>
          <button type="button" onClick={add} disabled={saving || label.trim().length < 2} className={`${cls.btn} ${cls.primary} h-10`}>{saving ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />} Guardar na lista</button>
        </div>
        <p className={`${cls.help} mt-2`}>Fica guardada na sua conta e aparece para confirmar em todas as páginas.</p>
      </details>
      <ErrorBox text={error} />
    </div>
  );
}
