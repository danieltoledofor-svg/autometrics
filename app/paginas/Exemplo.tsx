"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Eye, FileText as FileIcon, Loader2, X } from 'lucide-react';
import { EXAMPLES, exampleHtml } from '@/lib/pages/examples';
import { cls, Seg, post } from './shared';

/**
 * Exemplo visual de um modelo de estrutura. Os padrão usam as páginas montadas
 * em lib/pages/examples.ts; os enviados pelo usuário mostram o próprio HTML.
 */

const cache = new Map<string, Promise<string | null>>();
/** HTML enviado pelo usuário, sem scripts nem <noscript>: abrir o exemplo não pode contar visita. */
function userHtml(key: string) {
  if (!cache.has(key)) {
    cache.set(key, post({ action: 'template_get', key }).then(({ ok, body }) => {
      if (!ok || !body.template?.html) { cache.delete(key); return null; }
      const doc = new DOMParser().parseFromString(body.template.html, 'text/html');
      doc.querySelectorAll('script, noscript, iframe, meta[http-equiv="refresh" i]').forEach(n => n.remove());
      const style = doc.createElement('style');
      style.textContent = 'a,button,form{pointer-events:none!important}';
      doc.head.appendChild(style);
      return `<!DOCTYPE html>${doc.documentElement.outerHTML}`;
    }).catch(() => { cache.delete(key); return null; }));
  }
  return cache.get(key)!;
}
/** Depois de editar ou apagar um modelo, o exemplo dele é lido de novo. */
export const forgetExample = (key: string) => { cache.delete(key); };

export const hasExample = (t: any) => !!EXAMPLES[t?.key] || !!t?.hasHtml;

function useHtml(t: any, labels: boolean, variant?: string) {
  const example = useMemo(() => EXAMPLES[t.key]?.(variant) || null, [t.key, variant]);
  const [own, setOwn] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (example || !t.hasHtml) return;
    let stop = false;
    userHtml(t.key).then(h => { if (!stop) setOwn(h); });
    return () => { stop = true; };
  }, [example, t.key, t.hasHtml]);
  const html = useMemo(() => (example ? exampleHtml(example, labels) : own), [example, labels, own]);
  return { example, html };
}

/** Página inteira desenhada na largura real e reduzida para caber no espaço. */
function Scaled({ html, width, title, scripts, frame }: { html: string; width: number; title: string; scripts?: boolean; frame?: React.Ref<HTMLIFrameElement> }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const scale = Math.min(1, size.w / width);
  return (
    <div ref={box} className="relative w-full h-full overflow-hidden bg-surface-3">
      {size.w > 0 && (
        <iframe ref={frame} title={title} srcDoc={html} sandbox={scripts ? 'allow-scripts' : ''} tabIndex={scripts ? 0 : -1}
          className={`absolute top-0 left-1/2 bg-white border-0 ${scripts ? '' : 'pointer-events-none'}`}
          style={{ width, height: size.h / scale, transform: `scale(${scale}) translateX(-50%)`, transformOrigin: '0 0' }} />
      )}
    </div>
  );
}

export function Miniatura({ t, variant }: { t: any; variant?: string }) {
  const { html } = useHtml(t, false, variant);
  if (html) return <Scaled html={html} width={760} title={`Miniatura: ${t.name}`} />;
  return (
    <div className="h-full grid place-content-center justify-items-center gap-2 p-3 text-center text-xs text-ink-subtle bg-surface-2">
      {t.hasHtml && html === undefined ? <Loader2 size={18} className="animate-spin" aria-label="Carregando" />
        : <><FileIcon size={20} aria-hidden="true" /> {t.hasHtml ? 'Não foi possível abrir o HTML' : 'Só instruções em texto, sem exemplo visual'}</>}
    </div>
  );
}

