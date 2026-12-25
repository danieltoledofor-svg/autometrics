"use client";

import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CloudUpload, Copy, Download, ExternalLink, Loader2, Monitor, Save, Smartphone, Trash2, Wand2 } from 'lucide-react';
import { cleanDomain, folderSlug as slug, needsVsl, resolveVsl } from '@/lib/pages/funnel';
import { removeTrackers } from '@/lib/pages/html';
import { Funil, CopyHtml, pickSite, saveFile } from './Funil';
import { api, cls, ErrorBox, Seg, post, usd, when, KIND_LABEL, Field, Text, areaCls, Notice } from './shared';

/** Prévia sem os scripts do Autometrics e da FlowTracking: abrir a prévia não pode virar visita. */
const previewHtml = (html: string) => removeTrackers(resolveVsl(html, '#'), ['flowtracking']).replace(/<script\b[^>]*\/am\.js[^>]*>\s*<\/script\s*>/gi, '');

export function Editor({ id, models, pages, hosting, onBack, onChanged, onOpen, onCreate }: { id: string; models: any[]; pages: any[]; hosting: boolean; onBack: () => void; onChanged: () => void; onOpen: (id: string) => void; onCreate: (start: { kind: 'bridge' | 'vsl'; from: string }) => void }) {
  const [page, setPage] = useState<any>(null);
  const [funnel, setFunnel] = useState<{ vsl: any; bridges: any[]; vslAddress: string }>({ vsl: null, bridges: [], vslAddress: '' });
  const [html, setHtml] = useState('');
  const [name, setName] = useState('');
  const [view, setView] = useState<'previa' | 'html' | 'auditoria' | 'funil' | 'publicar'>('previa');
  const [width, setWidth] = useState<'pc' | 'cel'>('pc');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [audit, setAudit] = useState<any>(null);
  const [auditModel, setAuditModel] = useState('google/gemini-3.8-flash');
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    const { ok, body } = await api(`/api/pages?id=${id}`);
    if (!ok) { setError(body.error || 'Não foi possível abrir a página.'); return null; }
    setPage(body.page);
    setFunnel({ vsl: body.vsl, bridges: body.bridges || [], vslAddress: body.vslAddress || '' });
    setHtml(body.page.html || '');
    setName(body.page.name || '');
    return body.page;
  }, [id]);

  useEffect(() => {
    let stop = false;
    let timer: any;
    const tick = async () => {
      const p = await load();
      if (!stop && p?.status === 'gerando') timer = setTimeout(tick, 5000);
      else if (p) onChanged();
    };
    tick();
    return () => { stop = true; clearTimeout(timer); };
  }, [load, onChanged]);

  const dirty = page && (html !== page.html || name !== page.name);
  const save = async () => {
    setSaving(true); setError('');
    const { ok, body } = await post({ action: 'save', id, name, html });
    setSaving(false);
    if (!ok) { setError(body.error || 'Não foi possível salvar.'); return false; }
    await load(); onChanged();
    return true;
  };

  const runAudit = async () => {
    setBusy('audit'); setError('');
    if (dirty) await post({ action: 'save', id, name, html });
    const { ok, body } = await post({ action: 'audit', id, model: auditModel });
    setBusy('');
    if (!ok) { setError(body.error || 'A auditoria falhou.'); return; }
    setAudit(body);
  };

  const duplicate = async () => {
    const { ok, body } = await post({ action: 'duplicate', id });
    if (ok) { onChanged(); window.location.hash = body.id; }
  };
  const remove = async () => {
    if (!confirm(`Apagar "${page.name}" do Autometrics? O que já foi publicado na Hostinger continua lá.`)) return;
    await post({ action: 'delete', id });
    onChanged(); onBack();
  };
  // Na bridge ligada, o HTML sai com o endereço da VSL; sem endereço ainda, a parte Funil resolve.
  const output = () => {
    if (!needsVsl(html)) return html;
    if (funnel.vslAddress) return resolveVsl(html, funnel.vslAddress);
    setView('funil');
    setError('A página da VSL ainda não tem endereço. Preencha o domínio aqui embaixo e use os botões desta parte.');
    return null;
  };
  const download = () => { const out = output(); if (out !== null) saveFile(`${slug(name) || 'pagina'}.html`, out); };
  const hasFunnel = ['bridge', 'clone', 'vsl'].includes(page?.kind);

  if (!page) return <div className="grid gap-3"><button onClick={onBack} className={`${cls.btn} ${cls.quiet} w-fit`}><ArrowLeft size={16} aria-hidden="true" /> Voltar</button><ErrorBox text={error} />{!error && <Loader2 className="animate-spin text-ink-subtle" aria-label="Carregando" />}</div>;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={onBack} className={`${cls.btn} ${cls.quiet}`}><ArrowLeft size={16} aria-hidden="true" /> Minhas páginas</button>
        <input value={name} onChange={e => setName(e.target.value)} aria-label="Nome da página" className="h-9 px-3 rounded-lg bg-transparent border border-transparent hover:border-line focus:border-line-strong text-[17px] font-semibold text-ink min-w-0 flex-1" />
        <span className={`${cls.tag} bg-surface-3 text-ink-subtle`}>{KIND_LABEL[page.kind] || page.kind}</span>
        {page.model && <span className={cls.help}>{page.model} · {usd(page.cost_usd)}</span>}
      </div>

      {page.status === 'gerando' && <Notice><span className="inline-flex items-center gap-2"><Loader2 size={15} className="animate-spin" aria-hidden="true" /> {page.notes?.startsWith('Na fila') ? page.notes : `A IA está escrevendo a página (${page.model}). Isso leva de 1 a 4 minutos;`} Esta tela atualiza sozinha.</span></Notice>}
      {page.status === 'erro' && <Notice tone="warn">{page.notes}</Notice>}
      {page.kind === 'bridge' && funnel.vsl?.status === 'gerando' && <Notice>{page.status === 'gerando' ? 'Depois da bridge, a IA escreve' : 'A IA está escrevendo'} a página da VSL ligada: <strong>{funnel.vsl.name}</strong>.</Notice>}
      {page.published_url && <Notice tone="ok">Publicada em <a href={page.published_url} target="_blank" rel="noopener noreferrer" className="underline font-medium">{page.published_url}</a> · {when(page.published_at)}</Notice>}
      {page.status === 'pronta' && page.notes && (
        <details className={`${cls.card} p-4`}>
          <summary className="text-[13px] font-medium text-ink cursor-pointer">Notas da IA: cluster, ganchos e avisos</summary>
          <pre className="mt-3 whitespace-pre-wrap text-[13px] text-ink-muted font-sans leading-relaxed">{page.notes}</pre>
        </details>
      )}
      <ErrorBox text={error} />

      {page.status !== 'gerando' && page.html && <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Seg label="Parte" value={view} onChange={setView} options={[{ key: 'previa', label: 'Prévia' }, { key: 'html', label: 'HTML' }, { key: 'auditoria', label: 'Auditar copy' }, ...(hasFunnel ? [{ key: 'funil' as const, label: 'Funil' }] : []), { key: 'publicar', label: 'Publicar' }]} />
          <div className="flex flex-wrap gap-2">
            {dirty && <button onClick={save} disabled={saving} className={`${cls.btn} ${cls.primary}`}>{saving ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Save size={15} aria-hidden="true" />} Salvar</button>}
            <CopyHtml html={output} />
            <button onClick={download} className={`${cls.btn} ${cls.secondary}`}><Download size={15} aria-hidden="true" /> Baixar .html</button>
            <button onClick={duplicate} className={`${cls.btn} ${cls.secondary}`}><Copy size={15} aria-hidden="true" /> Duplicar</button>
            <button onClick={remove} className={`${cls.btn} ${cls.quiet} hover:text-neg`}><Trash2 size={15} aria-hidden="true" /> Apagar</button>
          </div>
        </div>

        {view === 'previa' && (
          <div className="grid gap-2">
            <div className="flex items-center gap-2">
              <Seg label="Tamanho da prévia" value={width} onChange={setWidth} options={[{ key: 'pc', label: 'Computador' }, { key: 'cel', label: 'Celular' }]} />
              {width === 'pc' ? <Monitor size={16} className="text-ink-subtle" aria-hidden="true" /> : <Smartphone size={16} className="text-ink-subtle" aria-hidden="true" />}
              <span className={cls.help}>A prévia não conta como visita no rastreamento.</span>
            </div>
            <div className="rounded-xl border border-line bg-white overflow-hidden mx-auto w-full" style={{ maxWidth: width === 'cel' ? 400 : undefined }}>
              <iframe title="Prévia da página" srcDoc={previewHtml(html)} sandbox="allow-scripts allow-popups" className="w-full h-[75vh] bg-white" />
            </div>
          </div>
        )}

        {view === 'html' && (
          <div className="grid gap-2">
            <p className={cls.help}>Edite e salve. O script do Autometrics é conferido de novo ao salvar (fica sempre um só, com o seu código).{needsVsl(html) ? ' A marca {{URL_DA_VSL}} vira o endereço da página da VSL ao publicar, baixar ou copiar.' : ''}</p>
            <textarea value={html} onChange={e => setHtml(e.target.value)} spellCheck={false} className={`${areaCls} h-[70vh] text-[12px]`} aria-label="HTML da página" />
          </div>
        )}

        {view === 'auditoria' && (
          <div className={`${cls.card} p-4 grid gap-3`}>
            <p className={cls.help}>A IA lê a copy com a sua skill de auditoria (escorregador invisível) e a Master Copywriter, dá nota, aponta os erros e entrega as correções.</p>
            <div className="flex flex-wrap items-center gap-2">
              <select value={auditModel} onChange={e => setAuditModel(e.target.value)} className={`${cls.input} h-9`} aria-label="IA da auditoria">
                {models.map((m: any) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
              <button onClick={runAudit} disabled={busy === 'audit'} className={`${cls.btn} ${cls.primary} h-9`}>{busy === 'audit' ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Wand2 size={15} aria-hidden="true" />} Auditar copy</button>
              {audit && <span className={cls.help}>{audit.model} · {usd(audit.cost)}</span>}
            </div>
            {audit && <pre className="whitespace-pre-wrap text-[13px] text-ink-muted font-sans leading-relaxed">{audit.audit}</pre>}
          </div>
        )}

        {view === 'funil' && <Funil page={page} html={html} {...funnel} pages={pages} hosting={hosting} prepare={async () => (dirty ? save() : true)} reload={load} onOpen={onOpen} onCreate={onCreate} />}

        {view === 'publicar' && <Publish page={page} name={name} dirty={!!dirty} save={save} onDone={async () => { await load(); onChanged(); }} />}
      </>}
    </div>
  );
}

