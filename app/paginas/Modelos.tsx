"use client";

import React, { useState } from 'react';
import { Eye, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { cls, ErrorBox, post, KIND_LABEL, Field, Text, Area, FileText, Notice } from './shared';
import { forgetExample, hasExample, JanelaExemplo, Miniatura } from './Exemplo';

const KINDS = ['bridge', 'vsl', 'advertorial', 'ecom', 'skill'];
const BLANK = { key: '', kind: 'bridge', name: '', description: '', instructions: '', html: '' };

/**
 * Banco de modelos: os padrão (skills e prompts do dono, no código) e os
 * enviados aqui — uma página HTML para a IA copiar a estrutura, instruções em
 * texto, ou os dois. Skills de copy enviadas entram em toda página criada.
 */
export function Modelos({ templates, onChanged }: { templates: any[]; onChanged: () => void }) {
  const [edit, setEdit] = useState<typeof BLANK | null>(null);
  const [view, setView] = useState<any>(null);
  const [example, setExample] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const open = async (key: string, editing: boolean) => {
    setError('');
    const { ok, body } = await post({ action: 'template_get', key });
    if (!ok) { setError(body.error || 'Não foi possível abrir o modelo.'); return; }
    const t = body.template;
    if (editing) { setEdit({ key: t.key, kind: t.kind, name: t.name, description: t.description || '', instructions: t.instructions || '', html: t.html || '' }); setView(null); }
    else { setView(t); setEdit(null); }
  };
  const save = async () => {
    if (!edit) return;
    setBusy(true); setError('');
    const { ok, body } = await post({ action: 'template_save', ...edit });
    setBusy(false);
    if (!ok) { setError(body.error || 'Não foi possível salvar.'); return; }
    if (edit.key) forgetExample(edit.key);
    setEdit(null); onChanged();
  };
  const remove = async (key: string, name: string) => {
    if (!confirm(`Apagar o modelo "${name}"?`)) return;
    await post({ action: 'template_delete', key });
    onChanged();
  };
  const set = (k: keyof typeof BLANK) => (v: string) => setEdit(cur => (cur ? { ...cur, [k]: v } : cur));

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={cls.help}>Os modelos padrão vêm das suas skills e prompts. Os enviados aqui ficam marcados com ★ no Criar página.</p>
        <button onClick={() => { setEdit({ ...BLANK }); setView(null); }} className={`${cls.btn} ${cls.primary}`}><Plus size={15} aria-hidden="true" /> Enviar modelo</button>
      </div>
      <ErrorBox text={error} />
      {example && <JanelaExemplo key={example.key} t={example} onClose={() => setExample(null)} />}

      {edit && (
        <div className={`${cls.card} p-4 grid sm:grid-cols-2 gap-4`}>
          <h2 className={`${cls.h2} sm:col-span-2`}>{edit.key ? 'Editar modelo' : 'Novo modelo'}</h2>
          <Field label="Tipo">
            <select value={edit.kind} onChange={e => set('kind')(e.target.value)} className={`${cls.input} h-10 w-full`}>
              {KINDS.map(k => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </select>
          </Field>
          <Field label="Nome"><Text value={edit.name} onChange={set('name')} placeholder="Ex.: Bridge azul de 3 dobras" /></Field>
          <Field label="Para que serve (aparece no Criar página)" wide><Text value={edit.description} onChange={set('description')} /></Field>
          {edit.kind === 'skill' && <div className="sm:col-span-2"><Notice>Skill de copy: entra nas instruções de <strong>toda</strong> página criada, junto com a Master Copywriter.</Notice></div>}
          {edit.kind !== 'skill' && (
            <Field label="Página modelo (HTML)" wide help="A IA copia o layout, as seções, o CSS e os scripts desta página e troca a copy.">
              <div className="grid gap-2">
                <FileText label="Enviar arquivo .html" accept=".html,.htm" onText={(t, n) => setEdit(cur => (cur ? { ...cur, html: t, name: cur.name || n.replace(/\.html?$/i, '') } : cur))} />
                <Area rows={6} value={edit.html} onChange={set('html')} placeholder="<!DOCTYPE html>…" />
              </div>
            </Field>
          )}
          <Field label={edit.kind === 'skill' ? 'Texto da skill' : 'Instruções (prompt ou skill em texto, opcional)'} wide>
            <div className="grid gap-2">
              <FileText label="Enviar arquivo .md / .txt" accept=".md,.txt" onText={(t, n) => setEdit(cur => (cur ? { ...cur, instructions: t, name: cur.name || n.replace(/\.(md|txt)$/i, '') } : cur))} />
              <Area rows={8} value={edit.instructions} onChange={set('instructions')} placeholder="Estrutura das seções, regras de copy, tom…" />
            </div>
          </Field>
          <div className="sm:col-span-2 flex gap-2">
            <button onClick={save} disabled={busy} className={`${cls.btn} ${cls.primary} h-9`}>{busy ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Save size={15} aria-hidden="true" />} Salvar modelo</button>
            <button onClick={() => setEdit(null)} className={`${cls.btn} ${cls.quiet} h-9`}>Cancelar</button>
          </div>
        </div>
      )}

      {view && (
        <div className={`${cls.card} p-4 grid gap-3`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className={cls.h2}>{view.name}</h2>
            <button onClick={() => setView(null)} className={`${cls.btn} ${cls.quiet}`}>Fechar</button>
          </div>
          <pre className="whitespace-pre-wrap text-[12px] text-ink-muted max-h-[60vh] overflow-y-auto bg-surface-2 rounded-lg p-3">{view.instructions || '(sem instruções em texto)'}</pre>
          {view.html && <p className={cls.help}>Tem página HTML de referência ({Math.round(view.html.length / 1024)} KB).</p>}
        </div>
      )}

      {KINDS.map(k => {
        const list = templates.filter(t => t.kind === k);
        if (!list.length) return null;
        return (
          <div key={k} className="grid gap-2">
            <h2 className={cls.h2}>{KIND_LABEL[k]}</h2>
            <div className={`${cls.card} divide-y divide-line`}>
              {list.map(t => (
                <div key={t.key} className="flex flex-wrap sm:flex-nowrap items-center gap-3 px-4 py-3">
                  {hasExample(t) && <div className="w-16 h-20 shrink-0 rounded-md overflow-hidden border border-line" aria-hidden="true"><Miniatura t={t} /></div>}
                  <div className="flex-1 min-w-[180px] sm:min-w-0">
                    <div className="text-[14px] font-medium text-ink">{t.builtIn ? '' : '★ '}{t.name}{t.hasHtml && <span className={`${cls.tag} bg-surface-3 text-ink-subtle ml-2`}>HTML</span>}</div>
                    <div className="text-xs text-ink-subtle">{t.description}</div>
                  </div>
                  {hasExample(t) && <button onClick={() => setExample(t)} className={`${cls.btn} bg-brand/15 text-brand-text hover:bg-brand/25`}><Eye size={15} aria-hidden="true" /> Ver exemplo</button>}
                  <button onClick={() => open(t.key, false)} className={`${cls.btn} ${cls.secondary}`}>Ver instruções</button>
                  {!t.builtIn && <>
                    <button onClick={() => open(t.key, true)} className={`${cls.btn} ${cls.secondary}`}>Editar</button>
                    <button onClick={() => remove(t.key, t.name)} aria-label={`Apagar ${t.name}`} className={`${cls.btn} ${cls.quiet} w-8 px-0 justify-center hover:text-neg`}><Trash2 size={15} aria-hidden="true" /></button>
                  </>}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
