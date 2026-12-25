"use client";

import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { cls, ErrorBox, Seg, post, usd, Field, Text, Area, FileText, Notice } from './shared';
import { EscolhaModelo, JanelaExemplo } from './Exemplo';

type Kind = 'bridge' | 'vsl' | 'advertorial';
const DRAFT = 'autometrics_paginas_rascunho';

const EMPTY = {
  name: '', lang: 'en', niche: '', product: '', portal: '', audience: 'Estados Unidos, 45+',
  pain: '', solution: '', keywords: '', angle: '', transcript: '', comments: '', notes: '',
  ctaUrl: '', vturb: '', ctaMode: 'A', pitchTime: '', advertorialUrl: '', producerUrl: '',
  checkout2: '', checkout3: '', checkout6: '', bridgePageId: '', otoUrl: '', expert: '',
};

/**
 * Criador de páginas com IA. A copy segue a skill Master Copywriter (cluster
 * dor + solução e ganchos) e a estrutura do modelo escolhido.
 */
export function Criar({ meta, onCreated }: { meta: any; onCreated: (id: string) => void }) {
  const [kind, setKind] = useState<Kind>('bridge');
  const [template, setTemplate] = useState('');
  const [model, setModel] = useState('x-ai/grok-4.7');
  const [f, setF] = useState<typeof EMPTY>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [viewing, setViewing] = useState<any>(null);

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(DRAFT) || '{}');
      if (s.f) setF({ ...EMPTY, ...s.f });
      if (['bridge', 'vsl', 'advertorial'].includes(s.kind)) setKind(s.kind);
      if (s.model) setModel(s.model);
    } catch { /* sem rascunho */ }
  }, []);
  useEffect(() => {
    try { localStorage.setItem(DRAFT, JSON.stringify({ f: { ...f, transcript: f.transcript.slice(0, 80000) }, kind, model })); } catch { /* cheio */ }
  }, [f, kind, model]);

  const options = useMemo(() => (meta?.templates || []).filter((t: any) => t.kind === kind), [meta, kind]);
  useEffect(() => { if (!options.some((t: any) => t.key === template)) setTemplate(options[0]?.key || ''); }, [options, template]);
  const chosen = options.find((t: any) => t.key === template);
  const bridges = (meta?.pages || []).filter((p: any) => p.kind === 'bridge' && p.status !== 'erro');
  const set = (k: keyof typeof EMPTY) => (v: string) => setF(cur => ({ ...cur, [k]: v }));

  // Os modelos de VSL com oferta na página precisam dos campos dos potes (modo B); o só de vídeo é sempre botão no player.
  const pick = (key: string) => {
    setTemplate(key);
    if (['vsl-quiz-oferta-completa', 'vsl-comentarios-destaque', 'vsl-direta-potes'].includes(key)) set('ctaMode')('B');
    if (key === 'vsl-video-comentarios') set('ctaMode')('A');
  };

  // Custo estimado: prompt (modelo + skills + formulário) e ~12 mil tokens de página.
  const m = meta?.models?.find((x: any) => x.id === model);
  const promptTokens = Math.round(((chosen?.size || 15000) + 9000 + f.transcript.length + f.comments.length) / 3.6);
  const estimate = m?.price ? (promptTokens * m.price.input + 12000 * m.price.output) / 1e6 : null;

  const missing = [
    !template && 'o modelo',
    !f.niche.trim() && 'o nicho',
    kind === 'bridge' && !f.ctaUrl.trim() && 'o link da VSL (botão)',
    kind === 'vsl' && !f.vturb.trim() && 'o código da VTurb',
    kind === 'advertorial' && !f.otoUrl.trim() && 'o link da OTO',
  ].filter(Boolean) as string[];

  const run = async () => {
    setBusy(true); setError('');
    const { ok, body } = await post({ action: 'generate', template, model, inputs: { ...f } });
    setBusy(false);
    if (!ok) { setError(body.error || 'Não foi possível pedir a página.'); return; }
    onCreated(body.id);
  };

  const noCluster = !f.pain.trim() !== !f.solution.trim();

  return (
    <div className="grid gap-4">
      <div className={`${cls.card} p-4 grid gap-4`}>
        <div className="flex flex-wrap items-center gap-3 justify-between">
          <Seg label="Tipo de página" value={kind} onChange={setKind} options={[{ key: 'bridge', label: 'Bridge page' }, { key: 'vsl', label: 'Página da VSL' }, { key: 'advertorial', label: 'Advertorial' }]} />
          <span className={cls.help}>O funil fica completo com bridge + página da VSL (+ advertorial no back-redirect).</span>
        </div>
        <div className="grid gap-1.5 min-w-0">
          <span className={cls.label}>Modelo de estrutura</span>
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
        <Field label="Nome do portal / site" help="Em branco, a IA sugere um nome de portal do nicho."><Text value={f.portal} onChange={set('portal')} placeholder="Ex.: Daily Health Insider" /></Field>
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

      <div className={`${cls.card} p-4 grid sm:grid-cols-2 gap-4`}>
        <h2 className={`${cls.h2} sm:col-span-2`}>Links e player</h2>
        {kind === 'bridge' && <Field label="Link do botão: página da VSL *" wide><Text value={f.ctaUrl} onChange={set('ctaUrl')} placeholder="https://seudominio.com/vsl/" /></Field>}
        {kind === 'vsl' && <>
          <Field label="Código da VTurb (embed completo) *" wide help="Cole como a VTurb entrega. O sistema coloca no lugar do player sem mudar nada."><Area rows={4} value={f.vturb} onChange={set('vturb')} placeholder='<vturb-smartplayer id="vid-..."></vturb-smartplayer> <script ...></script>' /></Field>
          <Field label="Onde fica o botão de compra" help={template === 'vsl-video-comentarios' ? 'Neste modelo o botão é sempre o do player. Configure o botão na VTurb.' : ''}>
            <select value={f.ctaMode} disabled={template === 'vsl-video-comentarios'} onChange={e => set('ctaMode')(e.target.value)} className={`${cls.input} h-10 w-full`}>
              <option value="A">Dentro do player da VTurb (DTC)</option>
              <option value="B">Potes na página, revelados no pitch</option>
            </select>
          </Field>
          <Field label="URL do advertorial (back-redirect)"><Text value={f.advertorialUrl} onChange={set('advertorialUrl')} placeholder="https://seudominio.com/artigo/" /></Field>
          <Field label="Bridge que leva a esta VSL" help="A VSL continua o gancho e usa as cores dela.">
            <select value={f.bridgePageId} onChange={e => set('bridgePageId')(e.target.value)} className={`${cls.input} h-10 w-full`}>
              <option value="">Nenhuma</option>
              {bridges.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          {f.ctaMode === 'B' && <>
            <Field label="Tempo do pitch (mm:ss)"><Text value={f.pitchTime} onChange={set('pitchTime')} placeholder="44:50" /></Field>
            <Field label="Página do produtor" help="O sistema lê fotos dos potes e preços daqui." wide><Text value={f.producerUrl} onChange={set('producerUrl')} placeholder="https://produto.com/" /></Field>
            <Field label="Checkout 2 potes"><Text value={f.checkout2} onChange={set('checkout2')} /></Field>
            <Field label="Checkout 3 potes"><Text value={f.checkout3} onChange={set('checkout3')} /></Field>
            <Field label="Checkout 6 potes"><Text value={f.checkout6} onChange={set('checkout6')} /></Field>
          </>}
        </>}
        {kind === 'advertorial' && <>
          <Field label="Link da OTO (destino dos botões e do voltar) *" wide><Text value={f.otoUrl} onChange={set('otoUrl')} placeholder="https://seudominio.com/oferta/" /></Field>
          <Field label="Especialista / autoridade (opcional)"><Text value={f.expert} onChange={set('expert')} placeholder="Ex.: Dr. Mark Ellison, neurologista" /></Field>
        </>}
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
        <button onClick={run} disabled={busy || missing.length > 0 || !meta?.ai} className={`${cls.btn} ${cls.primary} h-10 px-5`}>
          {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Sparkles size={16} aria-hidden="true" />} Criar página
        </button>
        <span className={cls.help}>{missing.length ? `Falta ${missing.join(', ')}.` : 'A IA leva de 1 a 4 minutos. Você pode sair desta parte: a página aparece em Minhas páginas.'}</span>
        <button onClick={() => { if (confirm('Limpar o formulário?')) setF(EMPTY); }} className={`${cls.btn} ${cls.quiet} ml-auto`}>Limpar</button>
      </div>
    </div>
  );
}
