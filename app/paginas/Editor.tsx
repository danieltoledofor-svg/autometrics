"use client";

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CloudUpload, Copy, Download, ExternalLink, Check, Loader2, Save, Trash2 } from 'lucide-react';
import { cleanDomain, folderPath, folderSlug as slug, funnelFolders, needsLogo, needsVsl, resolveVsl } from '@/lib/pages/funnel';
import { finishPage, resolveImages } from '@/lib/pages/images';
import { countIn, visibleText, withDecisions, type Rule } from '@/lib/pages/avoid';
import { Auditoria } from './Auditoria';
import { Imagens } from './Imagens';
import { Ajuste, EtapaDados, Etapas, EtapaVsl, Previa, stepsDone } from './Etapas';
import { Funil, CopyHtml, pickSite, saveFile } from './Funil';
import { api, cls, ErrorBox, Seg, post, usd, when, KIND_LABEL, Field, Text, areaCls, Notice } from './shared';

export function Editor({ id, models, imageModels, rules, templates, pages, hosting, onBack, onChanged, onOpen, onCreate }: { id: string; models: any[]; imageModels: any[]; rules: Rule[]; templates: any[]; pages: any[]; hosting: boolean; onBack: () => void; onChanged: () => void; onOpen: (id: string) => void; onCreate: (start: { kind: 'bridge' | 'vsl'; from: string }) => void }) {
  const [page, setPage] = useState<any>(null);
  const [funnel, setFunnel] = useState<{ vsl: any; bridges: any[]; vslAddress: string }>({ vsl: null, bridges: [], vslAddress: '' });
  const [html, setHtml] = useState('');
  const [name, setName] = useState('');
  const [view, setView] = useState<'previa' | 'html' | 'auditoria' | 'imagens' | 'funil' | 'publicar'>('previa');
  const [chosenStep, setChosenStep] = useState(0);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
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

  useEffect(() => { load(); }, [load]);
  // Enquanto a IA escreve, a tela acompanha; quando termina, a lista de páginas é atualizada.
  const status = page?.status;
  useEffect(() => {
    if (!status) return;
    if (status !== 'gerando') { onChanged(); return; }
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [status, load, onChanged]);

  const dirty = page && (html !== page.html || name !== page.name);
  const save = async () => {
    setSaving(true); setError('');
    const { ok, body } = await post({ action: 'save', id, name, html });
    setSaving(false);
    if (!ok) { setError(body.error || 'Não foi possível salvar.'); return false; }
    await load(); onChanged();
    return true;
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
    if (needsLogo(html) && !page.inputs?.portal) { setError('Falta o nome da logo. Preencha na etapa Dados da página.'); return null; }
    const out = finishPage(html, page.inputs);
    if (!needsVsl(out)) return out;
    if (funnel.vslAddress) return resolveVsl(out, funnel.vslAddress);
    setView('funil');
    setError('A página da VSL ainda não tem endereço. Preencha o domínio aqui embaixo e use os botões desta parte.');
    return null;
  };
  const download = () => { const out = output(); if (out !== null) saveFile(`${slug(name) || 'pagina'}.html`, out); };
  const hasFunnel = ['bridge', 'clone', 'vsl'].includes(page?.kind);
  const prepare = async () => (dirty ? save() : true);

  // Bridge criada por etapas: abre na primeira que falta.
  const flow = page?.kind === 'bridge' && !!page.inputs?.flow;
  const done = flow ? stepsDone(page, funnel.vsl) : [];
  const step = flow ? chosenStep || [1, 2, 3, 4].find(n => !done.includes(n)) || 5 : 0;
  const go = (n: number) => { setError(''); setView('previa'); setChosenStep(n); window.scrollTo({ top: 0 }); };
  const show = !flow || step === 1 ? view : '';
  // Restrições que a página está descumprindo agora.
  const cited = useMemo(() => { const text = visibleText(html); return withDecisions(rules, page?.inputs?.decisions).filter(r => r.decision !== 'pode').map(r => ({ label: r.label, n: countIn(text, r) })).filter(r => r.n > 0); }, [html, rules, page]);
  const approve = async () => {
    if (cited.length && !confirm(`A página cita o que está em “Não citar”: ${cited.map(r => r.label).join(', ')}. Aprovar assim mesmo?`)) return;
    setBusy('approve'); setError('');
    if (await prepare()) {
      const { ok, body } = await post({ action: 'step', step: 'copy', id });
      if (!ok) setError(body.error || 'Não foi possível aprovar.'); else { await load(); go(2); }
    }
    setBusy('');
  };

  if (!page) return <div className="grid gap-3"><button onClick={onBack} className={`${cls.btn} ${cls.quiet} w-fit`}><ArrowLeft size={16} aria-hidden="true" /> Voltar</button><ErrorBox text={error} />{!error && <Loader2 className="animate-spin text-ink-subtle" aria-label="Carregando" />}</div>;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={onBack} className={`${cls.btn} ${cls.quiet}`}><ArrowLeft size={16} aria-hidden="true" /> Minhas páginas</button>
        <input value={name} onChange={e => setName(e.target.value)} aria-label="Nome da página" className="h-9 px-3 rounded-lg bg-transparent border border-transparent hover:border-line focus:border-line-strong text-[17px] font-semibold text-ink min-w-0 flex-1" />
        <span className={`${cls.tag} bg-surface-3 text-ink-subtle`}>{KIND_LABEL[page.kind] || page.kind}</span>
        {page.model && <span className={cls.help}>{page.model} · {usd(page.cost_usd)}</span>}
      </div>

      {flow && <Etapas current={step} done={done} onGo={page.status === 'pronta' ? go : undefined} />}

      {page.status === 'gerando' && <Notice><span className="inline-flex items-center gap-2"><Loader2 size={15} className="animate-spin" aria-hidden="true" /> A IA está escrevendo {page.html ? 'a mudança' : 'a página'} ({page.model}). Isso leva de 1 a 4 minutos. Esta tela atualiza sozinha.</span></Notice>}
      {page.status === 'erro' && <><Notice tone="warn">{page.notes}</Notice>{page.template_key && <Ajuste page={page} reload={load} />}</>}
      {page.published_url && <Notice tone="ok">Publicada em <a href={page.published_url} target="_blank" rel="noopener noreferrer" className="underline font-medium">{page.published_url}</a> · {when(page.published_at)}</Notice>}
      {page.status === 'pronta' && page.notes && (!flow || step === 1) && (
        <details open={flow && !page.inputs?.copyOk} className={`${cls.card} p-4`}>
          <summary className="text-[13px] font-medium text-ink cursor-pointer">Notas da IA: cluster, ganchos e avisos</summary>
          <pre className="mt-3 whitespace-pre-wrap text-[13px] text-ink-muted font-sans leading-relaxed">{page.notes}</pre>
        </details>
      )}
      <ErrorBox text={error} />

      {page.status !== 'gerando' && page.html && <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {show ? <Seg label="Parte" value={view} onChange={setView} options={[{ key: 'previa', label: 'Prévia' }, { key: 'html', label: 'HTML' }, { key: 'auditoria', label: 'Auditar e corrigir' }, ...(flow ? [] : [{ key: 'imagens' as const, label: 'Imagens' }]), ...(hasFunnel && !flow ? [{ key: 'funil' as const, label: 'Funil' }] : []), ...(flow ? [] : [{ key: 'publicar' as const, label: 'Publicar' }])]} /> : <span />}
          <div className="flex flex-wrap gap-2">
            {dirty && <button onClick={save} disabled={saving} className={`${cls.btn} ${cls.primary}`}>{saving ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Save size={15} aria-hidden="true" />} Salvar</button>}
            {flow && step === 1 && <button onClick={approve} disabled={busy !== ''} className={`${cls.btn} ${cls.primary}`}>{busy === 'approve' ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Check size={15} aria-hidden="true" />} {page.inputs?.copyOk ? 'Seguir para as imagens' : 'Aprovar a copy'}</button>}
            {(flow ? step === 5 && !funnel.vsl : view !== 'funil' || !funnel.vsl) && <><CopyHtml html={output} />
            <button onClick={download} className={`${cls.btn} ${cls.secondary}`}><Download size={15} aria-hidden="true" /> Baixar .html</button></>}
            <button onClick={duplicate} className={`${cls.btn} ${cls.secondary}`}><Copy size={15} aria-hidden="true" /> Duplicar</button>
            <button onClick={remove} className={`${cls.btn} ${cls.quiet} hover:text-neg`}><Trash2 size={15} aria-hidden="true" /> Apagar</button>
          </div>
        </div>

        {show === 'previa' && <>
          {cited.length > 0 && <Notice tone="warn"><span className="flex flex-wrap items-center gap-3">A página cita {cited.map(r => `${r.label} (${r.n}×)`).join(', ')}, que está em “Não citar”. <button onClick={() => setView('auditoria')} className={`${cls.btn} ${cls.secondary}`}>Revisar as restrições</button></span></Notice>}
          {flow && step === 1 && page.inputs?.copyOk && <Notice tone="ok">Copy aprovada. Se mudar alguma coisa com a IA, aprove de novo.</Notice>}
          <Previa html={resolveImages(html, page.inputs?.images)} portal={page.inputs?.portal || ''} inputs={page.inputs} />
          {page.model && page.template_key && <Ajuste page={page} prepare={prepare} reload={load} />}
        </>}

        {show === 'html' && (
          <div className="grid gap-2">
            <p className={cls.help}>Edite e salve. O script do Autometrics é conferido de novo ao salvar (fica sempre um só, com o seu código).{needsVsl(html) ? ' As marcas {{NOME_DA_LOGO}} e {{URL_DA_VSL}} viram o nome da logo e o link dos botões ao publicar, baixar ou copiar.' : ''}</p>
            <textarea value={html} onChange={e => setHtml(e.target.value)} spellCheck={false} className={`${areaCls} h-[70vh] text-[12px]`} aria-label="HTML da página" />
          </div>
        )}

        {show === 'auditoria' && <Auditoria page={page} html={html} rules={rules} onRules={async () => onChanged()} models={models} prepare={prepare} reload={load} onPreview={() => setView('previa')} />}
        {(show === 'imagens' || (flow && page.status === 'pronta' && step === 2)) && <Imagens page={page} html={html} imageModels={imageModels} prepare={prepare} reload={load} onDone={flow ? () => go(3) : undefined} />}

        {flow && page.status === 'pronta' && step === 3 && <EtapaDados page={page} vsl={funnel.vsl} prepare={prepare} reload={load} onDone={() => go(4)} />}
        {flow && page.status === 'pronta' && step === 4 && <EtapaVsl page={page} rules={rules} onRules={async () => onChanged()} vsl={funnel.vsl} pages={pages} templates={templates} models={models} prepare={prepare} reload={load} onOpen={onOpen} onDone={() => go(5)} />}
        {(show === 'funil' || (flow && step === 5 && funnel.vsl)) && <Funil page={page} html={finishPage(html, page.inputs)} {...funnel} pages={pages} hosting={hosting} prepare={prepare} reload={load} onOpen={onOpen} onCreate={s => (flow ? go(4) : onCreate(s))} />}

        {(show === 'publicar' || (flow && step === 5 && !funnel.vsl)) && <Publish page={page} name={name} dirty={!!dirty} save={save} onDone={async () => { await load(); onChanged(); }} />}
      </>}
    </div>
  );
}

