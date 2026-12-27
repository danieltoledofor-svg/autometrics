"use client";

import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, CloudUpload, Copy, Download, ExternalLink, FolderArchive, Link2, Loader2, Sparkles } from 'lucide-react';
import { VSL_TOKEN, cleanDomain, folderPath, folderSlug, funnelFolders, linkDomain, makeZip, needsVsl, pageAddress, resolveVsl, sameDomain } from '@/lib/pages/funnel';
import { finishPage } from '@/lib/pages/images';
import { api, cls, ErrorBox, Field, Notice, post, Text } from './shared';

export function saveFile(name: string, data: BlobPart, type = 'text/html') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Copia o HTML e mostra que copiou. */
export function CopyHtml({ html, disabled }: { html: () => string | null; disabled?: boolean }) {
  const [done, setDone] = useState('');
  const copy = async () => {
    const text = html();
    if (text === null) return;
    try { await navigator.clipboard.writeText(text); setDone('ok'); } catch { setDone('erro'); }
    setTimeout(() => setDone(''), 2500);
  };
  return (
    <button onClick={copy} disabled={disabled} className={`${cls.btn} ${cls.secondary}`}>
      {done === 'ok' ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
      <span aria-live="polite">{done === 'ok' ? 'Copiado' : done === 'erro' ? 'O navegador não deixou copiar' : 'Copiar HTML'}</span>
    </button>
  );
}

/** O domínio pedido, se estiver na Hostinger. Nunca troca por outro em silêncio. */
export const pickSite = (sites: any[], wanted: string): string => (wanted ? sites.find(s => sameDomain(s.domain, wanted))?.domain || '' : sites[0]?.domain || '');

const state = (p: any) => (p.status === 'gerando' ? 'IA escrevendo' : p.status === 'erro' ? 'Falhou' : p.published_url ? 'Publicada' : 'Pronta, não publicada');

/** Parte Funil da página: a bridge ligada à página da VSL, e a saída das duas juntas. */
export function Funil({ page, html, vsl, bridges, vslAddress, pages, hosting, prepare, reload, onOpen, onCreate }: {
  page: any; html: string; vsl: any; bridges: any[]; vslAddress: string; pages: any[]; hosting: boolean;
  prepare: () => Promise<boolean>; reload: () => Promise<any>; onOpen: (id: string) => void; onCreate: (start: { kind: 'bridge' | 'vsl'; from: string }) => void;
}) {
  if (page.kind === 'vsl') return (
    <div className={`${cls.card} p-4 grid gap-3`}>
      <div>
        <h2 className={cls.h2}>Bridges que levam a esta página</h2>
        <p className={cls.help}>Para publicar ou baixar as duas juntas, abra a bridge.</p>
      </div>
      {bridges.map(b => (
        <button key={b.id} onClick={() => onOpen(b.id)} className="flex items-center gap-3 text-left rounded-lg border border-line px-3 py-2.5 hover:bg-surface-2">
          <span className="flex-1 min-w-0"><span className="block text-[14px] font-medium text-ink truncate">{b.name}</span><span className="block text-xs text-ink-subtle">{state(b)}</span></span>
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      ))}
      {!bridges.length && <p className="text-[13px] text-ink-muted">Nenhuma bridge ligada ainda.</p>}
      <button onClick={() => onCreate({ kind: 'bridge', from: page.id })} className={`${cls.btn} ${cls.primary} h-9 w-fit`}><Sparkles size={15} aria-hidden="true" /> Criar bridge para esta VSL</button>
    </div>
  );
  return <BridgeSide {...{ page, html, vsl, vslAddress, pages, hosting, prepare, reload, onOpen, onCreate }} />;
}

function BridgeSide({ page, html, vsl, vslAddress, pages, hosting, prepare, reload, onOpen, onCreate }: Omit<Parameters<typeof Funil>[0], 'bridges'>) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [choice, setChoice] = useState('');
  const [links, setLinks] = useState<any[] | null>(null);
  const [from, setFrom] = useState('');
  const [sites, setSites] = useState<any[] | null>(null);
  const link0 = page.inputs?.ctaUrl || '';
  const wanted = page.domain || vsl?.domain || cleanDomain(page.inputs?.domain || '') || linkDomain(link0);
  const { folder: folder0, sub: sub0 } = funnelFolders(page, vsl);
  const [domain, setDomain] = useState(wanted);
  const [folder, setFolder] = useState(folder0);
  const [sub, setSub] = useState(sub0);
  const [copyImages, setCopyImages] = useState(true);
  const [address, setAddress] = useState(page.inputs?.ctaUrl || '');
  const [done, setDone] = useState<any>(null);

  useEffect(() => { setFolder(folder0); setSub(sub0); }, [vsl?.id, folder0, sub0]);
  useEffect(() => {
    if (!hosting) return;
    api('/api/pages?view=sites').then(({ body }) => {
      setSites(body.sites || []);
      if (body.error) setError(body.error);
      setDomain(pickSite(body.sites || [], wanted));
    });
  }, [hosting, wanted]);
  // Enquanto a IA escreve a VSL, esta parte acompanha sozinha.
  useEffect(() => {
    if (vsl?.status !== 'gerando') return;
    const t = setInterval(reload, 6000);
    return () => clearInterval(t);
  }, [vsl?.status, reload]);

  const linked = needsVsl(html);
  // A VSL fica sempre dentro da pasta da bridge.
  const f = folderPath(folder), s = folderSlug(sub), vf = f && s ? `${f}/${s}` : '', d = cleanDomain(domain);
  const base = d || 'seudominio.com';
  const moved = d && vf && vsl?.published_url && vsl.published_url !== pageAddress(d, vf) ? vsl.published_url : '';
  const ready = linked && vsl?.status === 'pronta' && !!vsl.html && page.status === 'pronta';
  const options = pages.filter(p => ['vsl', 'clone'].includes(p.kind) && p.id !== page.id && p.status === 'pronta');

  const link = async () => {
    setBusy('link'); setError('');
    if (await prepare()) {
      const { ok, body } = await post({ action: 'link', id: page.id, vslId: choice, from });
      if (!ok) setError(body.error || 'Não foi possível ligar as páginas.');
      else if (body.links) { setLinks(body.links); setFrom(body.links[0]?.url || ''); }
      else { setLinks(null); setChoice(''); setFrom(''); await reload(); }
    }
    setBusy('');
  };
  const saveAddress = async () => {
    setBusy('address'); setError('');
    const { ok, body } = await post({ action: 'vsl_address', id: page.id, address });
    if (!ok) setError(body.error || 'Não foi possível guardar o endereço.'); else { setAddress(body.address); await reload(); }
    setBusy('');
  };
  const publish = async (confirmed = false) => {
    setBusy('publish'); setError(''); setDone(null);
    if (await prepare()) {
      const { ok, body } = await post({ action: 'publish_funnel', id: page.id, domain: d, folder: f, vslFolder: s, copyImages, confirm: confirmed });
      if (!ok) { setError(body.error || 'Não foi possível publicar.'); await reload(); }
      else if (body.confirm) { setBusy(''); if (confirm(body.confirm)) await publish(true); return; }
      else { setDone(body); await reload(); }
    }
    setBusy('');
  };
  // Sem domínio, o botão abre a pasta de dentro.
  const zip = () => saveFile(`${f}.zip`, makeZip([
    { path: `${f}/index.html`, text: resolveVsl(html, d ? pageAddress(d, vf) : `${s}/index.html`) },
    { path: `${vf}/index.html`, text: finishPage(vsl.html, vsl.inputs) },
  ]) as BlobPart, 'application/zip');

  return (
    <div className="grid gap-4">
      <div className={`${cls.card} p-4 grid gap-4`}>
        <div>
          <h2 className={cls.h2}>Ligação com a página da VSL</h2>
          <p className={cls.help}>Os botões da bridge abrem a VSL ligada. O endereço entra sozinho ao publicar, baixar ou copiar.</p>
        </div>
        {vsl && (
          <div className="grid sm:grid-cols-[1fr_auto_1fr] items-center gap-3">
            <div className="rounded-lg border border-line px-3 py-2.5 min-w-0"><span className="block text-xs text-ink-subtle">Bridge · {state(page)}</span><span className="block text-[14px] font-medium text-ink truncate">{page.name}</span></div>
            <ArrowRight size={18} className="text-ink-subtle rotate-90 sm:rotate-0 justify-self-center" aria-hidden="true" />
            <button onClick={() => onOpen(vsl.id)} className="rounded-lg border border-line px-3 py-2.5 min-w-0 text-left hover:bg-surface-2">
              <span className="text-xs text-ink-subtle flex items-center gap-1.5">{vsl.status === 'gerando' && <Loader2 size={12} className="animate-spin" aria-hidden="true" />}Página da VSL · {state(vsl)}</span>
              <span className="block text-[14px] font-medium text-ink truncate">{vsl.name}</span>
            </button>
          </div>
        )}
        {vsl?.status === 'erro' && <Notice tone="warn">{vsl.notes} Use o botão <strong>Criar a página da VSL</strong> abaixo para tentar de novo.</Notice>}
        {vsl && !linked && page.status === 'pronta' && <Notice tone="warn">O HTML da bridge não tem mais a marca {VSL_TOKEN} nos botões. Ligue a VSL de novo abaixo ou coloque a marca no HTML.</Notice>}

        <div className="grid sm:grid-cols-2 gap-4 items-start">
          <Field label={vsl ? 'Trocar a página da VSL' : 'Usar uma página da VSL que já existe'}>
            <select value={choice} onChange={e => { setChoice(e.target.value); setLinks(null); setFrom(''); }} className={`${cls.input} h-10 w-full`}>
              <option value="">{options.length ? 'Escolha a página' : 'Nenhuma página da VSL pronta'}</option>
              {options.map(p => <option key={p.id} value={p.id}>{p.name}{p.kind === 'clone' ? ' (clone)' : ''}</option>)}
            </select>
          </Field>
          {links && links.length > 0 && (
            <Field label="Qual link da bridge é o botão?" help="Esse link passa a abrir a página da VSL.">
              <select value={from} onChange={e => setFrom(e.target.value)} className={`${cls.input} h-10 w-full`}>
                {links.map(l => <option key={l.url} value={l.url}>{(l.text || 'sem texto').slice(0, 40)} · {l.url.slice(0, 70)}</option>)}
              </select>
            </Field>
          )}
        </div>
        {links && !links.length && <Notice tone="warn">Esta bridge não tem nenhum link com endereço completo. Na parte HTML, coloque {VSL_TOKEN} no href do botão, salve e ligue de novo.</Notice>}
        <div className="flex flex-wrap gap-2">
          {choice && <button onClick={link} disabled={busy !== ''} className={`${cls.btn} ${cls.primary} h-9`}>{busy === 'link' ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Link2 size={15} aria-hidden="true" />} {links?.length ? 'Usar este link' : 'Ligar esta VSL'}</button>}
          {(!vsl || vsl.status === 'erro') && <button onClick={() => onCreate({ kind: 'vsl', from: page.id })} className={`${cls.btn} ${choice ? cls.secondary : cls.primary} h-9`}><Sparkles size={15} aria-hidden="true" /> Criar a página da VSL com os dados desta bridge</button>}
        </div>
        <ErrorBox text={error} />
      </div>

      {vsl && linked && (
        <div className={`${cls.card} p-4 grid gap-4`}>
          <div>
            <h2 className={cls.h2}>Onde as duas páginas ficam</h2>
            <p className={cls.help}>{hosting ? 'A VSL fica dentro da pasta da bridge, e os botões já saem com o endereço dela.' : 'Sem a Hostinger ligada, baixe os arquivos e suba na sua hospedagem. Para enviar direto, ligue em Hostinger e custo.'}</p>
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            <Field label="Domínio" help={hosting ? (sites && !domain && wanted ? `${wanted} não está na sua Hostinger.` : '') : 'Pode ficar em branco: os botões abrem a pasta da VSL que vai dentro da pasta da bridge.'}>
              {hosting && (sites === null || sites.length > 0)
                ? <select value={domain} onChange={e => setDomain(e.target.value)} disabled={!sites} className={`${cls.input} h-10 w-full`}>{!sites ? <option>Carregando…</option> : !domain && <option value="">Escolha o domínio</option>}{sites?.map(x => <option key={x.domain} value={x.domain}>{x.domain}{x.enabled ? '' : ' (suspenso)'}</option>)}</select>
                : <Text value={domain} onChange={setDomain} placeholder="seudominio.com" />}
            </Field>
            <Field label="Pasta da bridge"><Text value={folder} onChange={setFolder} /></Field>
            <Field label="Pasta da VSL, dentro da pasta da bridge"><Text value={sub} onChange={setSub} placeholder="vsl" /></Field>
          </div>
          {f && s && (
            <dl className="rounded-lg border border-line bg-surface-2 px-3 py-2.5 grid sm:grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[13px]">
              <dt className="text-ink-subtle">Bridge</dt><dd className="text-ink break-all">{pageAddress(base, f)}</dd>
              <dt className="text-ink-subtle">VSL (link dos botões)</dt><dd className="text-ink break-all">{pageAddress(base, vf)}</dd>
            </dl>
          )}
          {moved && <Notice tone="warn">Hoje a VSL está em <span className="break-all">{moved}</span>. Ao publicar, ela vai para o endereço acima e os botões mudam junto. A pasta antiga continua na Hostinger até você apagar por lá.</Notice>}
          {hosting && <label className="flex items-center gap-2 text-[13px] text-ink-muted"><input type="checkbox" checked={copyImages} onChange={e => setCopyImages(e.target.checked)} /> Copiar as imagens para a Hostinger ao publicar</label>}
          <div className="flex flex-wrap items-center gap-2">
            {hosting && <button onClick={() => publish()} disabled={busy !== '' || !ready || !d || !vf} className={`${cls.btn} ${cls.primary} h-10 px-5`}>{busy === 'publish' ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <CloudUpload size={16} aria-hidden="true" />} Publicar as duas na Hostinger</button>}
            <button onClick={zip} disabled={!ready || !vf} className={`${cls.btn} ${hosting ? cls.secondary : cls.primary} h-10 px-5`}><FolderArchive size={16} aria-hidden="true" /> Baixar as duas (.zip)</button>
            {!ready && <span className={cls.help}>{vsl.status === 'gerando' ? 'Espere a IA terminar a página da VSL.' : 'As duas páginas precisam estar prontas.'}</span>}
          </div>
          {done && <Notice tone="ok">{[['Bridge', done.bridge], ['VSL', done.vsl]].map(([n, r]: any) => <span key={n} className="block">{n}: <a href={r.url} target="_blank" rel="noopener noreferrer" className="underline font-medium inline-flex items-center gap-1 break-all">{r.url} <ExternalLink size={13} aria-hidden="true" /></a>{r.skipped ? ` · ${r.skipped} imagens ficaram no endereço original` : ''}</span>)}</Notice>}
          {done?.staleBridges?.length > 0 && <Notice tone="warn">Estas bridges usam a mesma VSL e continuam abrindo a cópia anterior dela: {done.staleBridges.join(', ')}. Para atualizar, publique cada uma de novo.</Notice>}
          <div className="grid sm:grid-cols-2 gap-3 border-t border-line pt-4">
            {[{ t: 'Só a bridge', h: d && vf && !(link0 && !sameDomain(linkDomain(link0), d)) ? resolveVsl(html, pageAddress(d, vf)) : vslAddress ? resolveVsl(html, vslAddress) : null, n: f }, { t: 'Só a VSL', h: vsl.html ? finishPage(vsl.html, vsl.inputs) : null, n: vf }].map(x => (
              <div key={x.t} className="grid gap-2 content-start">
                <span className="text-[13px] font-medium text-ink">{x.t}</span>
                <div className="flex flex-wrap gap-2">
                  <CopyHtml html={() => x.h} disabled={!x.h} />
                  <button onClick={() => x.h && saveFile(`${x.n.replace(/\//g, '-') || 'pagina'}.html`, x.h)} disabled={!x.h} className={`${cls.btn} ${cls.secondary}`}><Download size={15} aria-hidden="true" /> Baixar .html</button>
                </div>
                {!x.h && <span className={cls.help}>{x.t === 'Só a bridge' ? 'Preencha o domínio para o botão sair com o endereço certo.' : 'A página ainda não está pronta.'}</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      {linked && (
        <details className={`${cls.card} p-4`} open={!vsl}>
          <summary className="text-[13px] font-medium text-ink cursor-pointer">{vsl ? 'A VSL está fora do Autometrics? Usar outro link nos botões' : 'Mudar o link dos botões'}</summary>
          <div className="grid gap-3 mt-3">
            <Field label="Link dos botões (endereço da VSL)" help="Vale ao publicar, baixar ou copiar só a bridge. Ao publicar a VSL pelo Autometrics, o endereço dela entra no lugar deste."><Text value={address} onChange={setAddress} placeholder="https://seudominio.com/bridge/vsl/" /></Field>
            <button onClick={saveAddress} disabled={busy !== '' || address === (page.inputs?.ctaUrl || '')} className={`${cls.btn} ${cls.secondary} w-fit`}>Guardar endereço</button>
          </div>
        </details>
      )}
    </div>
  );
}