/** Escolha do modelo pelas miniaturas. No celular, a fila corre para o lado. */
export function EscolhaModelo({ options, value, onPick, onView, variant }: { options: any[]; value: string; onPick: (key: string) => void; onView: (t: any) => void; variant?: string }) {
  return (
    <div role="group" aria-label="Modelo de estrutura" className="flex gap-3 overflow-x-auto snap-x p-0.5 pb-2 sm:grid sm:grid-cols-3 lg:grid-cols-5 sm:overflow-visible">
      {options.map(t => {
        const on = t.key === value;
        return (
          <div key={t.key} className={`w-[200px] shrink-0 snap-start sm:w-auto sm:min-w-0 rounded-xl border overflow-hidden flex flex-col ${on ? 'border-brand ring-1 ring-brand bg-brand/10' : 'border-line-strong bg-surface-1'}`}>
            <button type="button" aria-pressed={on} onClick={() => onPick(t.key)} className="flex-1 flex flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand">
              <span className="relative block w-full h-[200px] border-b border-line" aria-hidden="true">
                <Miniatura t={t} variant={variant} />
                {on && <span className="absolute top-2 right-2 h-6 w-6 rounded-full bg-brand text-white grid place-items-center"><Check size={14} /></span>}
              </span>
              <span className="block px-3 pt-2.5 text-[13px] font-medium text-ink">{t.builtIn ? '' : '★ '}{t.name}</span>
            </button>
            {hasExample(t) && (
              <button type="button" onClick={() => onView(t)} aria-label={`Ver exemplo: ${t.name}`} className={`${cls.btn} m-2 justify-center bg-brand/15 text-brand-text hover:bg-brand/25`}>
                <Eye size={15} aria-hidden="true" /> Ver exemplo
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function JanelaExemplo({ t, initial, onClose, onUse }: { t: any; initial?: string; onClose: () => void; onUse?: (variant?: string) => void }) {
  const variants = useMemo(() => EXAMPLES[t.key]?.().variants, [t.key]);
  const [variant, setVariant] = useState(variants?.some(v => v.key === initial) ? initial! : variants?.[0]?.key || '');
  const [width, setWidth] = useState<'pc' | 'cel'>(() => (window.innerWidth < 768 ? 'cel' : 'pc'));
  const [part, setPart] = useState(-1);
  const { example, html } = useHtml(t, true, variant);
  const frame = useRef<HTMLIFrameElement>(null);
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.focus();
    return () => { document.body.style.overflow = overflow; before?.focus?.(); };
  }, []);
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { onClose(); return; }
    if (e.key !== 'Tab' || !dialog.current) return;
    const items = dialog.current.querySelectorAll<HTMLElement>('button, iframe');
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  const go = (i: number) => { setPart(i); frame.current?.contentWindow?.postMessage({ part: i }, '*'); };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center sm:p-6" onClick={onClose}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="exemplo-titulo" tabIndex={-1} onKeyDown={onKeyDown} onClick={e => e.stopPropagation()}
        className="w-full h-full max-w-[1240px] bg-surface-1 sm:border border-line-strong sm:rounded-2xl flex flex-col overflow-hidden focus:outline-none">
        <div className="flex items-start gap-3 px-4 sm:px-6 pt-4 pb-3">
          <div className="flex-1 min-w-0">
            <h2 id="exemplo-titulo" className={cls.h2}>{t.name}</h2>
            <p className={cls.help}>{example ? 'Exemplo da estrutura. A IA escreve o texto e escolhe as cores conforme o seu produto.' : 'Página que você enviou, sem os scripts. Vídeos e partes que dependem deles podem não aparecer.'}</p>
          </div>
          <button onClick={onClose} aria-label="Fechar" className={`${cls.btn} ${cls.quiet} w-8 px-0 justify-center`}><X size={17} aria-hidden="true" /></button>
        </div>
        <div className="flex flex-wrap gap-2 px-4 sm:px-6 pb-3 border-b border-line">
          <Seg label="Tamanho da tela" value={width} onChange={v => { setWidth(v); setPart(-1); }} options={[{ key: 'pc', label: 'Computador' }, { key: 'cel', label: 'Celular' }]} />
          {variants && <Seg label="Versão" value={variant} onChange={v => { setVariant(v); setPart(-1); }} options={variants} />}
        </div>
        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
          <div className="flex-1 min-h-0 min-w-0 flex justify-center bg-surface-3">
            <div className={`h-full w-full ${width === 'cel' ? 'max-w-[390px]' : ''}`}>
              {html ? <Scaled key={`${width}-${variant}`} html={html} width={width === 'pc' ? 1000 : 390} title={`Exemplo: ${t.name}`} scripts={!!example} frame={frame} />
                : <div className="h-full grid place-items-center text-[13px] text-ink-subtle">{html === undefined ? <Loader2 className="animate-spin" aria-label="Carregando" /> : 'Não foi possível abrir o exemplo.'}</div>}
            </div>
          </div>
          {example && (
            <div className="md:w-[300px] shrink-0 max-h-[30vh] md:max-h-none overflow-y-auto border-t md:border-t-0 md:border-l border-line p-3">
              <h3 className="px-2 pb-1 text-xs font-medium text-ink-subtle">Partes da página, na ordem</h3>
              <ol>
                {example.parts.map((x, i) => (
                  <li key={`${variant}-${i}`}>
                    <button onClick={() => go(i)} aria-current={part === i ? 'true' : undefined} className={`w-full text-left flex gap-2.5 rounded-lg px-2 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${part === i ? 'bg-brand/15' : 'hover:bg-surface-2'}`}>
                      <span className="text-[13px] font-medium text-brand-text tabular-nums w-5 shrink-0">{i + 1}</span>
                      <span><span className="block text-[13px] font-medium text-ink">{x.title}</span><span className="block text-xs text-ink-subtle">{x.about}</span></span>
                    </button>
                  </li>
                ))}
              </ol>
              {example.note && <p className="mt-2 mx-2 pt-2 border-t border-line text-xs text-ink-muted">{example.note}</p>}
            </div>
          )}
        </div>
        {onUse && (
          <div className="flex justify-end gap-2 px-4 sm:px-6 py-3 border-t border-line">
            <button onClick={onClose} className={`${cls.btn} ${cls.quiet} h-9`}>Voltar</button>
            <button onClick={() => onUse(variant)} className={`${cls.btn} ${cls.primary} h-9`}><Check size={15} aria-hidden="true" /> Usar este modelo</button>
          </div>
        )}
      </div>
    </div>
  );
}
