"use client";

import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ImagePlus, Link2, Loader2, MapPin, Sparkles, Trash2, Upload } from 'lucide-react';
import { findImages } from '@/lib/pages/html';
import { canMake, COMBINE, hasPlace, isBusy, isCollage, MAX_REFS, MAX_REFS_PER_IMAGE, RATIOS, refsOf, resolveImages, type PageImage, type RefImage } from '@/lib/pages/images';
import { cls, ErrorBox, Field, Notice, post, Seg, Text, usd } from './shared';
import { Previa } from './Etapas';

const area = 'px-3 py-2 rounded-lg bg-surface-1 border border-line-strong text-[13px] text-ink placeholder:text-ink-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand w-full leading-relaxed';

/** Diminui no navegador antes de enviar: foto de celular tem 10 MB, e a página usa 1600 px. */
async function shrink(file: File): Promise<string> {
  const img = await createImageBitmap(file).catch(() => { throw new Error('O navegador não abriu esse arquivo. Envie JPG, PNG ou WebP.'); });
  const k = Math.min(1, 1600 / img.width, 2000 / img.height);
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/webp', 0.92);
}

function FileButton({ label, onFile, onFiles, disabled }: { label: string; onFile?: (f: File) => void; onFiles?: (f: File[]) => void; disabled?: boolean }) {
  return (
    <label className={`${cls.btn} ${cls.secondary} cursor-pointer focus-within:ring-2 focus-within:ring-brand ${disabled ? 'opacity-40 pointer-events-none' : ''}`}>
      <Upload size={15} aria-hidden="true" /> {label}
      <input type="file" accept="image/*" multiple={!!onFiles} disabled={disabled} className="sr-only" onChange={e => { const f = [...(e.target.files || [])]; e.target.value = ''; if (!f.length) return; if (onFiles) onFiles(f); else onFile?.(f[0]); }} />
    </label>
  );
}