function Publish({ page, name, dirty, save, onDone }: { page: any; name: string; dirty: boolean; save: () => Promise<boolean>; onDone: () => void }) {
  const [sites, setSites] = useState<any[] | null>(null);
  const [connected, setConnected] = useState(true);
  const wanted = page.domain || cleanDomain(page.inputs?.domain || '');
  const [domain, setDomain] = useState(wanted);
  const [folder, setFolder] = useState(page.folder || page.inputs?.vslFolder || (page.kind === 'bridge' ? funnelFolders(page, null).folder : slug(name)));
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

  const cleanFolder = folderPath(folder);
  const run = async (confirmed = false) => {
    setBusy(true); setError(''); setDone(null);
    if (dirty && !(await save())) { setBusy(false); return; }
    const { ok, body } = await post({ action: 'publish', id: page.id, domain, folder: cleanFolder, copyImages, confirm: confirmed });
    setBusy(false);
    if (!ok) { setError(body.error || 'Não foi possível publicar.'); return; }
    if (body.confirm) { if (confirm(body.confirm)) run(true); return; }
    setDone(body);
    onDone();
  };

  if (!connected) return <Notice tone="warn">Ligue a Hostinger em <strong>Hostinger e custo</strong> para publicar direto daqui.</Notice>;
  return (
    <div className={`${cls.card} p-4 grid gap-4`}>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Domínio na Hostinger">
          <select value={domain} onChange={e => setDomain(e.target.value)} disabled={!sites} className={`${cls.input} h-10 w-full`}>
            {!sites ? <option>Carregando…</option> : !domain && <option value="">Escolha o domínio</option>}
            {sites?.map(s => <option key={s.domain} value={s.domain}>{s.domain}{s.enabled ? '' : ' (suspenso)'}</option>)}
          </select>
        </Field>
        <Field label="Pasta (vira o fim do endereço)" help={domain && cleanFolder ? `Endereço: https://${domain}/${cleanFolder}/` : sites && !domain && wanted ? `${wanted} não está na sua Hostinger. Escolha outro domínio.` : 'Use letras, números e hífen. Para uma pasta dentro da outra, use a barra: bridge/vsl.'}>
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