function Publish({ page, name, dirty, save, onDone }: { page: any; name: string; dirty: boolean; save: () => Promise<boolean>; onDone: () => void }) {
  const [sites, setSites] = useState<any[] | null>(null);
  const [connected, setConnected] = useState(true);
  const wanted = page.domain || cleanDomain(page.inputs?.domain || '');
  const [domain, setDomain] = useState(wanted);
  const [folder, setFolder] = useState(page.folder || page.inputs?.vslFolder || slug(name));
  const [copyImages, setCopyImages] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<any>(null);

  useEffect(() => {
    api('/api/pages?view=sites').then(({ body }) => {
      setConnected(body.connected !== false);
      setSites(body.sites || []);
      if (body.error) setError(body.error);
      setDomain(pickSite(body.sites || [], wanted));
    });
  }, [wanted]);

  const run = async (confirmed = false) => {
    setBusy(true); setError(''); setDone(null);
    if (dirty && !(await save())) { setBusy(false); return; }
    const { ok, body } = await post({ action: 'publish', id: page.id, domain, folder: slug(folder.replace(/\//g, '-')), copyImages, confirm: confirmed });
    setBusy(false);
    if (!ok) { setError(body.error || 'Não foi possível publicar.'); return; }
    if (body.confirm) { if (confirm(body.confirm)) run(true); return; }
    setDone(body);
    onDone();
  };

  if (!connected) return <Notice tone="warn">Ligue a Hostinger em <strong>Hostinger e custo</strong> para publicar direto daqui.</Notice>;
  const cleanFolder = slug(folder.replace(/\//g, '-'));
  return (
    <div className={`${cls.card} p-4 grid gap-4`}>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Domínio na Hostinger">
          <select value={domain} onChange={e => setDomain(e.target.value)} disabled={!sites} className={`${cls.input} h-10 w-full`}>
            {!sites ? <option>Carregando…</option> : !domain && <option value="">Escolha o domínio</option>}
            {sites?.map(s => <option key={s.domain} value={s.domain}>{s.domain}{s.enabled ? '' : ' (suspenso)'}</option>)}
          </select>
        </Field>
        <Field label="Pasta (vira o fim do endereço)" help={domain && cleanFolder ? `Endereço: https://${domain}/${cleanFolder}/` : sites && !domain && wanted ? `${wanted} não está na sua Hostinger. Escolha outro domínio.` : 'Use letras, números e hífen.'}>
          <Text value={folder} onChange={setFolder} placeholder="nome-da-pagina" />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-[13px] text-ink-muted">
        <input type="checkbox" checked={copyImages} onChange={e => setCopyImages(e.target.checked)} />
        Copiar as imagens para a Hostinger (a página não depende do site original)
      </label>
      <Notice>Só a pasta <strong>{cleanFolder || '…'}</strong> é mexida: o index.html dela é substituído e as imagens vão para {cleanFolder || '…'}/assets/. O resto do domínio fica como está.</Notice>
      <ErrorBox text={error} />
      {done && <Notice tone="ok">Publicada: <a href={done.url} target="_blank" rel="noopener noreferrer" className="underline font-medium inline-flex items-center gap-1">{done.url} <ExternalLink size={13} aria-hidden="true" /></a> · {done.images} {done.images === 1 ? 'imagem copiada' : 'imagens copiadas'}{done.skipped ? ` · ${done.skipped} ficaram no endereço original` : ''}</Notice>}
      {done?.staleBridges?.length > 0 && <Notice tone="warn">Estas bridges ainda abrem o endereço antigo. Publique de novo: {done.staleBridges.join(', ')}.</Notice>}
      <button onClick={() => run(false)} disabled={busy || !domain || !cleanFolder} className={`${cls.btn} ${cls.primary} h-10 px-5 w-fit`}>
        {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <CloudUpload size={16} aria-hidden="true" />} {page.published_url ? 'Publicar de novo' : 'Publicar na Hostinger'}
      </button>
    </div>
  );
}
