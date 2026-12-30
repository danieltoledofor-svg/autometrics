"use client";

import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, Loader2, RefreshCw, Trash2, Users } from 'lucide-react';
import { SECTIONS, TRUST_LABEL, type Evidence, type Insight, type Report } from '@/lib/pages/niche';
import { api, Area, cls, ErrorBox, Field, Notice, usd, when } from './shared';

/**
 * Psicologia do nicho: o que o público real diz (Reddit e material colado),
 * organizado pela IA. Cada ponto abre as falas originais, com o link.
 */
const ROUTE = '/api/pages/niche';
const call = (body: any) => api(ROUTE, { method: 'POST', body: JSON.stringify(body) });
const running = (s?: string) => s === 'coletando' || s === 'analisando';

export function Nicho({ value, onChange, form }: { value: string; onChange: (id: string) => void; form: { niche: string; lang: string; audience: string; pain: string; keywords: string } }) {
  const [info, setInfo] = useState<any>(null);
  const [item, setItem] = useState<any>(null);
  const [queries, setQueries] = useState('');
  const [material, setMaterial] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => { const { ok, body } = await api(ROUTE); setInfo(ok ? body : { error: body.error || 'Não foi possível abrir as pesquisas.' }); }, []);
  useEffect(() => { load(); }, [load]);

  // A pesquisa escolhida; enquanto está em andamento, pergunta de novo a cada 6 s.
  useEffect(() => {
    if (!value) { setItem(null); return; }
    let live = true, timer: any;
    const ask = async () => {
      const { ok, status, body } = await api(`${ROUTE}?id=${value}`).catch(() => ({ ok: false, status: 0, body: {} as any })) as any;
      if (!live) return;
      if (ok) setItem(body.item); else if (status === 404) { onChange(''); return; }
      if (!ok || running(body.item?.status)) timer = setTimeout(ask, 6000); else load();
    };
    ask();
    return () => { live = false; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, busy, load]);

  const start = async (onlyMaterial: boolean) => {
    setBusy(true); setError('');
    const { ok, body } = await call({ action: 'start', ...form, queries: queries.split(/\n|,/).map(q => q.trim()).filter(Boolean), material, onlyMaterial });
    setBusy(false);
    if (!ok) { setError(body.error || 'Não foi possível começar a pesquisa.'); return; }
    onChange(body.id); load();
  };
  const again = async () => {
    setBusy(true); setError('');
    const { ok, body } = await call({ action: 'analyze', id: value, audience: form.audience });
    if (!ok) setError(body.error || 'Não foi possível analisar de novo.');
    setBusy(false);
  };
  const remove = async () => {
    if (!confirm(`Apagar a pesquisa "${item.niche}"? As falas coletadas saem junto, e as páginas que usam esta pesquisa deixam de recebê-la ao reescrever.`)) return;
    const { ok, body } = await call({ action: 'delete', id: value });
    if (!ok) { setError(body.error || 'Não foi possível apagar.'); return; }
    onChange(''); load();
  };

  const shown = item?.id === value ? item : null;
  const wait = busy || running(shown?.status);
  const items: any[] = info?.items || [];
  const noNiche = form.niche.trim().length < 3;
  return (
    <div className={`${cls.card} p-4 grid gap-4`}>
      <div>
        <h2 className={cls.h2}>Psicologia do público (opcional)</h2>
        <p className={cls.help}>Busca no Reddit o que pessoas com esse problema dizem e monta o mapa: dores, desejos, crenças, medos e a linguagem delas. Entra na headline, na copy e na auditoria.</p>
      </div>
      {info?.error ? <Notice tone="warn">{info.error}</Notice> : <>
        {items.length > 0 && (
          <Field label="Pesquisa usada nesta página">
            <select value={items.some(i => i.id === value) ? value : ''} onChange={e => { setError(''); onChange(e.target.value); }} className={`${cls.input} h-10 w-full`}>
              <option value="">Nenhuma</option>
              {items.map(i => <option key={i.id} value={i.id}>{i.niche} · {when(i.created_at)} · {i.status === 'pronta' ? `${i.items} falas` : i.status === 'erro' ? 'com erro' : 'em andamento'}</option>)}
            </select>
          </Field>
        )}

        {!value && (
          <div className="rounded-xl border border-line bg-surface-2 p-3 grid gap-3">
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Buscas no Reddit (opcional, até 4)" help="Em branco, a IA escolhe pelo nicho, pela dor e pelas palavras-chave."><Area rows={4} value={queries} onChange={setQueries} placeholder={'Uma por linha. Ex.:\nburning feet at night\nneuropathy tried everything'} /></Field>
              <Field label="Comentários que você já tem (opcional)" help="Um por linha: YouTube, Facebook, Amazon. Entram junto na análise."><Area rows={4} value={material} onChange={setMaterial} placeholder="Cole aqui os comentários" /></Field>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => start(false)} disabled={wait || noNiche || !info?.apify || !info?.ai} className={`${cls.btn} ${cls.primary} h-10`}>{busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Users size={16} aria-hidden="true" />} Pesquisar o público</button>
              {material.trim() && <button type="button" onClick={() => start(true)} disabled={wait || noNiche || !info?.ai} className={`${cls.btn} ${cls.secondary} h-10`}>Usar só o material colado</button>}
              <span className={`${cls.help} flex-1 min-w-[220px]`}>{noNiche ? 'Preencha o nicho para pesquisar.' : info && !info.apify ? 'A Apify não está ligada: cole comentários e use só o material colado.' : 'Custa perto de US$ 0,20 e leva alguns minutos. Fica guardada para usar em outras páginas.'}</span>
            </div>
          </div>
        )}
        <ErrorBox text={error} />
        {value && !shown && <p className={cls.help}>Abrindo a pesquisa…</p>}
        {shown && running(shown.status) && <div role="status" className="flex items-center gap-2 text-[13px] text-ink"><Loader2 size={14} className="animate-spin shrink-0" aria-hidden="true" /> {shown.status === 'coletando' ? `Coletando as falas no Reddit: ${(shown.queries || []).join(', ')}. Leva alguns minutos.` : `A IA está lendo ${shown.items} falas. Leva um ou dois minutos.`} Se você sair, a pesquisa fica guardada aqui.</div>}
        {shown?.status === 'erro' && <ErrorBox text={shown.error} />}
        {shown && !running(shown.status) && (
          <div className="flex flex-wrap items-center gap-2">
            <span className={`${cls.help} flex-1 min-w-[200px]`}>{shown.items} falas · {when(shown.created_at)}{Number(shown.cost_usd) ? ` · custou ${usd(Number(shown.cost_usd))}` : ''}{shown.queries?.length ? ` · buscas: ${shown.queries.join(', ')}` : ''}</span>
            {shown.evidence?.length >= 12 && <button type="button" onClick={again} disabled={wait} className={`${cls.btn} ${cls.secondary}`}><RefreshCw size={15} aria-hidden="true" /> Analisar de novo</button>}
            <button type="button" onClick={() => onChange('')} className={`${cls.btn} ${cls.secondary}`}>Nova pesquisa</button>
            <button type="button" onClick={remove} aria-label="Apagar esta pesquisa" className={`${cls.btn} ${cls.quiet} w-8 px-0 justify-center hover:text-neg`}><Trash2 size={15} aria-hidden="true" /></button>
          </div>
        )}
        {shown?.status === 'pronta' && shown.report && <Mapa report={shown.report} evidence={shown.evidence || []} />}
      </>}
    </div>
  );
}

