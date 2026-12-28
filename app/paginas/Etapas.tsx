"use client";

import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, Link2, Loader2, RefreshCw, Sparkles, Undo2, Wand2 } from 'lucide-react';
import { SHARED_FIELDS, folderFromLink, folderSlug, fullTranscript, resolveLogo, resolveVsl, withDomain } from '@/lib/pages/funnel';
import { removeTrackers } from '@/lib/pages/html';
import { pending, withDecisions, type Decisions, type Rule } from '@/lib/pages/avoid';
import { Restricoes } from './Restricoes';
import { resolveImages } from '@/lib/pages/images';
import { withLegal } from '@/lib/pages/legal';
import { cls, ErrorBox, Field, Notice, post, Seg, Text, Area, usd } from './shared';
import { badFlow, FlowField, isPlayerOnly, modeFor, VSL_EMPTY, VslFields } from './Campos';
import { Headlines, HEADLINE_EMPTY } from './Headlines';
import { EscolhaModelo, JanelaExemplo } from './Exemplo';

const NAMES = ['Copy', 'Imagens', 'Dados da página', 'Página da VSL', 'Publicar'];

/** Onde a bridge está: cada etapa só abre depois da anterior. */
export function Etapas({ current, done, onGo }: { current: number; done: number[]; onGo?: (n: number) => void }) {
  return (
    <ol aria-label="Etapas" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
      {NAMES.map((name, i) => {
        const n = i + 1, ok = done.includes(n), on = current === n;
        const open = !!onGo && Array.from({ length: i }, (_, k) => k + 1).every(k => done.includes(k));
        return (
          <li key={name}>
            <button type="button" onClick={() => onGo?.(n)} disabled={!open && !on} aria-current={on ? 'step' : undefined}
              className={`w-full h-full flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left ${on ? 'border-brand bg-brand/10' : 'border-line'} ${open && !on ? 'hover:bg-surface-2' : ''} ${!open && !on ? 'opacity-60' : ''}`}>
              <span className={`h-6 w-6 shrink-0 rounded-full grid place-items-center text-xs font-semibold ${ok ? 'bg-pos/15 text-pos' : on ? 'bg-brand text-white' : 'bg-surface-3 text-ink-subtle'}`}>{ok ? <Check size={14} aria-label="Feita" /> : n}</span>
              <span className={`text-[13px] font-medium ${on ? 'text-ink' : 'text-ink-muted'}`}>{name}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** Quais etapas da bridge já estão feitas. */
export function stepsDone(page: any, vsl: any): number[] {
  const i = page.inputs || {};
  // Página anterior à etapa de imagens que já passou por ela: não volta atrás.
  return [i.copyOk && 1, (i.imagesOk ?? i.dataOk) && 2, i.dataOk && 3, (i.vslSkip || (vsl?.status === 'pronta' && vsl.html)) && 4, page.published_url && 5].filter(Boolean) as number[];
}

/** Prévia sem os scripts do Autometrics e da FlowTracking: abrir a prévia não pode virar visita. */
const previewHtml = (html: string, portal: string) => removeTrackers(resolveLogo(resolveVsl(html, '#'), portal), ['flowtracking']).replace(/<script\b[^>]*\/am\.js[^>]*>\s*<\/script\s*>/gi, '');

export function Previa({ html, portal, title = 'Prévia da página', inputs }: { html: string; portal: string; title?: string; inputs?: any }) {
  const [width, setWidth] = useState<'pc' | 'cel'>('pc');
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Seg label="Tamanho da prévia" value={width} onChange={setWidth} options={[{ key: 'pc', label: 'Computador' }, { key: 'cel', label: 'Celular' }]} />
        <span className={cls.help}>A prévia não conta como visita no rastreamento.</span>
      </div>
      <div className="rounded-xl border border-line bg-white overflow-hidden mx-auto w-full" style={{ maxWidth: width === 'cel' ? 400 : undefined }}>
        <iframe title={title} srcDoc={withLegal(previewHtml(html, portal), inputs)} sandbox="allow-scripts allow-popups" className="w-full h-[75vh] bg-white" />
      </div>
    </div>
  );
}

/** Pedir mudança na copy: ajuste de trechos, página inteira de novo, ou voltar à versão anterior. */
export function Ajuste({ page, prepare, reload }: { page: any; prepare?: () => Promise<boolean>; reload: () => Promise<any> }) {
  const [request, setRequest] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const old = !!page.inputs?.transcript && !fullTranscript(page.inputs.transcript);
  const run = async (action: 'revise' | 'rewrite' | 'undo') => {
    if (action === 'rewrite' && page.html && !confirm('Escrever a página inteira de novo? A versão atual fica guardada, e você pode voltar a ela.')) return;
    setBusy(action); setError('');
    if (!prepare || await prepare()) {
      const { ok, body } = await post({ action, id: page.id, request });
      if (!ok) setError(body.error || 'Não foi possível pedir a mudança.');
      else { if (action !== 'undo') setRequest(''); await reload(); }
    }
    setBusy('');
  };
  const icon = (a: string, I: any) => (busy === a ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <I size={15} aria-hidden="true" />);
  return (
    <div className={`${cls.card} p-4 grid gap-3`}>
      <Field label="Quer mudar alguma coisa na copy?" help="Ajustar troca só os trechos que você pedir. Escrever outra versão refaz a página inteira e custa mais.">
        <Area rows={3} value={request} onChange={setRequest} placeholder="Ex.: deixe a headline mais curta e fale do cansaço à tarde logo no primeiro parágrafo" />
      </Field>
      <div className="flex flex-wrap gap-2">
        {page.html && <button onClick={() => run('revise')} disabled={busy !== '' || request.trim().length < 4} className={`${cls.btn} ${cls.primary}`}>{icon('revise', Wand2)} Ajustar</button>}
        <button onClick={() => run('rewrite')} disabled={busy !== '' || old} title={old ? 'Esta página antiga não guardou a transcrição inteira.' : undefined} className={`${cls.btn} ${cls.secondary}`}>{icon('rewrite', RefreshCw)} Escrever outra versão</button>
        {page.inputs?.previous && <button onClick={() => run('undo')} disabled={busy !== ''} className={`${cls.btn} ${cls.secondary}`}>{icon('undo', Undo2)} Voltar à versão anterior</button>}
      </div>
      <ErrorBox text={error} />
    </div>
  );
}

/** Etapa 3: domínio, logo, link dos botões e rastreamento. Nada aqui chama a IA. */
export function EtapaDados({ page, vsl, prepare, reload, onDone }: { page: any; vsl: any; prepare: () => Promise<boolean>; reload: () => Promise<any>; onDone: () => void }) {
  const i = page.inputs || {};
  const [f, setF] = useState({ domain: i.domain || '', portal: i.portal || '', ctaUrl: i.ctaUrl || vsl?.published_url || '', flowScript: i.flowScript || '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof typeof f) => (v: string) => setF(cur => ({ ...cur, [k]: v }));
  const folder = page.folder || folderSlug(page.name);
  const [inFolder, inside] = folderFromLink(f.ctaUrl).split('/');
  const save = async () => {
    setBusy(true); setError('');
    if (await prepare()) {
      const { ok, body } = await post({ action: 'step', step: 'dados', id: page.id, ...f });
      if (!ok) setError(body.error || 'Não foi possível guardar.'); else { await reload(); onDone(); }
    }
    setBusy(false);
  };
  const missing = [!f.portal.trim() && 'o nome da logo', !f.ctaUrl.trim() && 'o link dos botões'].filter(Boolean);
  return (
    <div className={`${cls.card} p-4 grid gap-4`}>
      <div>
        <h2 className={cls.h2}>Domínio, logo, botões e rastreamento</h2>
        <p className={cls.help}>Entram na página já aprovada, sem mexer na copy e sem gastar com a IA.</p>
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Domínio" help="Preenche a logo e o link dos botões. Você pode mudar os dois."><Text value={f.domain} onChange={v => setF(cur => withDomain(cur, v, folder))} placeholder="Ex.: WholeSlimKitchen.com" /></Field>
        <Field label="Nome da logo *" help="Aparece no topo da bridge e da VSL, escrito exatamente assim."><Text value={f.portal} onChange={set('portal')} placeholder="Ex.: WholeSlimKitchen" /></Field>
        <Field label="Link dos botões *" wide help={inside ? `A bridge vai para a pasta /${inFolder}/ e a VSL fica dentro dela, em /${inFolder}/${inside}/.` : 'É o endereço da página da VSL. Para as duas ficarem juntas, use a pasta da bridge e depois a da VSL: /bridge/vsl/.'}><Text value={f.ctaUrl} onChange={set('ctaUrl')} placeholder="https://seudominio.com/bridge/vsl/" /></Field>
      </div>
      <FlowField value={f.flowScript} onChange={set('flowScript')} />
      <ErrorBox text={error} />
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={save} disabled={busy || missing.length > 0 || badFlow(f.flowScript)} className={`${cls.btn} ${cls.primary} h-10 px-5`}>{busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <ArrowRight size={16} aria-hidden="true" />} Guardar e ir para a VSL</button>
        {missing.length > 0 && <span className={cls.help}>Falta {missing.join(' e ')}.</span>}
      </div>
    </div>
  );
}

/** Etapa 4: escolher a página da VSL. Nova (a IA lê a bridge aprovada), uma que já existe, ou só o link. */
export function EtapaVsl({ page, rules, onRules, vsl, pages, templates, models, prepare, reload, onOpen, onDone }: {
  page: any; rules: Rule[]; onRules: () => Promise<any>; vsl: any; pages: any[]; templates: any[]; models: any[]; prepare: () => Promise<boolean>; reload: () => Promise<any>; onOpen: (id: string) => void; onDone: () => void;
}) {
  const DRAFT = `autometrics_vsl_${page.id}`;
  const [mode, setMode] = useState<'nova' | 'existente' | 'link'>(page.inputs?.vslSkip ? 'link' : 'nova');
  const [change, setChange] = useState(false);
  const [f, setF] = useState({ ...VSL_EMPTY, ...HEADLINE_EMPTY, template: 'vsl-video-comentarios', name: '', flowScript: page.inputs?.flowScript || '' });
  const [model, setModel] = useState(page.model || models[0]?.id);
  const [choice, setChoice] = useState('');
  const [viewing, setViewing] = useState<any>(null);
  // Começa com o que foi confirmado na bridge.
  const [decisions, setDecisions] = useState<Decisions>(page.inputs?.decisions || {});
  const waiting = pending(withDecisions(rules, decisions)).length > 0;
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { try { const s = JSON.parse(localStorage.getItem(DRAFT) || 'null'); if (s) setF(cur => ({ ...cur, ...s })); } catch { /* sem rascunho */ } }, [DRAFT]);
  const save = (patch: Partial<typeof f>) => setF(cur => { const next = { ...cur, ...patch }; try { localStorage.setItem(DRAFT, JSON.stringify(next)); } catch { /* cheio */ } return next; });
  const set = (k: string) => (v: string) => save({ [k]: v });
  const pick = (key: string) => save({ template: key, ...modeFor(key) });
  // Enquanto a IA escreve, esta etapa acompanha sozinha.
  useEffect(() => {
    if (vsl?.status !== 'gerando') return;
    const t = setInterval(reload, 6000);
    return () => clearInterval(t);
  }, [vsl?.status, reload]);

  const options = templates.filter(t => t.kind === 'vsl');
  const key = options.some(t => t.key === f.template) ? f.template : options[0]?.key || '';
  const ready = pages.filter(p => ['vsl', 'clone'].includes(p.kind) && p.status === 'pronta' && p.id !== page.id);
  const m = models.find(x => x.id === model);
  const tokens = ((options.find(t => t.key === key)?.size || 15000) + 9000 + 30000 + String(page.inputs?.transcript || '').length) / 3.6;

  const act = async (name: string, body: any, next: boolean) => {
    setBusy(name); setError('');
    if (await prepare()) {
      const r = await post(body);
      if (!r.ok) setError(r.body.error || 'Não foi possível continuar.');
      else if (r.body.links) setError('O HTML da bridge não tem a marca {{URL_DA_VSL}} nos botões. Volte à etapa Copy e peça outra versão, ou coloque a marca na parte HTML.');
      else { setChange(false); await reload(); if (next) onDone(); }
    }
    setBusy('');
  };
  const i = page.inputs || {};
  const shared: any = { ...Object.fromEntries([...SHARED_FIELDS, 'transcript', 'comments'].map(k => [k, i[k] || ''])), decisions };
  const create = () => {
    const { template: _t, name, ...fields } = f;
    return act('nova', { action: 'generate', template: key, model, inputs: { ...shared, ...fields, ctaMode: isPlayerOnly(key) ? 'A' : f.ctaMode, name: name.trim() || `${page.name} · VSL`, bridgePageId: page.id, vslFolder: folderFromLink(i.ctaUrl) } }, false);
  };

  if (vsl && !change && vsl.status !== 'erro') return (
    <div className="grid gap-4">
      <div className={`${cls.card} p-4 grid gap-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0"><h2 className={cls.h2}>{vsl.name}</h2><p className={cls.help}>{vsl.status === 'gerando' ? 'A IA está lendo a bridge aprovada e escrevendo esta página. Leva de 1 a 4 minutos.' : 'Confira o título, o vídeo e os comentários. Depois siga para a publicação.'}</p></div>
          {vsl.status === 'gerando' && <Loader2 className="animate-spin text-ink-subtle" aria-label="IA escrevendo" />}
        </div>
        {vsl.status === 'pronta' && <div className="flex flex-wrap gap-2">
          <button onClick={onDone} className={`${cls.btn} ${cls.primary} h-10 px-5`}><ArrowRight size={16} aria-hidden="true" /> Tudo certo, ir para publicar</button>
          <button onClick={() => onOpen(vsl.id)} className={`${cls.btn} ${cls.secondary} h-10`}>Abrir para editar</button>
          <button onClick={() => setChange(true)} className={`${cls.btn} ${cls.quiet} h-10`}>Trocar a página da VSL</button>
        </div>}
        {vsl.notes && vsl.status === 'pronta' && <details><summary className="text-[13px] font-medium text-ink cursor-pointer">Notas da IA</summary><pre className="mt-2 whitespace-pre-wrap text-[13px] text-ink-muted font-sans leading-relaxed">{vsl.notes}</pre></details>}
      </div>
      {vsl.status === 'pronta' && <>
        <Previa html={resolveImages(vsl.html, vsl.inputs?.images)} portal={vsl.inputs?.portal || ''} title="Prévia da VSL" inputs={vsl.inputs} />
        {vsl.model && <Ajuste page={vsl} reload={reload} />}
      </>}
    </div>
  );

  return (
    <div className="grid gap-4">
      {vsl?.status === 'erro' && <Notice tone="warn">{vsl.notes}</Notice>}
      <div className={`${cls.card} p-4 grid gap-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className={cls.h2}>Qual página da VSL esta bridge vai abrir?</h2>
          {change && <button onClick={() => setChange(false)} className={`${cls.btn} ${cls.quiet}`}>Manter a atual</button>}
        </div>
        <div className="flex"><Seg label="Página da VSL" value={mode} onChange={setMode} options={[{ key: 'nova', label: 'Criar agora' }, { key: 'existente', label: 'Usar uma já criada' }, { key: 'link', label: 'Só o link' }]} /></div>
        {mode === 'nova' && <>
          <p className={cls.help}>A IA lê a bridge aprovada e continua a mesma copy, com as mesmas cores. Você não precisa repetir nada.</p>
          <div className="grid gap-1.5 min-w-0">
            <span className={cls.label}>Modelo da página da VSL</span>
            <EscolhaModelo options={options} value={key} onPick={pick} onView={setViewing} variant={f.ctaMode} />
          </div>
        </>}
        {mode === 'existente' && <>
          <Field label="Página da VSL">
            <select value={choice} onChange={e => setChoice(e.target.value)} className={`${cls.input} h-10 w-full`}>
              <option value="">{ready.length ? 'Escolha a página' : 'Nenhuma página da VSL pronta'}</option>
              {ready.map(p => <option key={p.id} value={p.id}>{p.name}{p.kind === 'clone' ? ' (clone)' : ''}</option>)}
            </select>
          </Field>
          <button onClick={() => act('existente', { action: 'link', id: page.id, vslId: choice }, false)} disabled={!choice || busy !== ''} className={`${cls.btn} ${cls.primary} h-10 px-5 w-fit`}>{busy === 'existente' ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Link2 size={16} aria-hidden="true" />} Ligar esta VSL</button>
        </>}
        {mode === 'link' && <>
          <p className="text-[13px] text-ink-muted">Os botões abrem <strong className="text-ink break-all">{page.inputs?.ctaUrl || 'o link da etapa anterior'}</strong>. Use quando a página da VSL já está no ar fora do Autometrics.</p>
          <button onClick={() => act('link', { action: 'step', step: 'vsl', id: page.id }, true)} disabled={busy !== ''} className={`${cls.btn} ${cls.primary} h-10 px-5 w-fit`}>{busy === 'link' ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <ArrowRight size={16} aria-hidden="true" />} Seguir só com o link</button>
        </>}
      </div>

      {mode === 'nova' && (
        <div className={`${cls.card} p-4 grid gap-4`}>
          <h2 className={cls.h2}>Vídeo</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <VslFields f={f} set={set} playerOnly={isPlayerOnly(key)} />
            <Field label="Nome da página (só para você)"><Text value={f.name} onChange={set('name')} placeholder={`${page.name} · VSL`} /></Field>
            <Field label="IA que escreve" help={m?.price ? `Custo estimado: ${usd((tokens * m.price.input + 12000 * m.price.output) / 1e6)}` : ''}>
              <select value={model} onChange={e => setModel(e.target.value)} className={`${cls.input} h-10 w-full`}>{models.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
            </Field>
          </div>
          <details>
            <summary className="text-[13px] font-medium text-ink cursor-pointer">Rastreamento da VSL{f.flowScript.trim() ? ' (o mesmo script da bridge)' : ''}</summary>
            <div className="grid gap-3 mt-3"><FlowField value={f.flowScript} onChange={set('flowScript')} /></div>
          </details>
        </div>
      )}
      {mode === 'nova' && <>
        <Restricoes rules={rules} decisions={decisions} onDecide={d => setDecisions(cur => ({ ...cur, ...d }))} onRules={onRules} places={[{ label: 'na transcrição', text: page.inputs?.transcript || '' }]} help="Vem com o que você confirmou na bridge. Mude aqui se a página da VSL for diferente." />
        <Headlines kind="vsl" title="Headline e subheadline da VSL" lang={shared.lang || 'en'} models={models} defaultModel={model} inputs={{ ...shared, bridgePageId: page.id }} storageKey={`autometrics_headlines_${page.id}`}
          value={{ headline: f.headline, subheadline: f.subheadline, headlinePt: f.headlinePt, subheadlinePt: f.subheadlinePt, headlineLang: f.headlineLang }} onChange={save} />
        <div className={`${cls.card} p-4`}>
          <div className="flex flex-wrap items-center gap-3">
            <button onClick={create} disabled={busy !== '' || waiting || !f.vturb.trim() || !key || badFlow(f.flowScript)} className={`${cls.btn} ${cls.primary} h-10 px-5`}>{busy === 'nova' ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Sparkles size={16} aria-hidden="true" />} Criar a página da VSL</button>
            {waiting && <span className={cls.help}>Falta confirmar as restrições.</span>}
            {!f.vturb.trim() && <span className={cls.help}>Falta o código da VTurb.</span>}
          </div>
        </div>
      </>}
      <ErrorBox text={error} />
      {viewing && <JanelaExemplo key={viewing.key} t={viewing} initial={f.ctaMode} onClose={() => setViewing(null)} onUse={v => { save({ template: viewing.key, ...modeFor(viewing.key), ...(viewing.key === 'vsl-page-creator' && v ? { ctaMode: v } : {}) }); setViewing(null); }} />}
    </div>
  );
}
