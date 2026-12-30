"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Plus, Sparkles } from 'lucide-react';
import { SHARED_FIELDS, defaultVslLink, fullComments, fullTranscript, withDomain } from '@/lib/pages/funnel';
import { pending, withDecisions, type Decisions } from '@/lib/pages/avoid';
import { Restricoes } from './Restricoes';
import { api, cls, ErrorBox, Seg, post, usd, Field, Text, Area, FileText, Notice } from './shared';
import { badFlow, FlowField, isPlayerOnly, modeFor, VSL_EMPTY, VslFields } from './Campos';
import { Headlines, HEADLINE_EMPTY } from './Headlines';
import { EscolhaModelo, JanelaExemplo } from './Exemplo';
import { Etapas } from './Etapas';
import { Transcricao } from './Transcricao';
import { Nicho } from './Nicho';
import { Tendencias } from './Tendencias';
import { applyReading, loadReading, VSL_BLANK, VSL_FIELDS, type VslKey, type VslValues } from '@/lib/pages/reading';
import { call, CampoVsl, Leitura, type SavedReading } from './Leitura';

type Kind = 'bridge' | 'vsl' | 'advertorial';
const DRAFT = 'autometrics_paginas_rascunho';
const HEADLINES = 'autometrics_headlines_';

const EMPTY = {
  name: '', lang: 'en', domain: '', portal: '', audience: 'Estados Unidos, 45+',
  ...VSL_BLANK, keywords: '', transcript: '', transcriptId: '', researchId: '', trendId: '', comments: '', notes: '',
  ctaUrl: '', bridgePageId: '', vslPageId: '', otoUrl: '', expert: '', flowScript: '', ...VSL_EMPTY, ...HEADLINE_EMPTY,
};

/**
 * Criador de páginas com IA. A copy segue a skill Master Copywriter (cluster
 * dor + solução e ganchos) e a estrutura do modelo escolhido.
 *
 * Bridge: aqui é só a etapa 1, a copy. Domínio, logo, link, rastreamento e a
 * página da VSL vêm depois, na própria página, com a copy já aprovada.
 */
