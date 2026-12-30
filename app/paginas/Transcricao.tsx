"use client";

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Trash2, Video, X } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { extractAudio, PART_SIZE } from '@/lib/pages/audio';
import { api, cls, ErrorBox, Field, Notice, Text, usd, when } from './shared';

/**
 * Vídeo da VSL vira texto (AssemblyAI). O áudio é separado aqui no navegador e
 * só ele sobe, em pedaços; a transcrição segue no servidor e fica guardada.
 */

const ROUTE = '/api/pages/transcribe';
const call = (body: any) => api(ROUTE, { method: 'POST', body: JSON.stringify(body) });
const mbs = (n: number) => `${(n / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} MB`;
const minutes = (s?: number | null) => (s ? `${Math.max(1, Math.round(s / 60))} min` : '');
const running = (i: any) => i.status === 'enviando' || i.status === 'transcrevendo';

async function sendPart(id: string, part: number, data: Blob, signal: AbortSignal) {
  for (let attempt = 0; ; attempt++) {
    let message = 'A conexão caiu durante o envio. Tente de novo.', retry = true;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(`${ROUTE}?id=${id}&part=${part}`, { method: 'PUT', body: data, signal, headers: { 'Content-Type': 'application/octet-stream', Authorization: `Bearer ${session?.access_token || ''}` } });
      if (res.ok) return;
      message = (await res.json().catch(() => ({}))).error || `O servidor recusou o envio (erro ${res.status}).`;
      retry = res.status >= 500 || res.status === 429;
    } catch (e) { if (signal.aborted) throw e; }
    if (!retry || attempt >= 4) throw new Error(message);
    await new Promise(r => setTimeout(r, 1000 * 2 ** attempt));
  }
}