/** Imagens da página: a IA acha os lugares e descreve; o usuário envia a dele ou manda criar. */
export function Imagens({ page, html, imageModels, prepare, reload, onDone }: { page: any; html: string; imageModels: any[]; prepare: () => Promise<boolean>; reload: () => Promise<any>; onDone?: () => void }) {
  const images: PageImage[] = page.inputs?.images || [];
  const slots = images.filter(i => i.mode !== 'troca');
  const gallery: any[] = page.inputs?.gallery || [];
  const library: RefImage[] = page.inputs?.refs || [];
  const existing = useMemo(() => findImages(html).filter(u => !/ui-avatars\.com/.test(u)).slice(0, 40), [html]);
  const [model, setModel] = useState(imageModels[0]?.id);
  const [request, setRequest] = useState('');
  const [edits, setEdits] = useState<Record<string, Partial<PageImage>>>({});
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const m = imageModels.find(x => x.id === model);

  // Enquanto a IA desenha, a tela acompanha sozinha.
  const working = images.some(isBusy);
  useEffect(() => {
    if (!working) return;
    const t = setInterval(reload, 4000);
    return () => clearInterval(t);
  }, [working, reload]);

  const act = async (name: string, make: () => any | Promise<any>) => {
    setBusy(name); setError('');
    try {
      if (await prepare()) {
        const { ok, body } = await post({ id: page.id, ...(await make()) });
        if (!ok) setError(body.error || 'Não deu certo. Tente de novo.');
        await reload();
        setBusy('');
        return ok;
      }
    } catch (e: any) { setError(e?.message || 'Não deu certo. Tente de novo.'); }
    setBusy('');
    return false;
  };
  const val = (i: PageImage): PageImage => ({ ...i, ...edits[i.id] });
  const edit = (i: PageImage, patch: Partial<PageImage>) => setEdits(cur => ({ ...cur, [i.id]: { ...cur[i.id], ...patch } }));
  const store = async (i: PageImage) => {
    const e = edits[i.id];
    if (!e) return true;
    const { ok, body } = await post({ action: 'image_save', id: page.id, slot: i.id, ...e });
    if (!ok) { setError(body.error || 'Não foi possível guardar a mudança.'); return false; }
    setEdits(({ [i.id]: _x, ...rest }) => rest);
    return true;
  };
  const generate = (list: PageImage[]) => act(list.length > 1 ? 'todas' : list[0].id, async () => {
    for (const i of list) if (!(await store(i))) throw new Error('Não foi possível guardar a descrição.');
    return { action: 'images_generate', model, slots: list.map(i => i.id) };
  });
  const plan = () => {
    if (slots.some(i => !i.url) && !confirm('Procurar os lugares de novo? Os que ainda estão sem imagem são trocados.')) return;
    act('plan', () => ({ action: 'images_plan', request }));
  };
  // Uma por vez: várias fotos juntas passariam do tamanho de um envio.
  const addRefs = async (files: File[]) => {
    const room = MAX_REFS - library.length;
    setBusy('refs'); setError('');
    let failed = '';
    for (const f of files.slice(0, room)) {
      try {
        const { ok, body } = await post({ action: 'image_ref_add', id: page.id, data: await shrink(f) });
        if (!ok) failed = body.error || 'Não foi possível enviar uma das imagens.';
      } catch (e: any) { failed = e?.message || 'Não foi possível enviar uma das imagens.'; }
    }
    if (!failed && files.length > room) failed = `Cabem até ${MAX_REFS} referências por página. ${files.length - room} não foram enviadas.`;
    setError(failed);
    await reload();
    setBusy('');
  };
  const priceOf = (i: PageImage) => (isCollage(i, library) ? 0 : (m?.price || 0) + (m?.refPrice || 0) * refsOf(i, library).length);
  const finish = async () => { if (await act('done', () => ({ action: 'step', step: 'imagens' }))) onDone?.(); };

  const empty = slots.filter(i => !i.url && !isBusy(i) && hasPlace(html, i) && canMake(val(i), library));
  const filled = slots.filter(i => i.url).length;
  const spin = <Loader2 size={15} className="animate-spin" aria-hidden="true" />;
  const locked = busy !== '';

  return (
    <div className="grid gap-4">
      <div className={`${cls.card} p-4 grid gap-4`}>
        <div>
          <h2 className={cls.h2}>Imagens da página</h2>
          <p className={cls.help}>A IA lê a página, marca onde cabe imagem e descreve cada uma. Em cada lugar, envie a sua imagem ou mande a IA criar.</p>
        </div>
        <Field label="Quer pedir algo para as imagens? (opcional)">
          <Text value={request} onChange={setRequest} placeholder="Ex.: mulheres de 60 anos, cozinha americana, luz da manhã" />
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          <button onClick={plan} disabled={locked || working} className={`${cls.btn} ${slots.length ? cls.secondary : cls.primary} h-9`}>{busy === 'plan' ? spin : <MapPin size={15} aria-hidden="true" />} {slots.length ? 'Procurar os lugares de novo' : 'Encontrar os lugares das imagens'}</button>
          <span className={cls.help}>{busy === 'plan' ? 'A IA está lendo a página. Leva até 1 minuto.' : 'Custa menos de 5 centavos de dólar e ainda não cria nenhuma imagem.'}</span>
        </div>
        {slots.length > 0 && (
          <div className="grid sm:grid-cols-2 gap-4 border-t border-line pt-4">
            <Field label="IA que cria as imagens" help={m ? `${m.note} · cerca de ${usd(m.price)} por imagem` : ''}>
              <select value={model} onChange={e => setModel(e.target.value)} className={`${cls.input} h-10 w-full`}>{imageModels.map(x => <option key={x.id} value={x.id}>{x.label} · {usd(x.price)}</option>)}</select>
            </Field>
            {empty.length > 1 && <button onClick={() => generate(empty)} disabled={locked} className={`${cls.btn} ${cls.primary} h-10 px-5 w-fit sm:mt-[22px]`}>{busy === 'todas' ? spin : <Sparkles size={16} aria-hidden="true" />} Criar as {empty.length} que faltam (cerca de {usd(empty.reduce((t, i) => t + priceOf(val(i)), 0), 2)})</button>}
          </div>
        )}
      </div>
      <div className={`${cls.card} p-4 grid gap-3`}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h2 className={cls.h2}>Imagens de referência (opcional)</h2>
            <p className={cls.help}>Envie fotos do produto, do ambiente ou do estilo que quer seguir. Depois, em cada imagem da página, marque quais usar e se é para juntar em uma cena ou fazer uma colagem. Elas não aparecem sozinhas na página.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <FileButton label="Enviar referências" disabled={locked || library.length >= MAX_REFS} onFiles={addRefs} />
            <button onClick={() => { const url = prompt('Cole o endereço da imagem'); if (url?.trim()) act('reflink', () => ({ action: 'image_ref_add', url: url.trim() })); }} disabled={locked || library.length >= MAX_REFS} className={`${cls.btn} ${cls.secondary}`}><Link2 size={15} aria-hidden="true" /> Usar um link</button>
          </div>
        </div>
        {(busy === 'refs' || busy === 'reflink') && <span className={`${cls.help} inline-flex items-center gap-1.5`}>{spin} Enviando</span>}
        {library.length > 0 && (
          <div className="flex flex-wrap gap-3">
            {library.map((r, k) => (
              <div key={r.id} className="grid gap-1 justify-items-center">
                <img src={r.url} alt={`Referência ${k + 1}`} className="h-24 w-24 object-cover rounded-md border border-line bg-surface-2" />
                <button onClick={() => { if (confirm('Apagar esta referência? As imagens já criadas com ela continuam na página.')) act(`r${r.id}`, () => ({ action: 'image_ref_remove', ref: r.id })); }} disabled={locked || working} aria-label={`Apagar a referência ${k + 1}`} className={`${cls.btn} ${cls.quiet} hover:text-neg`}><Trash2 size={14} aria-hidden="true" /> Apagar</button>
              </div>
            ))}
          </div>
        )}
      </div>
      <ErrorBox text={error} />

      {slots.map((raw, n) => {
        const i = val(raw), making = isBusy(raw), placed = hasPlace(html, raw);
        const used = refsOf(i, library), exact = isCollage(i, library), combine = i.combine || 'cena';
        return (
          <div key={i.id} className={`${cls.card} p-4 grid md:grid-cols-[280px_1fr] gap-4`}>
            <div className="grid gap-2 content-start">
              <div className="rounded-lg border border-line bg-surface-2 overflow-hidden grid place-items-center text-ink-subtle" style={{ aspectRatio: i.ratio.replace(':', '/') }}>
                {making ? <span className="grid justify-items-center gap-2 text-xs"><Loader2 className="animate-spin" aria-hidden="true" /> Criando a imagem</span>
                  : i.url ? <img src={i.url} alt={i.alt} className="w-full h-full object-cover" /> : <ImagePlus size={26} aria-label="Sem imagem" />}
              </div>
              {i.url && !making && <span className={cls.help}>{i.model ? `${i.model} · ${usd(i.cost)}` : 'Imagem sua'}</span>}
            </div>
            <div className="grid gap-3 content-start min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[14px] font-medium text-ink">{n + 1}. {i.label}</h3>
                <button onClick={() => { if (!i.url || confirm('Tirar este lugar da página? A imagem continua guardada.')) act(`x${i.id}`, () => ({ action: 'image_remove', slot: i.id })); }} disabled={locked || making} className={`${cls.btn} ${cls.quiet} hover:text-neg`}><Trash2 size={15} aria-hidden="true" /> Tirar da página</button>
              </div>
              {!placed && <Notice tone="warn">Este lugar não existe mais no texto. Procure os lugares de novo; a imagem continua em “Imagens já usadas”.</Notice>}
              {raw.error && !making && <Notice tone="warn">A imagem não foi criada: {raw.error}</Notice>}
              {raw.busy && !making && <Notice tone="warn">A criação foi interrompida. Tente de novo.</Notice>}
              <Field label="Descrição da imagem (para a IA criar)"><textarea rows={3} value={i.prompt} onChange={e => edit(raw, { prompt: e.target.value })} className={area} /></Field>
              {library.length > 0 && (
                <div className="rounded-lg border border-line p-3 grid gap-2">
                  <span className="text-[13px] font-medium text-ink">Referências desta imagem {used.length > 0 && <span className="text-ink-subtle font-normal">({used.length} de até {MAX_REFS_PER_IMAGE})</span>}</span>
                  <div className="flex flex-wrap gap-2">
                    {library.map((r, k) => {
                      const at = used.findIndex(u => u.id === r.id), on = at >= 0;
                      return (
                        <button key={r.id} aria-pressed={on} aria-label={on ? `Tirar a referência ${k + 1}, usada como imagem ${at + 1}` : `Usar a referência ${k + 1}`} disabled={locked || making || (!on && used.length >= MAX_REFS_PER_IMAGE)}
                          onClick={() => edit(raw, { refs: on ? used.filter(u => u.id !== r.id).map(u => u.id) : [...used.map(u => u.id), r.id] })}
                          className={`relative h-16 w-16 rounded-md overflow-hidden border-2 disabled:opacity-40 ${on ? 'border-brand' : 'border-line hover:border-brand'}`}>
                          <img src={r.url} alt="" className="w-full h-full object-cover" />
                          {on && <span className="absolute top-0.5 left-0.5 h-5 min-w-5 px-1 rounded bg-brand text-white text-xs font-medium grid place-items-center">{at + 1}</span>}
                        </button>
                      );
                    })}
                  </div>
                  {used.length > 0 && <>
                    <Seg label="Como usar as referências" value={combine} onChange={v => { if (!locked && !making) edit(raw, { combine: v }); }} options={COMBINE} />
                    <p className={cls.help}>{COMBINE.find(c => c.key === combine)?.help}</p>
                    {exact && used.length < 2 && <p className="text-xs text-warn">Marque pelo menos duas referências para a colagem.</p>}
                  </>}
                </div>
              )}
              <div className="grid sm:grid-cols-[1fr_110px] gap-3">
                {i.mode === 'fundo' ? <p className={`${cls.help} self-center`}>Esta imagem vira a capa do vídeo, atrás do botão de play.</p>
                  : <Field label="Legenda (no idioma da página; vazia não aparece)"><Text value={i.caption} onChange={v => edit(raw, { caption: v })} /></Field>}
                <Field label="Formato"><select value={i.ratio} onChange={e => edit(raw, { ratio: e.target.value })} className={`${cls.input} h-10 w-full`}>{RATIOS.map(r => <option key={r}>{r}</option>)}</select></Field>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button onClick={() => generate([raw])} disabled={locked || making || !canMake(i, library)} className={`${cls.btn} ${cls.primary}`}>{busy === i.id ? spin : <Sparkles size={15} aria-hidden="true" />} {exact ? 'Montar a colagem' : used.length ? `Criar com ${used.length} ${used.length === 1 ? 'referência' : 'referências'}` : i.url ? 'Criar outra' : 'Criar com IA'}</button>
                <FileButton label="Enviar imagem" disabled={locked || making} onFile={f => act(`u${i.id}`, async () => ({ action: 'image_set', slot: i.id, data: await shrink(f) }))} />
                <button onClick={() => { const url = prompt('Cole o endereço da imagem'); if (url?.trim()) act(`l${i.id}`, () => ({ action: 'image_set', slot: i.id, url: url.trim() })); }} disabled={locked || making} className={`${cls.btn} ${cls.secondary}`}><Link2 size={15} aria-hidden="true" /> Usar um link</button>
                {edits[i.id] && <button onClick={async () => { setBusy('s'); if (await store(raw)) await reload(); setBusy(''); }} disabled={locked} className={`${cls.btn} ${cls.secondary}`}>Guardar mudança</button>}
                {(busy === `u${i.id}` || busy === `l${i.id}`) && <span className={`${cls.help} inline-flex items-center gap-1.5`}>{spin} Enviando</span>}
              </div>
              {gallery.some(g => g.url !== i.url) && (
                <details>
                  <summary className={`${cls.help} cursor-pointer`}>Imagens já usadas nesta página ({gallery.filter(g => g.url !== i.url).length})</summary>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {gallery.filter(g => g.url !== i.url).map((g, k) => <button key={g.url} onClick={() => act(`g${i.id}`, () => ({ action: 'image_set', slot: i.id, reuse: g.url }))} disabled={locked || making} aria-label={`Usar a imagem ${k + 1} aqui`} className="h-16 w-24 rounded-md overflow-hidden border border-line hover:border-brand"><img src={g.url} alt="" className="w-full h-full object-cover" /></button>)}
                  </div>
                </details>
              )}
            </div>
          </div>
        );
      })}

      {existing.length > 0 && (
        <details className={`${cls.card} p-4`} open={!slots.length}>
          <summary className="text-[13px] font-medium text-ink cursor-pointer">Imagens que já estavam na página ({existing.length})</summary>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 mt-3">
            {existing.map(u => {
              const swap = images.find(i => i.mode === 'troca' && i.from === u);
              return (
                <div key={u} className="rounded-lg border border-line p-2 grid gap-2 content-start">
                  <img src={swap?.url || u} alt="" loading="lazy" className="w-full aspect-[4/3] object-contain bg-surface-2 rounded" />
                  <div className="flex flex-wrap gap-1.5">
                    <FileButton label={swap ? 'Trocar de novo' : 'Trocar'} disabled={locked} onFile={f => act(`t${u}`, async () => ({ action: 'image_set', from: u, data: await shrink(f) }))} />
                    {swap && <button onClick={() => act(`d${u}`, () => ({ action: 'image_remove', slot: swap.id }))} disabled={locked} className={`${cls.btn} ${cls.quiet}`}>Voltar à original</button>}
                  </div>
                  {busy === `t${u}` && <span className={`${cls.help} inline-flex items-center gap-1.5`}>{spin} Enviando</span>}
                </div>
              );
            })}
          </div>
        </details>
      )}

      {onDone && (
        <div className={`${cls.card} p-4 flex flex-wrap items-center gap-3`}>
          <button onClick={finish} disabled={locked || working} className={`${cls.btn} ${filled || !slots.length ? cls.primary : cls.secondary} h-10 px-5`}>{busy === 'done' ? spin : <ArrowRight size={16} aria-hidden="true" />} {filled ? 'Tudo certo, ir para os dados' : 'Seguir sem imagens'}</button>
          <span className={cls.help}>{working ? 'Espere as imagens ficarem prontas.' : slots.length > filled ? 'Lugar sem imagem não aparece na página publicada.' : 'Dá para voltar a esta etapa depois.'}</span>
        </div>
      )}
      <Previa html={resolveImages(html, images, true)} portal={page.inputs?.portal || ''} inputs={page.inputs} />
    </div>
  );
}