export function Criar({ meta, start, onCreated, onSettings, onRules }: { meta: any; onRules: () => Promise<any>; start?: { kind: 'bridge' | 'vsl'; from: string } | null; onCreated: (id: string) => void; onSettings: () => void }) {
  const [kind, setKind] = useState<Kind>('bridge');
  const [template, setTemplate] = useState('');
  const [model, setModel] = useState('x-ai/grok-4.7');
  const [f, setF] = useState<typeof EMPTY>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [viewing, setViewing] = useState<any>(null);
  const [inherited, setInherited] = useState('');
  const [round, setRound] = useState(0);
  // Confirmadas a cada página: não vão para o rascunho.
  const [decisions, setDecisions] = useState<Decisions>({});
  const waiting = pending(withDecisions(meta?.rules || [], decisions));

  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;   // uma vez só: reler por cima apagaria o que já foi digitado
    opened.current = true;
    try {
      const s = JSON.parse(localStorage.getItem(DRAFT) || '{}');
      if (s.f) setF({ ...EMPTY, ...s.f });
      if (!start && ['bridge', 'vsl', 'advertorial'].includes(s.kind)) setKind(s.kind);
      if (s.model) setModel(s.model);
    } catch { /* sem rascunho */ }
    if (start) { setKind(start.kind); inherit(start.from, start.kind); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    try { localStorage.setItem(DRAFT, JSON.stringify({ f: { ...f, transcript: f.transcript.slice(0, 100000) }, kind, model })); } catch { /* cheio */ }
  }, [f, kind, model]);

  const options = useMemo(() => (meta?.templates || []).filter((t: any) => t.kind === kind), [meta, kind]);
  useEffect(() => { if (!options.some((t: any) => t.key === template)) setTemplate(options[0]?.key || ''); }, [options, template]);
  const chosen = options.find((t: any) => t.key === template);
  const bridges = (meta?.pages || []).filter((p: any) => ['bridge', 'clone'].includes(p.kind) && p.status === 'pronta');
  const target = kind === 'bridge' && f.vslPageId ? (meta?.pages || []).find((p: any) => p.id === f.vslPageId) : null;
  const playerOnly = isPlayerOnly(template);
  const set = (k: keyof typeof EMPTY) => (v: string) => setF(cur => ({ ...cur, [k]: v }));
  const setDomain = (v: string) => setF(cur => withDomain(cur, v));
  const pick = (key: string) => { setTemplate(key); setF(cur => ({ ...cur, ...modeFor(key) })); };

  // Só há o que recomeçar quando algo foi preenchido (o modo do botão muda sozinho com o modelo).
  const filled = (Object.keys(EMPTY) as (keyof typeof EMPTY)[]).some(k => k !== 'ctaMode' && f[k] !== EMPTY[k]) || Object.keys(decisions).length > 0;
  // A leitura é da VSL (transcriptId). Mexer no texto desliga: a próxima leitura guarda o texto novo.
  const [reading, setReading] = useState<SavedReading | null>(null);
  const [kept, setKept] = useState<VslKey[]>([]);
  const now = useRef({ f, reading });
  now.current = { f, reading };
  const shown = reading && reading.id === f.transcriptId ? reading : null;
  const typed = (v: string) => { setKept([]); setF(cur => ({ ...cur, transcript: v, transcriptId: '' })); };
  /** Troca a VSL do formulário: entra a leitura nova e sai o que veio da anterior. */
  const fill = (id: string, next: SavedReading | null, more: Partial<typeof EMPTY> = {}, force: VslKey[] = []) => {
    const { f: cur, reading: last } = now.current;
    const r = applyReading(cur as VslValues, next?.fields || VSL_BLANK, last?.fields || null, force);
    setF(c => ({ ...c, ...more, ...r.values, transcriptId: id }));
    setKept(r.kept); setReading(next);
  };
  const fromVideo = (text: string, item: any) => fill(item.id, item.analysis ? { ...loadReading(item.analysis), id: item.id, name: item.name } : null, { transcript: text });
  const read = async (): Promise<string> => {
    const asked = session.current, { transcript, transcriptId, keywords } = f;
    const { ok, body } = await call({ action: 'analyze', id: transcriptId, text: transcript, keywords });
    if (asked !== session.current) return '';
    if (!ok) return body.error || 'Não foi possível ler a VSL. Tente de novo.';
    if (now.current.f.transcript !== transcript) return 'A transcrição mudou durante a leitura, então os campos não foram preenchidos. Peça a leitura de novo.';
    fill(body.id, { ...loadReading(body.analysis), id: body.id, name: body.name });
    return '';
  };
  // Rascunho ou página ligada: traz a leitura guardada, sem mexer nos campos.
  useEffect(() => {
    const id = f.transcriptId;
    if (!id || reading?.id === id) return;
    let live = true;
    api(`/api/pages/transcribe?id=${id}`).then(({ ok, body }) => { if (live && ok && body.item?.analysis) setReading({ ...loadReading(body.item.analysis), id, name: body.item.name }); }).catch(() => { /* a leitura pode ser pedida de novo */ });
    return () => { live = false; };
  }, [f.transcriptId, reading?.id]);

  const session = useRef(0);   // muda a cada nova criação: resposta pedida antes não cai no formulário novo
  const restart = () => {
    if (!confirm('Começar uma nova criação? O formulário fica em branco: transcrição, cluster, produto e headlines saem daqui. As páginas já criadas e os vídeos já transcritos continuam guardados.')) return;
    session.current++;
    setF(EMPTY); setReading(null); setKept([]); setDecisions({}); setInherited(''); setError(''); setTemplate(''); setRound(r => r + 1);
    try { ['bridge', 'vsl', 'advertorial'].forEach(k => localStorage.removeItem(HEADLINES + k)); } catch { /* ok */ }
    window.scrollTo({ top: 0 });
  };

  /** Página ligada: o que já foi informado nela preenche este formulário. */
  async function inherit(id: string, to: 'bridge' | 'vsl') {
    setInherited('');
    const link = to === 'vsl' ? { bridgePageId: id } : { vslPageId: id };
    setF(cur => ({ ...cur, ...link }));
    if (!id) return;
    const asked = session.current;
    const { ok, body } = await api(`/api/pages?id=${id}`);
    if (asked !== session.current) return;
    if (!ok) { setError(body.error || 'Não foi possível ler a página ligada.'); return; }
    const { name, inputs } = body.page;
    if (!inputs?.niche) { setInherited(`"${name}" não guarda os dados do formulário (página clonada). A IA ainda lê o texto e as cores dela; preencha os campos abaixo.`); return; }
    const transcript = fullTranscript(inputs.transcript);
    const patch: any = Object.fromEntries(SHARED_FIELDS.map(k => [k, inputs[k] || EMPTY[k]]));
    if (transcript) patch.transcript = transcript;
    patch.comments = fullComments(inputs.comments);
    if (to === 'bridge') patch.ctaUrl = body.page.published_url || defaultVslLink(patch.domain);
    setF(cur => ({ ...cur, ...patch, ...link }));
    setInherited(`Dados preenchidos a partir de "${name}".${transcript ? '' : ' A transcrição não estava guardada nela: confira o campo da transcrição.'}`);
  }

  // Custo estimado: prompt (modelo + skills + formulário) e ~12 mil tokens de página.
  const m = meta?.models?.find((x: any) => x.id === model);
  const promptTokens = Math.round(((chosen?.size || 15000) + 9000 + f.transcript.length + f.comments.length) / 3.6);
  const estimate = m?.price ? (promptTokens * m.price.input + 12000 * m.price.output) / 1e6 : null;

  const missing = [
    !f.niche.trim() && 'o nicho',
    !template && 'o modelo',
    waiting.length > 0 && 'confirmar as restrições da copy',
    kind !== 'bridge' && !f.portal.trim() && 'o nome da logo',
    kind === 'vsl' && !f.vturb.trim() && 'o código da VTurb',
    kind === 'advertorial' && !f.otoUrl.trim() && 'o link da OTO',
  ].filter(Boolean) as string[];
  const wrongFlow = kind !== 'bridge' && badFlow(f.flowScript);

  const run = async () => {
    setBusy(true); setError('');
    // Na bridge, o que vem de um rascunho antigo e ainda não foi perguntado nesta etapa não vai junto.
    const later = kind === 'bridge' && !target ? { domain: '', portal: '', ctaUrl: '', flowScript: '' } : {};
    const { ok, body } = await post({ action: 'generate', template, model, inputs: {
      ...f, ...later, decisions, ctaMode: playerOnly ? 'A' : f.ctaMode, vslPageId: target?.id || '',
      bridgePageId: bridges.some((p: any) => p.id === f.bridgePageId) ? f.bridgePageId : '',
    } });
    setBusy(false);
    if (!ok) { setError(body.error || 'Não foi possível pedir a página.'); return; }
    // A ligação, a headline e o script da FlowTracking valem só para esta página: a próxima começa sem eles.
    try { localStorage.setItem(DRAFT, JSON.stringify({ f: { ...f, transcript: f.transcript.slice(0, 100000), bridgePageId: '', vslPageId: '', flowScript: '', ...HEADLINE_EMPTY }, kind, model })); localStorage.removeItem(HEADLINES + kind); } catch { /* cheio */ }
    onCreated(body.id);
  };

  const noCluster = !f.pain.trim() !== !f.solution.trim();
  const story = VSL_FIELDS.filter(x => x.group === 'story'), strategy = VSL_FIELDS.filter(x => x.group === 'strategy');
  const vsl = (k: VslKey, placeholder?: string) => <CampoVsl key={k} k={k} values={f as VslValues} reading={shown} onChange={set(k)} placeholder={placeholder} />;
  const n = (i: number) => (kind === 'bridge' ? `${i}. ` : '');

  return (
    <div className="grid gap-4">
      <div className={`${cls.card} p-4 grid gap-4`}>
        <div className="flex flex-wrap items-center gap-3 justify-between">
          <Seg label="Tipo de página" value={kind} onChange={k => { setKind(k); setInherited(''); }} options={[{ key: 'bridge', label: 'Bridge + VSL' }, { key: 'vsl', label: 'Só página da VSL' }, { key: 'advertorial', label: 'Advertorial' }]} />
          <div className="flex flex-wrap items-center gap-3">
            {kind === 'bridge' && <span className={cls.help}>Comece pela copy. O resto você informa depois de aprovar.</span>}
            {filled && <button onClick={restart} disabled={busy} className={`${cls.btn} ${cls.primary}`}><Plus size={16} aria-hidden="true" /> Nova criação</button>}
          </div>
        </div>
        {kind === 'bridge' && <Etapas current={1} done={[]} />}
        {target && <Notice>Esta bridge vai abrir a página da VSL <strong>{target.name}</strong>. A IA lê o texto e as cores dela. <button onClick={() => { setF(cur => ({ ...cur, vslPageId: '' })); setInherited(''); }} className="underline font-medium">Não ligar</button></Notice>}
        {kind === 'bridge' && inherited && <Notice>{inherited}</Notice>}
      </div>

      {kind === 'vsl' && (
        <div className={`${cls.card} p-4 grid gap-3`}>
          <Field label="Bridge que leva a esta VSL" help="A VSL herda os dados da bridge, continua o gancho e usa as cores dela. Os botões da bridge passam a abrir esta página.">
            <select value={bridges.some((p: any) => p.id === f.bridgePageId) ? f.bridgePageId : ''} onChange={e => inherit(e.target.value, 'vsl')} className={`${cls.input} h-10 w-full`}>
              <option value="">Nenhuma</option>
              {bridges.map((p: any) => <option key={p.id} value={p.id}>{p.name}{p.kind === 'clone' ? ' (clone)' : ''}</option>)}
            </select>
          </Field>
          {inherited && <Notice>{inherited}</Notice>}
        </div>
      )}

      <div className={`${cls.card} p-4 grid gap-4`}>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className={cls.h2}>{n(1)}Transcrição da VSL</h2>
            <p className={cls.help}>É a fonte do mecanismo, do personagem e da promessa. Sem ela, a IA escreve pelo nicho e pelo cluster.</p>
          </div>
          <FileText label="Enviar arquivo .txt / .md" accept=".txt,.md,.srt,.vtt" onText={typed} />
        </div>
        <Transcricao key={round} value={f.transcript} onText={fromVideo} onSettings={onSettings} refresh={reading?.at} />
        <Area rows={6} value={f.transcript} onChange={typed} placeholder="Cole a transcrição aqui" />
      </div>

      <div className={`${cls.card} p-4 grid sm:grid-cols-2 gap-4`}>
        <div className="sm:col-span-2">
          <h2 className={cls.h2}>{n(2)}Cluster semântico</h2>
          <p className={cls.help}>Dor + linha de solução juntas. É isso que diz à IA do Google quem você quer alcançar, e a página tem de confirmar os dois.</p>
        </div>
        <Field label="Palavras-chave da campanha (só você preenche)" wide><Area rows={2} value={f.keywords} onChange={set('keywords')} placeholder="Uma por linha ou separadas por vírgula" /></Field>
        <Leitura key={round} transcript={f.transcript} keywords={f.keywords} values={f as VslValues} reading={shown} kept={kept} ai={!!meta?.ai} model={meta?.models?.find((x: any) => x.id === 'google/gemini-3.8-flash')}
          onRead={read} onReplace={() => shown && fill(shown.id, shown, {}, kept)} onSaved={r => { setKept([]); setReading(cur => (cur ? { ...cur, ...loadReading(r) } : cur)); }} />
        {vsl('pain', 'Ex.: burning feet at night')}
        {vsl('solution', 'Ex.: home remedy for nerve pain')}
        {noCluster && <div className="sm:col-span-2"><Notice tone="warn">{f.pain.trim() ? 'Só dor: a IA do Google não sabe o destino do usuário. Preencha a linha de solução.' : 'Só solução: prende no leilão caro. Preencha a dor.'}</Notice></div>}
        {vsl('problemMechanism', 'O nome que a VSL dá à causa e o que ela faz')}
        {vsl('solutionMechanism', 'O nome que a VSL dá à solução e como ela age')}
        <div className="sm:col-span-2">{vsl('angle', 'Ex.: segredo / inimigo comum — o que a indústria não conta')}</div>
        <details className="sm:col-span-2" open={!!shown || undefined}>
          <summary className="text-[13px] font-medium text-ink cursor-pointer">Estratégia da copy ({strategy.filter(x => f[x.key].trim()).length} de {strategy.length} preenchidos)</summary>
          <div className="grid sm:grid-cols-2 gap-4 mt-3">{strategy.map(x => vsl(x.key))}</div>
        </details>
        <details className="sm:col-span-2" open={!!shown || undefined}>
          <summary className="text-[13px] font-medium text-ink cursor-pointer">Persona, promessa e história da VSL ({story.filter(x => f[x.key].trim()).length} de {story.length} preenchidos)</summary>
          <div className="grid sm:grid-cols-2 gap-4 mt-3">{story.map(x => vsl(x.key))}</div>
        </details>
      </div>

      <div className={`${cls.card} p-4 grid sm:grid-cols-2 gap-4`}>
        <h2 className={`${cls.h2} sm:col-span-2`}>{n(3)}Produto, público e tom</h2>
        <Field label="Nome da página (só para você)"><Text value={f.name} onChange={set('name')} placeholder="Ex.: Neuropatia — bridge mecanismo oculto" /></Field>
        <Field label="Idioma da página">
          <select value={f.lang} onChange={e => set('lang')(e.target.value)} className={`${cls.input} h-10 w-full`}>
            <option value="en">Inglês (EUA)</option><option value="pt">Português</option><option value="es">Espanhol</option><option value="fr">Francês</option><option value="de">Alemão</option><option value="it">Italiano</option>
          </select>
        </Field>
        {vsl('niche', 'Ex.: neuropatia nos pés')}
        {vsl('product', 'Ex.: Nerve Fresh')}
        <Field label="País / público"><Text value={f.audience} onChange={set('audience')} /></Field>
        <div className="sm:col-span-2 grid gap-4">
        <Field label="Comentários reais do público (opcional)"><Area rows={3} value={f.comments} onChange={set('comments')} placeholder="Reddit, YouTube, Facebook… ajudam a calibrar a linguagem" /></Field>
        <Field label="Observações para a IA (opcional)"><Area rows={2} value={f.notes} onChange={set('notes')} placeholder="Ex.: cores azul e branco; não citar Harvard" /></Field>
        </div>
      </div>

      <Nicho key={`nicho-${round}`} value={f.researchId} onChange={set('researchId')} form={{ niche: f.niche, lang: f.lang, audience: f.audience, pain: f.pain, keywords: f.keywords }} />

      <Tendencias key={`tendencias-${round}`} value={f.trendId} onChange={set('trendId')} angle={f.angle} onAngle={set('angle')} />

      <Restricoes rules={meta?.rules || []} decisions={decisions} onDecide={d => setDecisions(cur => ({ ...cur, ...d }))} onRules={onRules}
        places={[{ label: 'na transcrição', text: f.transcript }, { label: 'na headline', text: `${f.headline} ${f.subheadline}` }]}
        help="Confirme antes de escrever. O que ficar em “Não citar” sai da transcrição antes de a IA ler, e a página é conferida depois." />

      {kind !== 'bridge' && <>
        <div className={`${cls.card} p-4 grid sm:grid-cols-2 gap-4`}>
          <h2 className={`${cls.h2} sm:col-span-2`}>Domínio, logo e rastreamento</h2>
          <Field label="Domínio" help="Preenche o nome da logo. Você pode mudar."><Text value={f.domain} onChange={setDomain} placeholder="Ex.: WholeSlimKitchen.com" /></Field>
          <Field label="Nome da logo *" help="Aparece no topo da página, escrito exatamente assim."><Text value={f.portal} onChange={set('portal')} placeholder="Ex.: WholeSlimKitchen" /></Field>
          <div className="sm:col-span-2 grid gap-3"><FlowField value={f.flowScript} onChange={set('flowScript')} /></div>
        </div>
        <div className={`${cls.card} p-4 grid sm:grid-cols-2 gap-4`}>
          <h2 className={`${cls.h2} sm:col-span-2`}>{kind === 'vsl' ? 'Vídeo' : 'Links'}</h2>
          {kind === 'vsl' && <VslFields f={f} set={set} playerOnly={playerOnly} />}
        {kind === 'advertorial' && <>
          <Field label="Link da OTO (destino dos botões e do voltar) *" wide><Text value={f.otoUrl} onChange={set('otoUrl')} placeholder="https://seudominio.com/oferta/" /></Field>
          <Field label="Especialista / autoridade (opcional)"><Text value={f.expert} onChange={set('expert')} placeholder="Ex.: Dr. Mark Ellison, neurologista" /></Field>
        </>}
        </div>
      </>}

      <div className={`${cls.card} p-4 grid gap-4`}>
        <div className="grid gap-1.5 min-w-0">
          <h2 className={cls.h2}>{n(4)}Modelo da página</h2>
          <EscolhaModelo options={options} value={template} onPick={pick} onView={setViewing} variant={kind === 'vsl' ? f.ctaMode : undefined} />
          {chosen && <p className={cls.help}><strong className="font-medium text-ink">{chosen.name}:</strong> {chosen.description}</p>}
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="IA que escreve" help={m ? `${m.note}${estimate !== null ? ` · custo estimado desta página: ${usd(estimate)}` : ''}` : ''}>
            <select value={model} onChange={e => setModel(e.target.value)} className={`${cls.input} h-10 w-full`}>
              {(meta?.models || []).map((x: any) => (
                <option key={x.id} value={x.id}>{x.label}{x.price ? ` · US$ ${x.price.input.toFixed(2)} / ${x.price.output.toFixed(2)} por milhão` : ''}</option>
              ))}
            </select>
          </Field>
        </div>
      </div>

      {viewing && (
        <JanelaExemplo key={viewing.key} t={viewing} initial={viewing.kind === 'vsl' ? f.ctaMode : undefined} onClose={() => setViewing(null)}
          onUse={v => { pick(viewing.key); if (viewing.key === 'vsl-page-creator' && v) set('ctaMode')(v); setViewing(null); }} />
      )}

      <Headlines key={`${kind}-${round}`} kind={kind} title={`${n(5)}Headline e subheadline`} lang={f.lang} models={meta?.models || []} defaultModel={model} inputs={{ ...f, decisions }} storageKey={HEADLINES + kind}
        value={{ headline: f.headline, subheadline: f.subheadline, headlinePt: f.headlinePt, subheadlinePt: f.subheadlinePt, headlineLang: f.headlineLang }}
        onChange={v => setF(cur => ({ ...cur, ...v }))} blocked={!f.niche.trim() ? 'Preencha o nicho para criar as opções.' : ''} />

      <ErrorBox text={error} />
      {!meta?.ai && <Notice tone="warn">A chave do OpenRouter não está configurada no servidor.</Notice>}
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={run} disabled={busy || wrongFlow || missing.length > 0 || !meta?.ai} className={`${cls.btn} ${cls.primary} h-10 px-5`}>
          {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Sparkles size={16} aria-hidden="true" />} {kind === 'bridge' ? 'Escrever a copy' : 'Criar página'}
        </button>
        <span className={cls.help}>{missing.length ? `Falta ${missing.join(', ')}.` : `A IA leva de 1 a 4 minutos. ${kind === 'bridge' ? 'Depois você lê, ajusta e aprova antes de seguir.' : 'Você pode sair desta parte: a página aparece em Minhas páginas.'}`}</span>
        {filled && <button onClick={restart} disabled={busy} className={`${cls.btn} ${cls.secondary} ml-auto`}><Plus size={16} aria-hidden="true" /> Nova criação</button>}
      </div>
    </div>
  );
}
