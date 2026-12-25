"use client";

import React, { useEffect, useState } from 'react';
import { Check, Languages, Loader2, Sparkles } from 'lucide-react';
import { cls, Area, ErrorBox, Field, Notice, post, Text, usd } from './shared';

export const LANG_LABEL: Record<string, string> = { en: 'inglês', pt: 'português', es: 'espanhol', fr: 'francês', de: 'alemão', it: 'italiano' };

export interface Chosen { headline: string; subheadline: string; headlinePt: string; subheadlinePt: string; headlineLang: string }
export const HEADLINE_EMPTY: Chosen = { headline: '', subheadline: '', headlinePt: '', subheadlinePt: '', headlineLang: '' };

interface Option { angle: string; headline: string; sub: string; headlinePt: string; subPt: string }
interface Round { lang: string; model: string; options: Option[] }

/**
 * 5 headlines com subheadline para escolher, cada uma com a tradução embaixo.
 * A escolhida pode ser corrigida no idioma da página ou em português; o outro
 * lado acompanha pelo botão de tradução. As rodadas anteriores ficam na lista.
 */
export function Headlines({ kind, title, lang, models, defaultModel, inputs, value, onChange, storageKey, blocked }: {
  kind: 'bridge' | 'vsl' | 'advertorial'; title: string; lang: string; models: any[]; defaultModel: string; inputs: any;
  value: Chosen; onChange: (v: Chosen) => void; storageKey: string; blocked?: string;
}) {
  const [rounds, setRounds] = useState<Round[]>([]);
  const [model, setModel] = useState('');
  const [request, setRequest] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [cost, setCost] = useState(0);
  const [synced, setSynced] = useState<Chosen | null>(null);
  useEffect(() => { try { setRounds(JSON.parse(localStorage.getItem(storageKey) || '[]')); } catch { setRounds([]); } }, [storageKey]);

  const using = model || defaultModel;
  const shown = rounds.filter(r => r.lang === lang);
  const foreign = lang !== 'pt';
  const label = LANG_LABEL[lang] || lang;
  const nameOf = (id: string) => models.find(m => m.id === id)?.label || id;

  const create = async () => {
    setBusy('new'); setError('');
    const avoid = shown.flatMap(r => r.options.map(o => o.headline)).slice(0, 30);
    const { ok, body } = await post({ action: 'headlines', kind, model: using, request, avoid, inputs });
    setBusy('');
    if (!ok) { setError(body.error || 'Não foi possível criar as opções.'); return; }
    const next = [{ lang, model: body.model, options: body.options }, ...rounds].slice(0, 8);
    setRounds(next); setCost(c => c + (body.cost || 0));
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* cheio */ }
  };
  const choose = (o: Option) => {
    const v = { headline: o.headline, subheadline: o.sub, headlinePt: o.headlinePt, subheadlinePt: o.subPt, headlineLang: lang };
    setSynced(v); onChange(v);
  };
  const translate = async (to: 'pt' | 'page') => {
    setBusy(to); setError('');
    const from = to === 'pt' ? { headline: value.headline, sub: value.subheadline } : { headline: value.headlinePt, sub: value.subheadlinePt };
    const { ok, body } = await post({ action: 'translate_headline', model: using, lang: to === 'pt' ? 'pt' : lang, ...from });
    setBusy('');
    if (!ok) { setError(body.error || 'Não foi possível traduzir.'); return; }
    setCost(c => c + (body.cost || 0));
    const v = to === 'pt' ? { ...value, headlinePt: body.headline, subheadlinePt: body.sub } : { ...value, headline: body.headline, subheadline: body.sub, headlineLang: lang };
    setSynced(v); onChange(v);
  };
  const edit = (k: keyof Chosen) => (v: string) => { if (!synced) setSynced(value); onChange({ ...value, [k]: v, headlineLang: value.headlineLang || lang }); };
  const changed = (a: keyof Chosen, b: keyof Chosen) => !!synced && (synced[a] !== value[a] || synced[b] !== value[b]);
  const pageChanged = changed('headline', 'subheadline');
  const ptChanged = changed('headlinePt', 'subheadlinePt');
  const spin = (k: string, I: any) => (busy === k ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <I size={15} aria-hidden="true" />);

  return (
    <div className={`${cls.card} p-4 grid gap-4`}>
      <div>
        <h2 className={cls.h2}>{title}</h2>
        <p className={cls.help}>A IA cria 5 opções em {label}{foreign ? ', cada uma com a tradução em português embaixo' : ''}. Escolha uma, corrija se quiser, e ela vai para a página exatamente assim.</p>
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="IA que cria as headlines">
          <select value={using} onChange={e => setModel(e.target.value)} className={`${cls.input} h-10 w-full`}>{models.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}</select>
        </Field>
        <Field label="O que você quer nelas? (opcional)"><Text value={request} onChange={setRequest} placeholder="Ex.: mais curtas e com foco na rotina da manhã" /></Field>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={create} disabled={busy !== '' || !!blocked} className={`${cls.btn} ${shown.length ? cls.secondary : cls.primary} h-10 px-5`}>{spin('new', Sparkles)} {shown.length ? 'Criar mais 5 opções' : 'Criar 5 headlines'}</button>
        <span className={cls.help}>{busy === 'new' ? 'Criando… leva até 1 minuto.' : blocked || (cost ? `Gasto nas headlines: ${usd(cost)}` : '')}</span>
      </div>
      <ErrorBox text={error} />

      {shown.map((r, i) => (
        <div key={rounds.length - rounds.indexOf(r)} className="grid gap-2">
          <span className="text-xs text-ink-subtle">{i === 0 ? 'Opções' : 'Opções anteriores'} · {nameOf(r.model)}</span>
          <div role="group" aria-label={i === 0 ? 'Opções de headline' : 'Opções anteriores de headline'} className="grid gap-2">
            {r.options.map((o, k) => {
              const on = value.headline === o.headline && value.subheadline === o.sub;
              return (
                <button type="button" key={k} onClick={() => choose(o)} aria-pressed={on} className={`text-left rounded-lg border px-4 py-3 grid gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${on ? 'border-brand ring-1 ring-brand bg-brand/10' : 'border-line-strong hover:bg-surface-2'}`}>
                  <span className="flex items-center justify-between gap-2"><span className={`${cls.tag} bg-surface-3 text-ink-muted`}>{k + 1} · {o.angle}</span>{on && <span className="text-xs font-medium text-brand-text inline-flex items-center gap-1"><Check size={13} aria-hidden="true" /> Escolhida</span>}</span>
                  <span lang={lang} className="text-[16px] font-semibold text-ink leading-snug">{o.headline}</span>
                  <span lang={lang} className="text-[14px] text-ink-muted leading-snug">{o.sub}</span>
                  {foreign && <span lang="pt-BR" className="mt-1.5 pt-2 border-t border-line grid gap-0.5 text-[13px] text-ink-subtle"><span><strong className="font-medium">Em português:</strong> {o.headlinePt}</span><span>{o.subPt}</span></span>}
                </button>
              );
            })}
          </div>
        </div>
      ))}

      <div className="grid gap-3 border-t border-line pt-4">
        <h3 className="text-[14px] font-medium text-ink">Headline que vai para a página</h3>
        {value.headline && value.headlineLang && value.headlineLang !== lang && <Notice tone="warn">Esta headline está em {LANG_LABEL[value.headlineLang] || value.headlineLang}, e a página agora é em {label}. Crie novas opções ou corrija o texto.</Notice>}
        <div className={`grid gap-4 ${foreign ? 'sm:grid-cols-2' : ''}`}>
          <div className="grid gap-3 content-start">
            <Field label={`Headline em ${label}`}><Area rows={3} value={value.headline} onChange={edit('headline')} placeholder="Escolha uma opção ou escreva a sua. Em branco, a IA decide." /></Field>
            <Field label={`Subheadline em ${label}`}><Area rows={3} value={value.subheadline} onChange={edit('subheadline')} /></Field>
            {foreign && <button type="button" onClick={() => translate('pt')} disabled={busy !== '' || !value.headline.trim()} className={`${cls.btn} ${pageChanged ? cls.primary : cls.secondary} w-fit`}>{spin('pt', Languages)} Atualizar o português</button>}
          </div>
          {foreign && <div className="grid gap-3 content-start">
            <Field label="Headline em português (só para você)"><Area rows={3} value={value.headlinePt} onChange={edit('headlinePt')} /></Field>
            <Field label="Subheadline em português (só para você)"><Area rows={3} value={value.subheadlinePt} onChange={edit('subheadlinePt')} /></Field>
            <button type="button" onClick={() => translate('page')} disabled={busy !== '' || !value.headlinePt.trim()} className={`${cls.btn} ${ptChanged ? cls.primary : cls.secondary} w-fit`}>{spin('page', Languages)} Passar a correção para o {label}</button>
          </div>}
        </div>
        {foreign && ptChanged && !pageChanged && <Notice tone="warn">Você mudou o português. A página usa o texto em {label}: clique em <strong>Passar a correção para o {label}</strong>.</Notice>}
      </div>
    </div>
  );
}
