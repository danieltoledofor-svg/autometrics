"use client";

import React, { useState } from 'react';
import { Copy, Loader2, Plus, Trash2 } from 'lucide-react';
import { cls, ErrorBox, Seg, post, Field, Text, Area, FileText, Notice } from './shared';

type Pair = { from: string; to: string };

/**
 * Clonador: abre a página pelo endereço (ou pelo HTML colado), sugere as
 * trocas de domínio, nome e links, troca a VTurb, tira os rastreios do dono
 * original e coloca o script do Autometrics.
 */
export function Clonador({ onCreated }: { onCreated: (id: string) => void }) {
  const [kind, setKind] = useState<'clone' | 'ecom'>('clone');
  const [url, setUrl] = useState('');
  const [pasted, setPasted] = useState('');
  const [read, setRead] = useState<any>(null);
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [pairs, setPairs] = useState<Pair[]>([]);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [vturb, setVturb] = useState('');
  const [trackers, setTrackers] = useState<string[]>([]);
  const [busy, setBusy] = useState<'' | 'read' | 'save'>('');
  const [error, setError] = useState('');

  const doRead = async () => {
    setBusy('read'); setError('');
    const { ok, body } = await post({ action: 'clone_read', url: url.trim(), html: pasted });
    setBusy('');
    if (!ok) { setError(body.error || 'Não foi possível abrir a página.'); return; }
    setRead(body);
    setName(body.title || body.domain || 'Página clonada');
    setTitle(body.title || '');
    setPairs([
      ...(body.domain ? [{ from: body.domain, to: '' }] : []),
      ...(body.brand && body.brand !== body.domain ? [{ from: body.brand, to: '' }] : []),
    ]);
    setLinks({});
    setTrackers((body.trackers || []).map((t: any) => t.id));
  };

  const save = async () => {
    setBusy('save'); setError('');
    const replacements = [
      ...Object.entries(links).filter(([, to]) => to.trim()).map(([from, to]) => ({ from, to: to.trim() })),
      ...pairs.filter(p => p.from.trim() && p.to.trim()),
    ];
    const { ok, body } = await post({
      action: 'clone_save', kind, html: read.html, sourceUrl: read.sourceUrl, name, title, replacements, vturb, removeTrackers: trackers,
    });
    setBusy('');
    if (!ok) { setError(body.error || 'Não foi possível clonar.'); return; }
    onCreated(body.id);
  };

  return (
    <div className="grid gap-4">
      <div className={`${cls.card} p-4 grid gap-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Seg label="Tipo de página" value={kind} onChange={setKind} options={[{ key: 'clone', label: 'Página de topo (bridge, VSL…)' }, { key: 'ecom', label: 'Página de e-com' }]} />
          <span className={cls.help}>Na publicação, as imagens são copiadas para a sua Hostinger.</span>
        </div>
        <Field label="Endereço da página para clonar" help="Pode ser uma página sua ou de outro site.">
          <div className="flex gap-2">
            <Text value={url} onChange={setUrl} placeholder="https://dominio.com/pagina/" />
            <button onClick={doRead} disabled={busy !== '' || (!url.trim() && !pasted.trim())} className={`${cls.btn} ${cls.primary} h-10`}>
              {busy === 'read' ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />} Ler página
            </button>
          </div>
        </Field>
        <details>
          <summary className="text-[13px] text-brand-text cursor-pointer">O site bloqueia? Cole ou envie o HTML</summary>
          <div className="grid gap-2 mt-3">
            <FileText label="Enviar arquivo .html" accept=".html,.htm,.txt" onText={t => setPasted(t)} />
            <Area rows={5} value={pasted} onChange={setPasted} placeholder="<!DOCTYPE html>…" />
            <span className={cls.help}>Com o endereço preenchido também, os caminhos relativos (imagens, CSS) passam a apontar para ele.</span>
          </div>
        </details>
      </div>

      <ErrorBox text={error} />

      {read && <>
        <div className={`${cls.card} p-4 grid sm:grid-cols-2 gap-4`}>
          <h2 className={`${cls.h2} sm:col-span-2`}>Página lida{read.domain ? ` de ${read.domain}` : ''} · {Math.round(read.size / 1024)} KB · {read.images} imagens</h2>
          <Field label="Nome da página (só para você)"><Text value={name} onChange={setName} /></Field>
          <Field label="Título da aba do navegador"><Text value={title} onChange={setTitle} /></Field>
        </div>

        <div className={`${cls.card} p-4 grid gap-3`}>
          <div>
            <h2 className={cls.h2}>Trocar textos</h2>
            <p className={cls.help}>Domínio, nome do produto, nome do modelo… Troca em toda a página, inclusive dentro de links.</p>
          </div>
          {pairs.map((p, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-center">
              <Text value={p.from} onChange={v => setPairs(l => l.map((x, j) => (j === i ? { ...x, from: v } : x)))} placeholder="Texto atual" />
              <Text value={p.to} onChange={v => setPairs(l => l.map((x, j) => (j === i ? { ...x, to: v } : x)))} placeholder="Trocar por" />
              <button onClick={() => setPairs(l => l.filter((_, j) => j !== i))} aria-label="Tirar esta troca" className={`${cls.btn} ${cls.quiet} w-8 px-0 justify-center`}><Trash2 size={15} aria-hidden="true" /></button>
            </div>
          ))}
          <button onClick={() => setPairs(l => [...l, { from: '', to: '' }])} className={`${cls.btn} ${cls.secondary} w-fit`}><Plus size={15} aria-hidden="true" /> Outra troca</button>
        </div>

        <div className={`${cls.card} p-4 grid gap-3`}>
          <div>
            <h2 className={cls.h2}>Player da VTurb</h2>
            <p className={cls.help}>{read.vturb.length ? `Achei o player na página (${read.vturb.length} ${read.vturb.length === 1 ? 'trecho' : 'trechos'}). Cole o código novo para trocar; em branco, fica o atual.` : 'Não achei player da VTurb nesta página. Se colar um código, ele entra logo abaixo do título.'}</p>
          </div>
          {read.vturb[0] && <code className="text-[11px] text-ink-subtle bg-surface-2 rounded-lg p-2 break-all line-clamp-3">{read.vturb[0]}</code>}
          <Area rows={3} value={vturb} onChange={setVturb} placeholder="Código novo da VTurb (opcional)" />
        </div>

        {read.links.length > 0 && (
          <div className={`${cls.card} p-4 grid gap-3`}>
            <div>
              <h2 className={cls.h2}>Links da página</h2>
              <p className={cls.help}>Troque os links de compra, de checkout e das outras páginas do funil. Em branco, o link fica igual.</p>
            </div>
            <div className="grid gap-2 max-h-[420px] overflow-y-auto pr-1">
              {read.links.map((l: any) => (
                <div key={l.url} className="grid sm:grid-cols-2 gap-2 items-center border-t border-line pt-2 first:border-0 first:pt-0">
                  <div className="min-w-0">
                    <div className="text-[13px] text-ink truncate" title={l.url}>{l.url}</div>
                    <div className="text-xs text-ink-subtle truncate">{l.text || 'sem texto'} · {l.count}×</div>
                  </div>
                  <Text value={links[l.url] || ''} onChange={v => setLinks(cur => ({ ...cur, [l.url]: v }))} placeholder="Trocar por (opcional)" />
                </div>
              ))}
            </div>
          </div>
        )}

        <div className={`${cls.card} p-4 grid gap-3`}>
          <h2 className={cls.h2}>Rastreios</h2>
          {read.trackers.length ? read.trackers.map((t: any) => (
            <label key={t.id} className="flex items-center gap-2 text-[13px] text-ink-muted">
              <input type="checkbox" checked={trackers.includes(t.id)} onChange={e => setTrackers(cur => (e.target.checked ? [...cur, t.id] : cur.filter(x => x !== t.id)))} className="accent-[var(--brand,#5e6ad2)]" />
              Tirar {t.label} ({t.count})
            </label>
          )) : <p className={cls.help}>Nenhum rastreio de terceiros encontrado.</p>}
          <Notice tone="ok">O script do Autometrics entra sozinho no fim do &lt;head&gt;, com o seu código.</Notice>
        </div>

        <div className="flex items-center gap-3">
          <button onClick={save} disabled={busy !== ''} className={`${cls.btn} ${cls.primary} h-10 px-5`}>
            {busy === 'save' ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />} Clonar e abrir
          </button>
          <span className={cls.help}>Depois você confere a prévia, ajusta o HTML e publica na Hostinger.</span>
        </div>
      </>}
    </div>
  );
}