/** refresh: muda quando uma leitura é guardada, para a lista mostrar qual VSL já foi lida. */
export function Transcricao({ value, onText, onSettings, refresh = '' }: { value: string; onText: (text: string, item: any) => void; onSettings: () => void; refresh?: string }) {
  const [info, setInfo] = useState<any>(null);
  const [step, setStep] = useState<{ label: string; ratio: number } | null>(null);
  const [waiting, setWaiting] = useState('');            // a transcrição pedida agora, que vai para o campo
  const [ready, setReady] = useState<any>(null);         // pronta, mas o campo já tinha texto
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const abort = useRef<AbortController | null>(null);
  const field = useRef(value);
  field.current = value;

  const load = useCallback(async () => {
    const { ok, body } = await api(ROUTE);
    if (ok) setInfo(body); else setInfo({ error: body.error || 'Não foi possível abrir a transcrição de vídeo.' });
  }, []);
  useEffect(() => { load(); }, [load, refresh]);

  const use = (item: any) => {
    onText(item.text, item); setReady(null);
    setDone(`Transcrição de "${item.name}" no campo abaixo${item.duration_s ? `: ${minutes(item.duration_s)} de vídeo` : ''}${item.cost_usd ? `, custo estimado ${usd(Number(item.cost_usd))}` : ''}.${item.analysis ? ' A leitura guardada desta VSL preencheu o cluster.' : ' Confira o texto e peça a leitura da VSL logo abaixo.'}`);
  };

  // Acompanha o que está em andamento, inclusive o que ficou de uma visita anterior.
  const items: any[] = info?.items || [];
  const pending = [...new Set([...items.filter(running).map(i => i.id), ...(waiting ? [waiting] : [])])].join(',');
  useEffect(() => {
    if (!pending) return;
    let live = true;
    const timer = setInterval(async () => {
      for (const id of pending.split(',')) {
        const { ok, body } = await api(`${ROUTE}?id=${id}`).catch(() => ({ ok: false, body: {} as any }));
        if (!live) return;
        if (!ok || running(body.item)) continue;
        if (id === waiting) {
          setWaiting('');
          if (body.item.status === 'erro') setError(body.item.error);
          else if (field.current.trim()) setReady(body.item);
          else use(body.item);
        }
        load();
      }
    }, 5000);
    return () => { live = false; clearInterval(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, waiting, load]);

  const begin = () => { setError(''); setDone(''); setReady(null); };

  const sendFile = async (file: File) => {
    begin();
    const ctl = new AbortController();
    abort.current = ctl;
    const leaving = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', leaving);
    let id = '';
    try {
      setStep({ label: 'Separando o áudio do vídeo', ratio: 0 });
      const audio = await extractAudio(file, ratio => setStep({ label: 'Separando o áudio do vídeo', ratio }), ctl.signal);
      ctl.signal.throwIfAborted();
      const label = `Enviando só o áudio (${mbs(audio.size)} de um arquivo de ${mbs(file.size)})`;
      setStep({ label, ratio: 0 });
      const started = await call({ action: 'start', name: file.name, size: audio.size });
      if (!started.ok) throw new Error(started.body.error || 'Não foi possível começar o envio.');
      id = started.body.id;
      const total = Math.ceil(audio.size / PART_SIZE);
      let next = 0, sent = 0;
      const lane = async () => {
        while (next < total) {
          const n = next++;
          await sendPart(id, n, audio.slice(n * PART_SIZE, (n + 1) * PART_SIZE), ctl.signal);
          setStep({ label, ratio: ++sent / total });
        }
      };
      try { await Promise.all([lane(), lane(), lane()]); }
      catch (e) { next = total; throw e; }
      const end = await call({ action: 'finish', id });
      if (!end.ok) throw new Error(end.body.error || 'Não foi possível terminar o envio.');
      setWaiting(id);
    } catch (e: any) {
      if (id) await call({ action: 'delete', id });
      setError(ctl.signal.aborted ? 'Envio cancelado.' : e?.message || 'Não foi possível enviar o vídeo.');
    } finally {
      window.removeEventListener('beforeunload', leaving);
      abort.current = null;
      setStep(null);
      load();
    }
  };

  const sendLink = async () => {
    begin();
    setStep({ label: 'Pedindo a transcrição', ratio: 0 });
    const { ok, body } = await call({ action: 'url', url: link });
    setStep(null);
    if (ok) { setWaiting(body.id); setLink(''); } else setError(body.error || 'Não foi possível pedir a transcrição.');
    load();
  };

  const open = async (id: string) => {
    if (!id) return;
    begin();
    const { ok, body } = await api(`${ROUTE}?id=${id}`);
    if (!ok) { setError(body.error); return; }
    if (field.current.trim()) setReady(body.item); else use(body.item);
  };
  const remove = async (item: any) => {
    if (!confirm(`Apagar a transcrição de "${item.name}"?${item.analyzed ? ' A leitura da VSL sai junto.' : ''} Para ter o texto de novo, será preciso transcrever e pagar outra vez.`)) return;
    const { ok, body } = await call({ action: 'delete', id: item.id });
    if (!ok) setError(body.error || 'Não foi possível apagar.');
    if (ready?.id === item.id) setReady(null);
    load();
  };

  if (!info) return null;
  if (info.error) return <Notice tone="warn">Transcrição de vídeo: {info.error}</Notice>;
  if (!info.connected) return <Notice>Dá para transcrever direto do vídeo. Antes, cole a chave da AssemblyAI em <button onClick={onSettings} className="text-brand-text underline font-medium">Hostinger e custo</button>.</Notice>;

  const busy = !!step || !!waiting;
  return (
    <div className="rounded-xl border border-line bg-surface-2 p-3 grid gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className={`${cls.btn} ${cls.primary} h-10 ${busy ? 'opacity-50 pointer-events-none' : 'cursor-pointer'} focus-within:ring-2 focus-within:ring-brand`}>
          <Video size={16} aria-hidden="true" /> Transcrever um vídeo
          <input type="file" disabled={busy} accept="video/*,audio/*,.mkv,.mov,.ts" className="sr-only" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) sendFile(f); }} />
        </label>
        <div className="flex-1 min-w-[240px]"><Field label="Ou o link direto do arquivo de vídeo"><Text value={link} onChange={setLink} placeholder="https://…/video.mp4" /></Field></div>
        <button onClick={sendLink} disabled={busy || !link.trim()} className={`${cls.btn} ${cls.secondary} h-10`}>Transcrever o link</button>
      </div>
      <p className={cls.help}>Pode ser vídeo de vários GB: o áudio é separado no seu computador e só ele é enviado. Custa perto de US$ 0,21 por hora de vídeo.</p>

      {step && (
        <div className="grid gap-1.5" role="status">
          <div className="flex items-center gap-2 text-[13px] text-ink">
            <Loader2 size={14} className="animate-spin shrink-0" aria-hidden="true" />
            <span className="min-w-0">{step.label}{step.ratio > 0 ? `: ${Math.floor(step.ratio * 100)}%` : '…'}</span>
            {abort.current && <button onClick={() => abort.current?.abort()} className={`${cls.btn} ${cls.quiet} ml-auto`}><X size={14} aria-hidden="true" /> Cancelar</button>}
          </div>
          <div className="h-1.5 rounded-full bg-surface-3 overflow-hidden"><div className="h-full bg-brand" style={{ width: `${Math.round(step.ratio * 100)}%` }} /></div>
          {abort.current && <span className={cls.help}>Deixe esta aba aberta até o envio terminar.</span>}
        </div>
      )}
      {waiting && !step && <div role="status" className="flex items-center gap-2 text-[13px] text-ink"><Loader2 size={14} className="animate-spin" aria-hidden="true" /> A AssemblyAI está transcrevendo. Leva alguns minutos, e o texto entra sozinho no campo. Se você sair, ele fica guardado aqui.</div>}
      {ready && (
        <Notice>
          A transcrição de <strong>{ready.name}</strong> está pronta, mas o campo já tem texto.{' '}
          <button onClick={() => use(ready)} className="text-brand-text underline font-medium">Trocar pelo texto do vídeo</button>{' · '}
          <button onClick={() => setReady(null)} className="underline">Manter o que está no campo</button>
        </Notice>
      )}
      {done && <Notice tone="ok">{done}</Notice>}
      <ErrorBox text={error} />

      {items.length > 0 && (
        <details>
          <summary className="text-[13px] text-brand-text cursor-pointer">Vídeos já transcritos ({items.filter(i => i.status === 'pronta').length})</summary>
          <ul className="grid gap-1 mt-2">
            {items.map(i => (
              <li key={i.id} className="flex items-center gap-3 text-[13px]">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-ink" title={i.name}>{i.name}</span>
                  <span className={`text-xs ${i.status === 'erro' ? 'text-neg' : 'text-ink-subtle'}`}>
                    {when(i.created_at)} · {i.status === 'pronta' ? [minutes(i.duration_s), i.language, i.cost_usd ? usd(Number(i.cost_usd)) : '', i.analyzed ? 'VSL lida' : ''].filter(Boolean).join(' · ') : i.status === 'erro' ? i.error : i.status === 'enviando' ? 'enviando' : 'transcrevendo'}
                  </span>
                </span>
                {i.status === 'pronta' && <button onClick={() => open(i.id)} className={`${cls.btn} ${cls.secondary}`}>Usar</button>}
                {!running(i) && <button onClick={() => remove(i)} aria-label={`Apagar a transcrição de ${i.name}`} className={`${cls.btn} ${cls.quiet} w-8 px-0 justify-center hover:text-neg`}><Trash2 size={14} aria-hidden="true" /></button>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/** Cartão da chave, na parte "Hostinger e custo". */
export function ChaveAssembly() {
  const [info, setInfo] = useState<any>(null);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => { const { ok, body } = await api(ROUTE); setInfo(ok ? body : {}); if (!ok) setError(body.error || 'Não foi possível abrir a transcrição.'); }, []);
  useEffect(() => { load(); }, [load]);

  const save = async () => {
    setBusy(true); setError('');
    const { ok, body } = await call({ action: 'key_save', token });
    setBusy(false);
    if (!ok) { setError(body.error || 'Não foi possível guardar a chave.'); return; }
    setToken(''); load();
  };
  const remove = async () => {
    if (!confirm('Desligar a AssemblyAI? As transcrições já feitas continuam guardadas.')) return;
    const { ok, body } = await call({ action: 'key_remove' });
    if (!ok) setError(body.error || 'Não foi possível desligar.');
    load();
  };

  return (
    <div className={`${cls.card} p-4 grid gap-4`}>
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className={cls.h2}>AssemblyAI (transcrição de vídeo)</h2>
          <p className={cls.help}>Com a chave guardada, a VSL vira texto direto do vídeo na criação da página.</p>
        </div>
        {info?.connected && <span className={`${cls.tag} bg-pos/10 text-pos`}>Ligada desde {when(info.since)}</span>}
      </div>
      {info && (info.connected
        ? <button onClick={remove} className={`${cls.btn} ${cls.quiet} w-fit hover:text-neg`}>Desligar</button>
        : <div className="grid gap-3">
          <Field label="Chave da API da AssemblyAI" help="O Autometrics confere a chave com a AssemblyAI e guarda criptografada."><Text type="password" value={token} onChange={setToken} placeholder="Cole a chave aqui" /></Field>
          <button onClick={save} disabled={busy || token.trim().length < 20} className={`${cls.btn} ${cls.primary} h-9 w-fit`}>{busy && <Loader2 size={15} className="animate-spin" aria-hidden="true" />} Ligar AssemblyAI</button>
        </div>)}
      <ErrorBox text={error} />
    </div>
  );
}
