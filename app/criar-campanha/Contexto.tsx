"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Css } from './StepCampaign';

/**
 * O que a aba Páginas já sabe, para os anúncios: leitura da VSL, psicologia do
 * público e tendências. Escolher a página traz os três de uma vez, e o anúncio
 * passa a sair do mesmo material que ela.
 */
type Ids = { vsl?: string; pesquisa?: string; tendencia?: string };
const IDIOMA: Record<string, string> = { en: 'inglês', pt: 'português', es: 'espanhol', fr: 'francês', de: 'alemão', it: 'italiano' };
const day = (iso: string) => { const d = new Date(iso); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`; };

export function Contexto({ css, api, topo, value, onChange, onPage }: {
  css: Css; api: (path: string) => Promise<{ ok: boolean; body: any }>; topo: boolean; value: Ids; onChange: (v: Ids) => void; onPage: (p: { contexto: Ids; url: string; idioma: string }) => void;
}) {
  const { line, muted, head, soft, label } = css;
  const [data, setData] = useState<any>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api('/api/campaign-builder?contexto=1').then(({ ok, body }) => {
      if (!ok) { setFailed(true); return; }
      const c = body.contexto || false;
      setData(c);
      // Rascunho antigo pode apontar para uma leitura já apagada: sai da escolha.
      const ok1 = (list: any[], v?: string) => !v || list.some(x => x.id === v);
      if (c && !(ok1(c.vsls, value.vsl) && ok1(c.pesquisas, value.pesquisa) && ok1(c.tendencias, value.tendencia))) {
        onChange({ vsl: ok1(c.vsls, value.vsl) ? value.vsl : undefined, pesquisa: ok1(c.pesquisas, value.pesquisa) ? value.pesquisa : undefined, tendencia: ok1(c.tendencias, value.tendencia) ? value.tendencia : undefined });
      }
    }).catch(() => setFailed(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (failed) return <div className={`text-xs ${muted}`}>Não foi possível abrir as leituras da aba Páginas agora. Os anúncios podem ser escritos sem elas.</div>;
  if (!data) return null;   // carregando, ou login sem a aba Páginas
  const field = `w-full rounded-lg border ${line} ${soft} ${head} px-3 py-1.5 text-[13px] outline-none focus:border-brand`;
  const empty = !data.vsls.length && !data.pesquisas.length && !data.tendencias.length;
  const page = data.paginas.find((p: any) => (p.vsl || '') === (value.vsl || '') && (p.pesquisa || '') === (value.pesquisa || '') && (p.tendencia || '') === (value.tendencia || ''));
  const pick = (id: string) => {
    const p = data.paginas.find((x: any) => x.id === id);
    if (!p) { onChange({}); return; }
    // Só o que ainda existe: a leitura pode ter sido apagada depois da página.
    const has = (list: any[], v?: string) => (v && list.some(x => x.id === v) ? v : undefined);
    onPage({ contexto: { vsl: has(data.vsls, p.vsl), pesquisa: has(data.pesquisas, p.pesquisa), tendencia: has(data.tendencias, p.tendencia) }, url: p.published_url || '', idioma: IDIOMA[p.lang] || '' });
  };
  const select = (key: keyof Ids, name: string, list: any[], text: (x: any) => string) => (
    <label className="grid gap-1 content-start">
      <span className={label}>{name}</span>
      <select value={list.some(x => x.id === value[key]) ? value[key] : ''} onChange={e => onChange({ ...value, [key]: e.target.value || undefined })} className={field}>
        <option value="">{list.length ? 'Não usar' : 'Nenhuma pronta'}</option>
        {list.map(x => <option key={x.id} value={x.id}>{text(x)}</option>)}
      </select>
    </label>
  );
  return (
    <div className={`rounded-lg border ${line} p-3 space-y-2`}>
      <div className={`text-xs ${head}`}><b>O que a aba Páginas já sabe</b> <span className={muted}>· a IA escreve o anúncio com o mesmo mecanismo, a mesma promessa e as mesmas palavras da página e do vídeo.</span></div>
      {empty ? <div className={`text-xs ${muted}`}>Ainda não há leitura de VSL, psicologia do público nem tendências prontas. Faça em <Link href="/paginas" className="text-brand-text hover:underline">Páginas › Criar página</Link>.</div> : <>
        {data.paginas.length > 0 && (
          <label className="grid gap-1">
            <span className={label}>Página criada no Autometrics (preenche os campos abaixo)</span>
            <select value={page?.id || ''} onChange={e => pick(e.target.value)} className={field}>
              <option value="">Escolher uma página</option>
              {data.paginas.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
        )}
        <div className={`grid gap-2 ${topo ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
          {select('vsl', 'Leitura da VSL', data.vsls, x => x.name)}
          {select('pesquisa', 'Psicologia do público', data.pesquisas, x => `${x.niche} · ${day(x.created_at)}`)}
          {topo && select('tendencia', 'Tendências do nicho', data.tendencias, x => `${x.niche || 'nicho'} · ${day(x.created_at)}`)}
        </div>
        {!topo && <div className={`text-[11px] ${muted}`}>No fundo de funil, isto só ajuda a escolher dúvidas e palavras. Preço, frete e garantia continuam saindo só dos campos abaixo.</div>}
      </>}
    </div>
  );
}