function Mapa({ report, evidence }: { report: Report; evidence: Evidence[] }) {
  const byN = new Map(evidence.map(e => [e.n, e]));
  return (
    <div className="grid gap-3">
      {report.summary && <p className="text-[14px] text-ink">{report.summary}</p>}
      {SECTIONS.map(s => {
        const list = report.sections[s.key] || [];
        if (!list.length) return null;
        return (
          <details key={s.key} className="rounded-lg border border-line p-3">
            <summary className="text-[13px] font-medium text-ink cursor-pointer">{s.label} ({list.length})</summary>
            <ul className="grid gap-3 mt-3">{list.map((x, i) => <Ponto key={i} x={x} byN={byN} pt={report.pt} />)}</ul>
          </details>
        );
      })}
      {report.scene.text && (
        <details className="rounded-lg border border-line p-3">
          <summary className="text-[13px] font-medium text-ink cursor-pointer">Cena de reconhecimento</summary>
          <p className="text-[13px] text-ink mt-3">{report.scene.text}</p>
          {report.scene.query && <p className={`${cls.help} mt-2`}>Busca no Google: <strong className="text-ink">{report.scene.query}</strong></p>}
          <p className={`${cls.help} mt-2`}>Cena montada pela IA com elementos das falas. Não é o relato de uma pessoa.</p>
        </details>
      )}
      {report.gaps && <p className={cls.help}>O que faltou: {report.gaps}</p>}
    </div>
  );
}

function Ponto({ x, byN, pt }: { x: Insight; byN: Map<number, Evidence>; pt: Record<string, string> }) {
  const tone = x.trust === 'alta' ? 'bg-pos/10 text-pos' : x.trust === 'hipotese' ? 'bg-warn/10 text-warn' : 'bg-surface-3 text-ink-subtle';
  return (
    <li className="grid gap-1.5">
      <div className="flex flex-wrap items-center gap-2"><span className="text-[14px] font-medium text-ink">{x.title}</span><span className={`${cls.tag} ${tone}`}>{TRUST_LABEL[x.trust]}</span></div>
      {x.text && <p className="text-[13px] text-ink">{x.text}</p>}
      {x.why && <p className="text-[13px] text-ink-muted">{x.why}</p>}
      {x.ids.length > 0 && (
        <details>
          <summary className="text-xs text-brand-text cursor-pointer">Ver {x.ids.length === 1 ? 'a fala' : `as ${x.ids.length} falas`}</summary>
          <ul className="grid gap-2 mt-2">
            {x.ids.map(n => byN.get(n)).filter((e): e is Evidence => !!e).map(e => (
              <li key={e.n} className="border-l-2 border-line-strong pl-3 text-[13px]">
                <p className="text-ink break-words">“{e.text}”</p>
                {pt[e.n] && <p className="text-ink-muted mt-1">Tradução da IA: {pt[e.n]}</p>}
                <p className="text-xs text-ink-subtle mt-1">{e.source}{e.date ? ` · ${e.date.split('-').reverse().join('/')}` : ''}{e.url && <> · <a href={e.url} target="_blank" rel="noreferrer" className="text-brand-text hover:underline inline-flex items-center gap-1">Abrir <ExternalLink size={11} aria-hidden="true" /></a></>}</p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}
