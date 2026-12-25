"use client";

import React from 'react';
import { flowScript } from '@/lib/pages/html';
import { cls, Area, Field, Notice, Text } from './shared';

type Set = (k: any) => (v: string) => void;

export const VSL_EMPTY = { vturb: '', headline: '', ctaMode: 'A', pitchTime: '', advertorialUrl: '', producerUrl: '', checkout2: '', checkout3: '', checkout6: '' };

/** Os modelos com oferta na página usam os potes (modo B); o só de vídeo é sempre botão no player. */
export const modeFor = (key: string) => (['vsl-quiz-oferta-completa', 'vsl-comentarios-destaque', 'vsl-direta-potes'].includes(key) ? { ctaMode: 'B' } : key === 'vsl-video-comentarios' ? { ctaMode: 'A' } : {});
export const isPlayerOnly = (key: string) => key === 'vsl-video-comentarios';

/** Campos da página da VSL: os mesmos quando ela é criada sozinha ou na etapa da bridge. */
export function VslFields({ f, set, playerOnly }: { f: typeof VSL_EMPTY; set: Set; playerOnly: boolean }) {
  const ctaMode = playerOnly ? 'A' : f.ctaMode;
  return <>
      <Field label="Código da VTurb (embed completo) *" wide help="Cole como a VTurb entrega. O sistema coloca no lugar do player sem mudar nada."><Area rows={4} value={f.vturb} onChange={set('vturb')} placeholder='<vturb-smartplayer id="vid-..."></vturb-smartplayer> <script ...></script>' /></Field>
      <Field label="Headline da VSL" wide help="Vai para o título da página, exatamente como você escrever. Em branco, a IA escreve uma que continua o gancho da bridge."><Area rows={2} value={f.headline} onChange={set('headline')} placeholder="Ex.: The 3-Ingredient Morning Routine Dr. … Explains in This Video" /></Field>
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
}

export const badFlow = (v: string) => !!v.trim() && !flowScript(v);

export function FlowField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <>
    <Field label="Script da FlowTracking (opcional)" help="Entra no <head> da página. O script do Autometrics já entra sozinho.">
      <Area rows={4} value={value} onChange={onChange} placeholder={'<!-- Flow Tracking: ... -->\n<script src="https://flow-tracking-cdn-production..." data-track="..." ...></script>'} />
    </Field>
    {badFlow(value) && <Notice tone="warn">Isto não parece o script completo da FlowTracking. Copie de &lt;script até &lt;/script&gt; e cole de novo.</Notice>}
  </>;
}
