"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { SHARED_FIELDS, defaultVslLink, domainName, fullComments, fullTranscript } from '@/lib/pages/funnel';
import { flowScript } from '@/lib/pages/html';
import { api, cls, ErrorBox, Seg, post, usd, Field, Text, Area, FileText, Notice } from './shared';
import { EscolhaModelo, JanelaExemplo } from './Exemplo';

type Kind = 'bridge' | 'vsl' | 'advertorial';
const DRAFT = 'autometrics_paginas_rascunho';

const EMPTY = {
  name: '', lang: 'en', niche: '', product: '', domain: '', portal: '', audience: 'Estados Unidos, 45+',
  pain: '', solution: '', keywords: '', angle: '', transcript: '', comments: '', notes: '',
  ctaUrl: '', vturb: '', ctaMode: 'A', pitchTime: '', advertorialUrl: '', producerUrl: '',
  checkout2: '', checkout3: '', checkout6: '', bridgePageId: '', otoUrl: '', expert: '',
  vslMode: 'nova', vslPageId: '', vslTemplate: '', vslName: '', flowScript: '',
};

/**
 * Criador de páginas com IA. A copy segue a skill Master Copywriter (cluster
 * dor + solução e ganchos) e a estrutura do modelo escolhido.
 */
export function Criar({ meta, start, onCreated }: { meta: any; start?: { kind: 'bridge' | 'vsl'; from: string } | null; onCreated: (id: string) => void }) {
  const [kind, setKind] = useState<Kind>('bridge');
  const [template, setTemplate] = useState('');
  const [model, setModel] = useState('x-ai/grok-4.7');
  const [f, setF] = useState<typeof EMPTY>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [viewing, setViewing] = useState<any>(null);
  const [inherited, setInherited] = useState('');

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
    try { localStorage.setItem(DRAFT, JSON.stringify({ f: { ...f, transcript: f.transcript.slice(0, 80000) }, kind, model })); } catch { /* cheio */ }
  }, [f, kind, model]);

  const options = useMemo(() => (meta?.templates || []).filter((t: any) => t.kind === kind), [meta, kind]);
  useEffect(() => { if (!options.some((t: any) => t.key === template)) setTemplate(options[0]?.key || ''); }, [options, template]);
  const chosen = options.find((t: any) => t.key === template);
  const vslOptions = useMemo(() => (meta?.templates || []).filter((t: any) => t.kind === 'vsl'), [meta]);
  const bridges = (meta?.pages || []).filter((p: any) => ['bridge', 'clone'].includes(p.kind) && p.status === 'pronta');
  const vsls = (meta?.pages || []).filter((p: any) => ['vsl', 'clone'].includes(p.kind) && p.status === 'pronta');
  const pair = kind === 'bridge' && f.vslMode === 'nova';
  const vslKey = kind === 'vsl' ? template : vslOptions.some((t: any) => t.key === f.vslTemplate) ? f.vslTemplate : vslOptions[0]?.key || '';
  const playerOnly = vslKey === 'vsl-video-comentarios';
  const ctaMode = playerOnly ? 'A' : f.ctaMode;
  const set = (k: keyof typeof EMPTY) => (v: string) => setF(cur => ({ ...cur, [k]: v }));

  // O domínio preenche a logo e o link dos botões, sem mexer no que foi digitado à mão.
  const setDomain = (v: string) => setF(cur => ({
    ...cur, domain: v,
    portal: !cur.portal || cur.portal === domainName(cur.domain) ? domainName(v) : cur.portal,
    ctaUrl: !cur.ctaUrl || cur.ctaUrl === defaultVslLink(cur.domain) ? defaultVslLink(v) : cur.ctaUrl,
  }));

  /** Página ligada: o que já foi informado nela preenche este formulário. */
  async function inherit(id: string, to: 'bridge' | 'vsl') {
    setInherited('');
    const link = to === 'vsl' ? { bridgePageId: id } : { vslPageId: id, vslMode: 'existente' };
    setF(cur => ({ ...cur, ...link }));
    if (!id) return;
    const { ok, body } = await api(`/api/pages?id=${id}`);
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

  // Os modelos de VSL com oferta na página precisam dos campos dos potes (modo B); o só de vídeo é sempre botão no player.
  const modeFor = (key: string) => (['vsl-quiz-oferta-completa', 'vsl-comentarios-destaque', 'vsl-direta-potes'].includes(key) ? { ctaMode: 'B' } : key === 'vsl-video-comentarios' ? { ctaMode: 'A' } : {});
  const pick = (key: string) => { setTemplate(key); setF(cur => ({ ...cur, ...modeFor(key) })); };
  const pickVsl = (key: string) => setF(cur => ({ ...cur, vslTemplate: key, ...modeFor(key) }));

  // Custo estimado: prompt (modelo + skills + formulário) e ~12 mil tokens de página.
  const m = meta?.models?.find((x: any) => x.id === model);
  const tokensFor = (size?: number) => Math.round(((size || 15000) + 9000 + f.transcript.length + f.comments.length) / 3.6);
  const costOf = (tokens: number) => (tokens * m.price.input + 12000 * m.price.output) / 1e6;
  const estimate = m?.price ? costOf(tokensFor(chosen?.size)) + (pair ? costOf(tokensFor(vslOptions.find((t: any) => t.key === vslKey)?.size) + 8000) : 0) : null;

  const missing = [
    !template && 'o modelo',
    !f.niche.trim() && 'o nicho',
    !f.portal.trim() && 'o nome da logo',
    kind === 'bridge' && !f.ctaUrl.trim() && 'o link dos botões',
    kind === 'bridge' && f.vslMode === 'existente' && !vsls.some((p: any) => p.id === f.vslPageId) && 'escolher a página da VSL',
    pair && !vslKey && 'o modelo da VSL',
    (kind === 'vsl' || pair) && !f.vturb.trim() && 'o código da VTurb',
    kind === 'advertorial' && !f.otoUrl.trim() && 'o link da OTO',
  ].filter(Boolean) as string[];

  const run = async () => {
    setBusy(true); setError('');
    const { ok, body } = await post({ action: 'generate', template, model, inputs: {
      ...f, vslTemplate: vslKey, ctaMode,
      bridgePageId: bridges.some((p: any) => p.id === f.bridgePageId) ? f.bridgePageId : '',
    } });
    setBusy(false);
    if (!ok) { setError(body.error || 'Não foi possível pedir a página.'); return; }
    // A ligação e o script da FlowTracking valem só para esta página: a próxima começa sem eles.
    try { localStorage.setItem(DRAFT, JSON.stringify({ f: { ...f, transcript: f.transcript.slice(0, 80000), bridgePageId: '', vslPageId: '', vslName: '', flowScript: '' }, kind, model })); } catch { /* cheio */ }
    onCreated(body.id);
  };

  const badFlow = !!f.flowScript.trim() && !flowScript(f.flowScript);
  const noCluster = !f.pain.trim() !== !f.solution.trim();

  // Campos da página da VSL: os mesmos quando ela é criada sozinha ou junto com a bridge.
  const vslFields = <>
          <Field label="Código da VTurb (embed completo) *" wide help="Cole como a VTurb entrega. O sistema coloca no lugar do player sem mudar nada."><Area rows={4} value={f.vturb} onChange={set('vturb')} placeholder='<vturb-smartplayer id="vid-..."></vturb-smartplayer> <script ...></script>' /></Field>
          <Field label="Onde fica o botão de compra" help={playerOnly ? 'Neste modelo o botão é sempre o do player. Configure o botão na VTurb.' : ''}>
            <select value={ctaMode} disabled={playerOnly} onChange={e => set('ctaMode')(e.target.value)} className={`${cls.input} h-10 w-full`}>
              <option value="A">Dentro do player da VTurb (DTC)</option>
              <option value="B">Potes na página, revelados no pitch</option>
            </select>
          </Field>
          <Field label="URL do advertorial (back-redirect)"><Text value={f.advertorialUrl} onChange={set('advertorialUrl')} placeholder="https://seudominio.com/artigo/" /></Field>
          {ctaMode === 'B' && <>
            <Field label="Tempo do pitch (mm:ss)"><Text value={f.pitchTime} onChange={set('pitchTime')} placeholder="44:50" /></Field>
            <Field label="Página do produtor" help="O sistema lê fotos dos potes e preços daqui." wide><Text value={f.producerUrl} onChange={set('producerUrl')} placeholder="https://produto.com/" /></Field>
            <Field label="Checkout 2 potes"><Text value={f.checkout2} onChange={set('checkout2')} /></Field>
            <Field label="Checkout 3 potes"><Text value={f.checkout3} onChange={set('checkout3')} /></Field>
            <Field label="Checkout 6 potes"><Text value={f.checkout6} onChange={set('checkout6')} /></Field>
          </>}
  </>;

  return (
    <div className="grid gap-4">
      <div className={`${cls.card} p-4 grid gap-4`}>
        <div className="flex flex-wrap items-center gap-3 justify-between">
          <Seg label="Tipo de página" value={kind} onChange={k => { setKind(k); setInherited(''); }} options={[{ key: 'bridge', label: 'Bridge page' }, { key: 'vsl', label: 'Página da VSL' }, { key: 'advertorial', label: 'Advertorial' }]} />
          <span className={cls.help}>O funil fica completo com bridge + página da VSL (+ advertorial no back-redirect).</span>
        </div>
        <div className="grid gap-1.5 min-w-0">
          <span className={cls.label}>Modelo de estrutura</span>
          <EscolhaModelo options={options} value={template} onPick={pick} onView={setViewing} variant={kind === 'vsl' ? f.ctaMode : undefined} />
          {chosen && <p className={cls.help}><strong className="font-medium text-ink">{chosen.name}:</strong> {chosen.description}</p>}
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="IA que escreve" help={m ? `${m.note}${estimate !== null ? ` · custo estimado ${pair ? 'das duas páginas' : 'desta página'}: ${usd(estimate)}` : ''}` : ''}>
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
          onUse={v => { (kind === 'bridge' && viewing.kind === 'vsl' ? pickVsl : pick)(viewing.key); if (viewing.key === 'vsl-page-creator' && v) set('ctaMode')(v); setViewing(null); }} />
      )}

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

      {kind === 'bridge' && (
        <div className={`${cls.card} p-4 grid gap-4`}>
          <div>
            <h2 className={cls.h2}>Página da VSL ligada</h2>
            <p className={cls.help}>É a página que o botão da bridge abre.</p>
          </div>
          <div className="flex"><Seg label="Página da VSL" value={f.vslMode} onChange={set('vslMode')} options={[{ key: 'nova', label: 'Criar junto' }, { key: 'existente', label: 'Usar uma já criada' }, { key: 'link', label: 'Só o link' }]} /></div>
          {f.vslMode === 'nova' && <>
            <p className={cls.help}>Você preenche o formulário uma vez. A IA escreve a bridge e, em seguida, a VSL lendo a bridge pronta, com a mesma copy e as mesmas cores.</p>
            <div className="grid gap-1.5 min-w-0">
              <span className={cls.label}>Modelo da página da VSL</span>
              <EscolhaModelo options={vslOptions} value={vslKey} onPick={pickVsl} onView={setViewing} variant={f.ctaMode} />
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Nome da página da VSL (só para você)" wide><Text value={f.vslName} onChange={set('vslName')} placeholder={`${f.name || 'Nome da bridge'} · VSL`} /></Field>
              {vslFields}
            </div>
          </>}
          {f.vslMode === 'existente' && (
            <Field label="Página da VSL *" help="Os dados dela preenchem o formulário, e a IA lê o texto e as cores dela para escrever a bridge.">
              <select value={vsls.some((p: any) => p.id === f.vslPageId) ? f.vslPageId : ''} onChange={e => inherit(e.target.value, 'bridge')} className={`${cls.input} h-10 w-full`}>
                <option value="">{vsls.length ? 'Escolha a página' : 'Nenhuma página da VSL pronta'}</option>
                {vsls.map((p: any) => <option key={p.id} value={p.id}>{p.name}{p.kind === 'clone' ? ' (clone)' : ''}</option>)}
              </select>
            </Field>
          )}
          {f.vslMode === 'link' && <p className={cls.help}>Os botões abrem o endereço que você colocar em <strong>Link dos botões</strong>, logo abaixo.</p>}
          {inherited && f.vslMode === 'existente' && <Notice>{inherited}</Notice>}
        </div>
      )}

      <div className={`${cls.card} p-4 grid sm:grid-cols-2 gap-4`}>
        <h2 className={`${cls.h2} sm:col-span-2`}>{kind === 'bridge' ? 'Domínio, logo e link dos botões' : 'Domínio e logo'}</h2>
        <Field label="Domínio" help={kind === 'bridge' ? 'Preenche a logo e o link dos botões. Você pode mudar os dois.' : 'Preenche o nome da logo. Você pode mudar.'}><Text value={f.domain} onChange={setDomain} placeholder="Ex.: WholeSlimKitchen.com" /></Field>
        <Field label="Nome da logo *" help={pair ? 'Aparece no topo da bridge e da VSL, escrito exatamente assim.' : 'Aparece no topo da página, escrito exatamente assim.'}><Text value={f.portal} onChange={set('portal')} placeholder="Ex.: WholeSlimKitchen" /></Field>
        {kind === 'bridge' && <Field label="Link dos botões *" wide help="É o endereço da página da VSL. Todos os botões da bridge abrem este link."><Text value={f.ctaUrl} onChange={set('ctaUrl')} placeholder="https://seudominio.com/vsl/" /></Field>}
      </div>

      <div className={`${cls.card} p-4 grid sm:grid-cols-2 gap-4`}>
        <h2 className={`${cls.h2} sm:col-span-2`}>Produto e público</h2>
        <Field label="Nome da página (só para você)"><Text value={f.name} onChange={set('name')} placeholder="Ex.: Neuropatia — bridge mecanismo oculto" /></Field>
        <Field label="Idioma da página">
          <select value={f.lang} onChange={e => set('lang')(e.target.value)} className={`${cls.input} h-10 w-full`}>
            <option value="en">Inglês (EUA)</option><option value="pt">Português</option><option value="es">Espanhol</option><option value="fr">Francês</option><option value="de">Alemão</option><option value="it">Italiano</option>
          </select>
        </Field>
        <Field label="Nicho / condição *"><Text value={f.niche} onChange={set('niche')} placeholder="Ex.: neuropatia nos pés" /></Field>
        <Field label="Produto"><Text value={f.product} onChange={set('product')} placeholder="Ex.: Nerve Fresh" /></Field>
        <Field label="País / público"><Text value={f.audience} onChange={set('audience')} /></Field>
      </div>

      <div className={`${cls.card} p-4 grid sm:grid-cols-2 gap-4`}>
        <div className="sm:col-span-2">
          <h2 className={cls.h2}>Cluster semântico</h2>
          <p className={cls.help}>Dor + linha de solução juntas. É isso que diz à IA do Google quem você quer alcançar, e a página tem de confirmar os dois.</p>
        </div>
        <Field label="Dor (sintoma, medo)"><Text value={f.pain} onChange={set('pain')} placeholder="Ex.: burning feet at night" /></Field>
        <Field label="Linha de solução (clínica, natural, caseira…)"><Text value={f.solution} onChange={set('solution')} placeholder="Ex.: home remedy for nerve pain" /></Field>
        {noCluster && <div className="sm:col-span-2"><Notice tone="warn">{f.pain.trim() ? 'Só dor: a IA do Google não sabe o destino do usuário. Preencha a linha de solução.' : 'Só solução: prende no leilão caro. Preencha a dor.'}</Notice></div>}
        <Field label="Palavras-chave da campanha" wide><Area rows={2} value={f.keywords} onChange={set('keywords')} placeholder="Uma por linha ou separadas por vírgula" /></Field>
        <Field label="Ângulo / gancho desejado (opcional)" wide><Text value={f.angle} onChange={set('angle')} placeholder="Ex.: segredo / inimigo comum — o que a indústria não conta" /></Field>
      </div>

      {kind !== 'bridge' && <div className={`${cls.card} p-4 grid sm:grid-cols-2 gap-4`}>
        <h2 className={`${cls.h2} sm:col-span-2`}>Links e player</h2>
        {kind === 'vsl' && vslFields}
        {kind === 'advertorial' && <>
          <Field label="Link da OTO (destino dos botões e do voltar) *" wide><Text value={f.otoUrl} onChange={set('otoUrl')} placeholder="https://seudominio.com/oferta/" /></Field>
          <Field label="Especialista / autoridade (opcional)"><Text value={f.expert} onChange={set('expert')} placeholder="Ex.: Dr. Mark Ellison, neurologista" /></Field>
        </>}
      </div>}

      <div className={`${cls.card} p-4 grid gap-3`}>
        <div>
          <h2 className={cls.h2}>Rastreamento</h2>
          <p className={cls.help}>O script do Autometrics já entra sozinho em toda página.</p>
        </div>
        <Field label="Script da FlowTracking (opcional)" help={pair ? 'Entra no <head> da bridge e da página da VSL.' : 'Entra no <head> da página.'}>
          <Area rows={4} value={f.flowScript} onChange={set('flowScript')} placeholder={'<!-- Flow Tracking: ... -->\n<script src="https://flow-tracking-cdn-production..." data-track="..." ...></script>'} />
        </Field>
        {badFlow && <Notice tone="warn">Isto não parece o script completo da FlowTracking. Copie de &lt;script até &lt;/script&gt; e cole de novo.</Notice>}
      </div>

      <div className={`${cls.card} p-4 grid gap-4`}>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className={cls.h2}>Transcrição da VSL</h2>
            <p className={cls.help}>É a fonte do mecanismo, do personagem e da promessa. Sem ela, a IA escreve pelo nicho e pelo cluster.</p>
          </div>
          <FileText label="Enviar arquivo .txt / .md" accept=".txt,.md,.srt,.vtt" onText={t => set('transcript')(t)} />
        </div>
        <Area rows={6} value={f.transcript} onChange={set('transcript')} placeholder="Cole a transcrição aqui" />
        <Field label="Comentários reais do público (opcional)"><Area rows={3} value={f.comments} onChange={set('comments')} placeholder="Reddit, YouTube, Facebook… ajudam a calibrar a linguagem" /></Field>
        <Field label="Observações para a IA (opcional)"><Area rows={2} value={f.notes} onChange={set('notes')} placeholder="Ex.: cores azul e branco; não citar Harvard" /></Field>
      </div>

      <ErrorBox text={error} />
      {!meta?.ai && <Notice tone="warn">A chave do OpenRouter não está configurada no servidor.</Notice>}
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={run} disabled={busy || badFlow || missing.length > 0 || !meta?.ai} className={`${cls.btn} ${cls.primary} h-10 px-5`}>
          {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Sparkles size={16} aria-hidden="true" />} {pair ? 'Criar bridge e VSL' : 'Criar página'}
        </button>
        <span className={cls.help}>{missing.length ? `Falta ${missing.join(', ')}.` : `A IA leva de ${pair ? '2 a 8' : '1 a 4'} minutos. Você pode sair desta parte: ${pair ? 'as páginas aparecem' : 'a página aparece'} em Minhas páginas.`}</span>
        <button onClick={() => { if (confirm('Limpar o formulário?')) { setF(EMPTY); setInherited(''); } }} className={`${cls.btn} ${cls.quiet} ml-auto`}>Limpar</button>
      </div>
    </div>
  );
}
