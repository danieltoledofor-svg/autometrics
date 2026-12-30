"use client";

import React, { useState } from 'react';
import { Loader2, RefreshCw, ScanText } from 'lucide-react';
import { labelOf, MIN_TRANSCRIPT, missingIn, READING_VERSION, VSL_FIELDS, VSL_KEYS, type Reading, type VslKey, type VslValues } from '@/lib/pages/reading';
import { api, Area, cls, ErrorBox, Field, Notice, Text, usd, when } from './shared';

/**
 * Leitura da VSL: o dono confere a transcrição, confirma, e a IA preenche o
 * cluster. A leitura fica guardada na transcrição (lib/pages/reading.ts).
 */
export type SavedReading = Reading & { id: string; name?: string };

const ROUTE = '/api/pages/transcribe';
export const call = (body: any) => api(ROUTE, { method: 'POST', body: JSON.stringify(body) });
const names = (keys: string[]) => keys.map(k => labelOf(k).replace(/ \(.*\)$/, '')).join(', ');

export function Leitura({ transcript, keywords, values, reading, kept, model, ai, onRead, onReplace, onSaved }: {
  transcript: string; keywords: string; values: VslValues; reading: SavedReading | null; kept: VslKey[]; model?: any; ai: boolean;
  /** Pede a leitura e devolve a mensagem de erro, se houver. */
  onRead: () => Promise<string>; onReplace: () => void; onSaved: (r: Reading) => void;
}) {
  const [busy, setBusy] = useState<'' | 'read' | 'save'>('');
  const [error, setError] = useState('');
  const size = transcript.trim().length;
  const enough = size >= MIN_TRANSCRIPT;
  const cost = model?.price ? ((size / 3.6 + 1500) * model.price.input + 3000 * model.price.output) / 1e6 : null;

  const read = async () => { setBusy('read'); setError(''); setError(await onRead()); setBusy(''); };
  const save = async () => {
    setBusy('save'); setError('');
    const { ok, body } = await call({ action: 'analysis_save', id: reading!.id, fields: values });
    if (ok) onSaved(body.analysis); else setError(body.error || 'Não foi possível guardar as correções.');
    setBusy('');
  };

  const changed = reading ? VSL_KEYS.filter(k => values[k].trim() !== reading.fields[k]) : [];
  const old = !!reading && (reading.v || 1) < READING_VERSION;
  const missing = reading && !old ? missingIn(values) : [];
  const spin = <Loader2 size={16} className="animate-spin" aria-hidden="true" />;

  return (
    <div className="sm:col-span-2 rounded-xl border border-line bg-surface-2 p-3 grid gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={read} disabled={!!busy || !enough || !ai} className={`${cls.btn} ${reading ? cls.secondary : cls.primary} h-10`}>
          {busy === 'read' ? spin : reading ? <RefreshCw size={16} aria-hidden="true" /> : <ScanText size={16} aria-hidden="true" />} {reading ? 'Ler a VSL de novo' : 'Confirmar a transcrição e ler a VSL'}
        </button>
        {reading && changed.length > 0 && <button type="button" onClick={save} disabled={!!busy} className={`${cls.btn} ${cls.primary} h-10`}>{busy === 'save' && spin} Guardar minhas correções nesta VSL</button>}
        <span className={`${cls.help} flex-1 min-w-[220px]`} role="status">
          {busy === 'read' ? 'A IA está lendo a VSL. Costuma levar menos de um minuto.'
            : !enough ? 'Transcreva um vídeo ou cole a transcrição acima para liberar a leitura.'
            : reading ? `Lida em ${when(reading.at)}${reading.cost ? ` · custou ${usd(reading.cost)}` : ''}${reading.edited ? ' · com correções suas' : ''}. Fica guardada com ${reading.name ? `"${reading.name}"` : 'esta transcrição'}.`
            : `Confira o texto da transcrição antes. A IA preenche tudo abaixo, menos as palavras-chave.${cost !== null ? ` Custo estimado: ${usd(cost)}.` : ''}`}
        </span>
      </div>
      {!reading && enough && !keywords.trim() && busy !== 'read' && <p className={cls.help}>Com as palavras-chave preenchidas, a IA escolhe a dor e a solução da VSL que mais combinam com elas.</p>}
      {reading && !!keywords.trim() && keywords.trim() !== reading.keywords && <Notice>As palavras-chave mudaram depois desta leitura. Para a dor e a solução acompanharem, use “Ler a VSL de novo”.</Notice>}
      {kept.length > 0 && <Notice>Mantive o que você já tinha escrito em: {names(kept)}. <button type="button" onClick={onReplace} className="text-brand-text underline font-medium">Trocar pelo que está na VSL</button></Notice>}
      {old && <Notice>Esta leitura é de antes da parte “Estratégia da copy”. Use “Ler a VSL de novo” para preencher os dados novos.</Notice>}
      {reading && !old && (missing.length
        ? <Notice tone="warn">A VSL não traz: <strong>{names(missing)}</strong>. Preencha à mão se souber, ou deixe em branco.</Notice>
        : <Notice tone="ok">Todos os dados estão preenchidos. Confira antes de seguir.</Notice>)}
      <ErrorBox text={error} />
    </div>
  );
}

/** Um dado da leitura, com o aviso de onde ele veio. */
export function CampoVsl({ k, values, reading, onChange, placeholder }: { k: VslKey; values: VslValues; reading: SavedReading | null; onChange: (v: string) => void; placeholder?: string }) {
  const f = VSL_FIELDS.find(x => x.key === k)!;
  const help = !reading || (reading.v || 1) < READING_VERSION ? '' : !values[k].trim() ? <span className="text-warn">A VSL não traz este dado.</span>
    : reading.guessed.includes(k) && values[k] === reading.fields[k] ? <span className="text-warn">A IA deduziu: não está dito assim na VSL. Confira.</span> : '';
  return (
    <Field label={`${f.label}${k === 'niche' ? ' *' : ''}`} help={help}>
      {'long' in f ? <Area rows={3} value={values[k]} onChange={onChange} placeholder={placeholder} /> : <Text value={values[k]} onChange={onChange} placeholder={placeholder} />}
    </Field>
  );
}
