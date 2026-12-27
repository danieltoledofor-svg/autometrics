"use client";

import React, { useState } from 'react';
import { Loader2, Search, Undo2, Wand2 } from 'lucide-react';
import { visibleText, type Rule } from '@/lib/pages/avoid';
import { Restricoes } from './Restricoes';
import { Area, cls, ErrorBox, Field, Notice, post, usd, when } from './shared';

const LEVEL: Record<string, { label: string; cls: string }> = {
  alta: { label: 'Grave', cls: 'bg-neg/10 text-neg' },
  media: { label: 'Médio', cls: 'bg-warn/10 text-warn' },
  baixa: { label: 'Leve', cls: 'bg-surface-3 text-ink-subtle' },
};
const STATUS: Record<string, { label: string; cls: string }> = {
  feito: { label: 'Corrigido', cls: 'bg-pos/10 text-pos' },
  parte: { label: 'Corrigido em parte', cls: 'bg-warn/10 text-warn' },
  nao: { label: 'Não foi aplicado', cls: 'bg-neg/10 text-neg' },
};

/** Auditar a copy e corrigir ali mesmo: marcar os pontos, mudar a correção e mandar a IA aplicar na página. */
export function Auditoria({ page, html, models, rules, onRules, prepare, reload, onPreview }: { page: any; html: string; models: any[]; rules: Rule[]; onRules: () => Promise<any>; prepare: () => Promise<boolean>; reload: () => Promise<any>; onPreview: () => void }) {
  const audit = page.inputs?.audit;
  const [auditModel, setAuditModel] = useState(audit?.model || 'google/gemini-3.8-flash');
  const [fixModel, setFixModel] = useState(models.some(m => m.id === page.model) ? page.model : models[0]?.id);
  // Só o que o usuário mexeu; o resto vem da auditoria guardada.
  const [off, setOff] = useState<Record<string, boolean>>({});
  const [text, setText] = useState<Record<string, string>>({});
  const [extra, setExtra] = useState('');

  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const points: any[] = audit?.pontos || [];
  const marked = (p: any) => off[p.id] ?? (p.status !== 'feito');
  const value = (p: any) => text[p.id] ?? p.correcao;
  const chosen = points.filter(p => marked(p) && value(p).trim());
  const allOn = points.length > 0 && points.every(marked);

  const act = async (name: string, body: any, after?: () => void) => {
    setBusy(name); setError('');
    if (await prepare()) {
      const r = await post({ id: page.id, ...body });
      if (!r.ok) setError(r.body.error || 'Não deu certo. Tente de novo.'); else after?.();
      await reload();
    }
    setBusy('');
  };
  const run = () => {
    if (points.some(p => text[p.id] !== undefined && p.status !== 'feito') && !confirm('Auditar de novo? As correções que você mudou aqui e ainda não aplicou serão perdidas.')) return;
    act('audit', { action: 'audit', model: auditModel }, () => { setOff({}); setText({}); });
  };
  const fix = () => act('fix', { action: 'fix', model: fixModel, request: extra, points: chosen.map(p => ({ id: p.id, correcao: value(p) })) }, () => { setOff({}); setText({}); setExtra(''); });
  const spin = <Loader2 size={15} className="animate-spin" aria-hidden="true" />;

  return (
    <div className="grid gap-4">
      <Restricoes rules={rules} decisions={page.inputs?.decisions || {}} onRules={onRules} busy={busy !== ''} places={[{ label: 'na página', text: visibleText(html) }, { label: 'na transcrição', text: page.inputs?.transcript || '' }]}
        onDecide={d => act('decide', { action: 'rules_decide', decisions: d })} help="O que estiver em “Não citar” e aparecer na página vira um ponto grave na auditoria. Mudou uma decisão? Audite de novo." />
      <div className={`${cls.card} p-4 grid gap-3`}>
        <p className={cls.help}>A IA lê a copy, a transcrição e o cluster, dá a nota e separa os erros em pontos. Depois você escolhe o que corrigir aqui mesmo.</p>
        <div className="flex flex-wrap items-center gap-2">
          <select value={auditModel} onChange={e => setAuditModel(e.target.value)} className={`${cls.input} h-9`} aria-label="IA da auditoria">
            {models.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
          <button onClick={run} disabled={busy !== ''} className={`${cls.btn} ${audit ? cls.secondary : cls.primary} h-9`}>{busy === 'audit' ? spin : <Search size={15} aria-hidden="true" />} {audit ? 'Auditar de novo' : 'Auditar copy'}</button>
          {busy === 'audit' && <span className={cls.help}>Leva até 2 minutos.</span>}
          {audit && busy !== 'audit' && <span className={cls.help}>{audit.model} · {usd(audit.cost)} · {when(audit.at)}</span>}
        </div>
        {audit && (audit.nota !== null || audit.resumo) && (
          <div className="flex items-start gap-4 border-t border-line pt-3">
            {audit.nota !== null && <div className="shrink-0"><span className="text-[26px] font-semibold text-ink tabular-nums">{Number(audit.nota).toLocaleString('pt-BR')}</span><span className="text-[13px] text-ink-subtle"> / 10</span></div>}
            <p className="text-[13px] text-ink-muted leading-relaxed">{audit.resumo}</p>
          </div>
        )}
        {audit?.texto && <pre className="whitespace-pre-wrap text-[13px] text-ink-muted font-sans leading-relaxed">{audit.texto}</pre>}
      </div>

      {audit?.last && (audit.last.error
        ? <Notice tone="warn">{audit.last.error}</Notice>
        : <Notice tone="ok"><span className="whitespace-pre-wrap">{audit.last.text}</span><span className="flex flex-wrap items-center gap-2 mt-2">
          <button onClick={onPreview} className={`${cls.btn} ${cls.secondary}`}>Ver na prévia</button>
          {page.inputs?.previous && <button onClick={() => act('undo', { action: 'undo' })} disabled={busy !== ''} className={`${cls.btn} ${cls.secondary}`}>{busy === 'undo' ? spin : <Undo2 size={15} aria-hidden="true" />} Desfazer a correção</button>}
          <span>{usd(audit.last.cost)}</span>
        </span></Notice>)}

      {audit && (
        <div className={`${cls.card} p-4 grid gap-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className={cls.h2}>Corrigir a copy</h2>
              <p className={cls.help}>{points.length ? 'Marque os pontos que quer corrigir. Você pode mudar o texto da correção antes de aplicar.' : 'Escreva embaixo o que corrigir na página.'}</p>
            </div>
            {points.length > 0 && <label className="flex items-center gap-2 text-[13px] text-ink-muted"><input type="checkbox" checked={allOn} onChange={() => setOff(Object.fromEntries(points.map(p => [p.id, !allOn])))} /> Todos</label>}
          </div>

          {points.map(p => {
            const on = marked(p), level = LEVEL[p.gravidade] || LEVEL.media, st = STATUS[p.status];
            return (
              <div key={p.id} className={`rounded-lg border p-3 grid gap-2.5 ${on ? 'border-brand' : 'border-line'}`}>
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input type="checkbox" checked={on} onChange={e => setOff({ ...off, [p.id]: e.target.checked })} className="mt-1" />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2"><span className="text-[14px] font-medium text-ink">{p.titulo}</span><span className={`${cls.tag} ${level.cls}`}>{level.label}</span>{st && <span className={`${cls.tag} ${st.cls}`}>{st.label}</span>}</span>
                    {p.secao && <span className={`${cls.help} block`}>{p.secao}</span>}
                    <span className="block text-[13px] text-ink-muted mt-1 leading-relaxed">{p.problema}</span>
                  </span>
                </label>
                {p.trecho && <blockquote className="border-l-2 border-line-strong pl-3 ml-6 text-[13px] text-ink-subtle leading-relaxed">{p.trecho}</blockquote>}
                {on && <div className="ml-6 grid gap-1.5">
                  <Field label="Correção que vai para a página">
                    <textarea value={value(p)} onChange={e => setText({ ...text, [p.id]: e.target.value })} rows={Math.min(8, Math.max(2, Math.ceil(value(p).length / 85)))}
                      className="px-3 py-2 rounded-lg bg-surface-1 border border-line-strong text-[13px] text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand w-full leading-relaxed" />
                  </Field>
                  {p.correcaoPt && <p className={cls.help}>{value(p) === p.correcao ? 'Em português: ' : 'Sugestão original em português: '}{p.correcaoPt}</p>}
                </div>}
              </div>
            );
          })}

          <Field label="Outra coisa para corrigir (opcional)" help="Escreva em português. A IA aplica no idioma da página.">
            <Area rows={3} value={extra} onChange={setExtra} placeholder="Ex.: tire a palavra “mechanism” e deixe o botão mais direto" />
          </Field>
          {audit.ganchos?.length > 0 && (
            <details>
              <summary className="text-[13px] font-medium text-ink cursor-pointer">Outras aberturas sugeridas</summary>
              <div className="grid gap-2 mt-2">
                {audit.ganchos.map((g: any, i: number) => (
                  <div key={i} className="rounded-lg border border-line p-3 flex flex-wrap sm:flex-nowrap items-start gap-3">
                    <div className="flex-1 min-w-0 text-[13px] text-ink-muted"><span className={cls.help}>{g.tipo}</span><p className="text-ink">{g.texto}</p>{g.pt && <p className={cls.help}>{g.pt}</p>}</div>
                    <button onClick={() => setExtra(cur => `${cur ? `${cur}\n` : ''}Troque a headline por: ${g.texto}`)} className={`${cls.btn} ${cls.secondary}`}>Usar como headline</button>
                  </div>
                ))}
              </div>
            </details>
          )}
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <button onClick={fix} disabled={busy !== '' || (!chosen.length && extra.trim().length < 4)} className={`${cls.btn} ${cls.primary} h-10 px-5`}>{busy === 'fix' ? spin : <Wand2 size={16} aria-hidden="true" />} {chosen.length ? `Corrigir ${chosen.length} ${chosen.length === 1 ? 'ponto' : 'pontos'} na página` : 'Corrigir na página'}</button>
            <select value={fixModel} onChange={e => setFixModel(e.target.value)} className={`${cls.input} h-10`} aria-label="IA que corrige">
              {models.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
            <span className={cls.help}>Só os trechos marcados mudam. Dá para desfazer.</span>
          </div>
        </div>
      )}
      <ErrorBox text={error} />
    </div>
  );
}
