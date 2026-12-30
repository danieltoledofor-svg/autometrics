"use client";

import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, Loader2, Trash2, TrendingUp } from 'lucide-react';
import { EXTRA_SOURCES, LISTS, PACE_LABEL, SOURCE_LABEL, TREND_SOURCES, type TrendItem, type TrendReport } from '@/lib/pages/trends';
import { api, cls, ErrorBox, Field, Notice, usd, when } from './shared';

/**
 * Tendências do nicho: aproveita as coletas da aba Termos, coleta o que falta e
 * organiza por assunto. Cada ponto abre os itens reais que o sustentam.
 */
const ROUTE = '/api/pages/trends';
const call = (body: any) => api(ROUTE, { method: 'POST', body: JSON.stringify(body) });
const FRESH = 7 * 86_400_000;
const old = (at?: string | null) => !at || Date.now() - new Date(at).getTime() > FRESH;

export function Tendencias({ value, onChange, angle, onAngle }: { value: string; onChange: (id: string) => void; angle: string; onAngle: (v: string) => void }) {
  const [info, setInfo] = useState<any>(null);
  const [niche, setNiche] = useState('');
  const [state, setState] = useState<any>(null);
  const [picked, setPicked] = useState<string[] | null>(null);   // null = o que falta ou está velho
  const [item, setItem] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => { api(ROUTE).then(({ ok, body }) => setInfo(ok ? body : { error: body.error || 'Não foi possível abrir os nichos.' })); }, []);

  // Coletas do nicho; com alguma em andamento, confere a cada 8 s.
  const read = useCallback(async (id: string) => { const { ok, body } = await api(`${ROUTE}?niche=${id}`).catch(() => ({ ok: false, body: {} as any })); return ok ? body : null; }, []);
  useEffect(() => {
    setState(null); setPicked(null);
  }, [niche]);
  useEffect(() => {
    if (!niche) return;
    let live = true, timer: any;
    const ask = async () => {
      const body = await read(niche);
      if (!live) return;
      if (body) setState(body);
      if (!body || body.sources.some((s: any) => s.open)) timer = setTimeout(ask, 8000);
    };
    ask();
    return () => { live = false; clearTimeout(timer); };
  }, [niche, tick, read]);

  // A análise ligada a esta página.
  useEffect(() => {
    if (!value) { setItem(null); return; }
    let live = true, timer: any;
    const ask = async () => {
      const { ok, status, body } = await api(`${ROUTE}?id=${value}`).catch(() => ({ ok: false, status: 0, body: {} as any }));
      if (!live) return;
      if (ok) { setItem(body.item); setNiche(cur => cur || body.item.niche_id); } else if (status === 404) { onChange(''); return; }
      if (!ok || body.item?.content?.status === 'analisando') timer = setTimeout(ask, 5000); else setTick(t => t + 1);
    };
    ask();
    return () => { live = false; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const chosen = info?.niches?.find((n: any) => n.id === niche);
  const by = new Map<string, any>((state?.sources || []).map((s: any) => [s.key, s]));
  const sel = picked ?? TREND_SOURCES.map(s => s.key as string).filter(k => { const s = by.get(k); return s && !s.open && old(s.at); });
  const cost = TREND_SOURCES.filter(s => sel.includes(s.key)).reduce((t, s) => t + s.usd * (s.perCountry ? chosen?.countries || 1 : 1), 0);
  // Só diz se há coleta: uma linha do Google Trends traz dezenas de buscas. Quem conta os itens é a API.
  const total = (state?.sources || []).reduce((t: number, s: any) => t + s.items, 0);
  const collecting = (state?.sources || []).some((s: any) => s.open);
  const act = async (body: any) => { setBusy(true); setError(''); const r = await call({ niche, ...body }); setBusy(false); if (!r.ok) setError(r.body.error || 'Não foi possível concluir.'); return r; };
  const collect = async () => { const r = await act({ action: 'collect', sources: sel }); if (r.ok) { if (r.body.errors?.length) setError(`Algumas fontes não começaram: ${r.body.errors.join(' ')}`); setPicked([]); setTick(t => t + 1); } };
  const analyze = async () => { const r = await act({ action: 'analyze' }); if (r.ok) onChange(r.body.id); };
  const remove = async () => {
    if (!confirm('Apagar esta análise de tendências? As coletas continuam guardadas na aba Termos.')) return;
    const r = await act({ action: 'delete', id: value });
    if (r.ok) { onChange(''); setTick(t => t + 1); }
  };

  const shown = item?.id === value ? item : null;
  const status = shown?.content?.status;
  return (
    <div className={`${cls.card} p-4 grid gap-4`}>
      <div>
        <h2 className={cls.h2}>Tendências do nicho (opcional)</h2>
        <p className={cls.help}>O que está subindo agora no Google, TikTok, YouTube e Reddit. Usa as coletas da aba Termos e entra na headline e na copy.</p>
      </div>
      {info?.error ? <Notice tone="warn">{info.error}</Notice> : <>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Nicho da aba Termos" help={chosen ? `Buscas: ${chosen.queries.join(', ') || 'nenhuma ainda'}. Para mudar, use a aba Termos.` : ''}>
            <select value={niche} onChange={e => { setNiche(e.target.value); setError(''); onChange(''); }} className={`${cls.input} h-10 w-full`}>
              <option value="">Escolha o nicho</option>
              {(info?.niches || []).map((n: any) => <option key={n.id} value={n.id}>{n.name}</option>)}
            </select>
          </Field>
          {(state?.readings?.length > 0 || value) && niche && (
            <Field label="Análise usada nesta página">
              <select value={value} onChange={e => onChange(e.target.value)} className={`${cls.input} h-10 w-full`}>
                <option value="">Nenhuma</option>
                {value && !state?.readings?.some((r: any) => r.id === value) && <option value={value}>Análise atual</option>}
                {(state?.readings || []).map((r: any) => <option key={r.id} value={r.id}>{when(r.created_at)}{r.status === 'erro' ? ' · com erro' : r.status === 'analisando' ? ' · em andamento' : ''}</option>)}
              </select>
            </Field>
          )}
        </div>

        {niche && !state && <p className={cls.help}>Vendo o que já foi coletado…</p>}
        {niche && state && !value && (
          <div className="rounded-xl border border-line bg-surface-2 p-3 grid gap-3">
            <fieldset className="grid gap-2">
              <legend className="text-xs font-medium text-ink-subtle mb-2">Fontes para coletar agora (marcadas: as que faltam ou têm mais de 7 dias)</legend>
              {TREND_SOURCES.map(s => {
                const st = by.get(s.key);
                return (
                  <label key={s.key} className="flex flex-wrap items-center gap-2 text-[13px] text-ink">
                    <input type="checkbox" className="accent-brand" disabled={st?.open || busy} checked={sel.includes(s.key)} onChange={e => setPicked(e.target.checked ? [...sel, s.key] : sel.filter(k => k !== s.key))} />
                    {s.label}
                    <span className={`text-xs ${st?.error && !st.open ? 'text-neg' : 'text-ink-subtle'}`}>{st?.open ? 'coletando…' : st?.error ? `erro na última coleta: ${st.error}` : st?.at ? `coletada em ${when(st.at)}` : 'ainda não coletada'}</span>
                  </label>
                );
              })}
              {EXTRA_SOURCES.some(k => by.get(k)?.items) && <p className={cls.help}>Também entram, da aba Termos: {EXTRA_SOURCES.filter(k => by.get(k)?.items).map(k => `${SOURCE_LABEL[k]} (${by.get(k).items})`).join(', ')}.</p>}
            </fieldset>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={collect} disabled={busy || !sel.length || !info?.apify} className={`${cls.btn} ${total > 0 && !sel.length ? cls.secondary : cls.primary} h-10`}>Coletar {sel.length === 1 ? '1 fonte' : `${sel.length} fontes`}{sel.length ? ` (perto de ${usd(cost, 2)})` : ''}</button>
              <button type="button" onClick={analyze} disabled={busy || collecting || !total || !info?.ai} className={`${cls.btn} ${total > 0 && !collecting ? cls.primary : cls.secondary} h-10`}>{busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <TrendingUp size={16} aria-hidden="true" />} Analisar tendências</button>
              <span className={`${cls.help} flex-1 min-w-[200px]`} role="status">{!info?.apify ? 'A Apify não está ligada no servidor.' : collecting ? 'Coletando. Leva alguns minutos; se você sair, continua sozinho.' : !total ? 'Colete pelo menos uma fonte para analisar.' : 'A análise usa a coleta mais nova de cada fonte e custa poucos centavos.'}</span>
            </div>
          </div>
        )}
        <ErrorBox text={error} />
        {value && !shown && <p className={cls.help}>Abrindo a análise…</p>}
        {status === 'analisando' && <div role="status" className="flex items-center gap-2 text-[13px] text-ink"><Loader2 size={14} className="animate-spin shrink-0" aria-hidden="true" /> A IA está lendo {shown.content.items.length} itens. Leva um ou dois minutos. Se você sair, fica guardada aqui.</div>}
        {status === 'erro' && <ErrorBox text={shown.content.error} />}
        {shown && status !== 'analisando' && (
          <div className="flex flex-wrap items-center gap-2">
            <span className={`${cls.help} flex-1 min-w-[200px]`}>{shown.content.niche} · {shown.content.items.length} itens · {when(shown.created_at)}{Number(shown.cost_usd) ? ` · análise custou ${usd(Number(shown.cost_usd))}` : ''}{old(shown.created_at) ? ' · tem mais de 7 dias' : ''}</span>
            <button type="button" onClick={() => onChange('')} className={`${cls.btn} ${cls.secondary}`}>Nova análise</button>
            <button type="button" onClick={remove} aria-label="Apagar esta análise" className={`${cls.btn} ${cls.quiet} w-8 px-0 justify-center hover:text-neg`}><Trash2 size={15} aria-hidden="true" /></button>
          </div>
        )}
        {status === 'pronta' && shown.content.report && <Quadro report={shown.content.report} items={shown.content.items} angle={angle} onAngle={onAngle} />}
      </>}
    </div>
  );
}

function Quadro({ report, items, angle, onAngle }: { report: TrendReport; items: TrendItem[]; angle: string; onAngle: (v: string) => void }) {
  const byN = new Map(items.map(i => [i.n, i]));
  const use = (v: string) => { if (!angle.trim() || angle === v || confirm('Trocar o ângulo que está no cluster por este?')) onAngle(v); };
  return (
    <div className="grid gap-3">
      {report.summary && <p className="text-[14px] text-ink">{report.summary}</p>}
      {report.dominant && <Notice>Um assunto domina mais da metade do que foi achado: <strong>{report.dominant}</strong>.</Notice>}
      <details className="rounded-lg border border-line p-3" open>
        <summary className="text-[13px] font-medium text-ink cursor-pointer">Assuntos ({report.clusters.length})</summary>
        <ul className="grid gap-3 mt-3">{report.clusters.map((c, i) => (
          <li key={i} className="grid gap-1.5">
            <div className="flex flex-wrap items-center gap-2"><span className="text-[14px] font-medium text-ink">{c.name}</span><span className={`${cls.tag} ${c.pace === 'subindo' ? 'bg-pos/10 text-pos' : c.pace === 'sinal' ? 'bg-warn/10 text-warn' : 'bg-surface-3 text-ink-subtle'}`}>{PACE_LABEL[c.pace]}</span></div>
            <p className="text-[13px] text-ink">{c.text}</p>
            {c.why && <p className="text-[13px] text-ink-muted">{c.why}</p>}
            <Fontes ids={c.ids} byN={byN} />
          </li>
        ))}</ul>
      </details>
      {LISTS.map(l => {
        const list = report.lists[l.key] || [];
        if (!list.length) return null;
        return (
          <details key={l.key} className="rounded-lg border border-line p-3">
            <summary className="text-[13px] font-medium text-ink cursor-pointer">{l.label} ({list.length})</summary>
            <ul className="grid gap-3 mt-3">{list.map((x, i) => (
              <li key={i} className="grid gap-1">
                <div className="flex flex-wrap items-start gap-2">
                  <span className="text-[13px] text-ink flex-1 min-w-[200px]">{x.text}</span>
                  {l.key === 'angles' && <button type="button" onClick={() => use(x.text)} disabled={angle === x.text} className={`${cls.btn} bg-brand/15 text-brand-text hover:bg-brand/25`}>{angle === x.text ? 'Em uso' : 'Usar este ângulo'}</button>}
                </div>
                {x.pt && x.pt !== x.text && <p className="text-[13px] text-ink-muted">{x.pt}</p>}
                {x.why && <p className="text-xs text-ink-subtle">{x.why}</p>}
                <Fontes ids={x.ids} byN={byN} />
              </li>
            ))}</ul>
          </details>
        );
      })}
      {report.gaps && <p className={cls.help}>O que faltou: {report.gaps}</p>}
    </div>
  );
}

function Fontes({ ids, byN }: { ids: number[]; byN: Map<number, TrendItem> }) {
  const list = ids.map(n => byN.get(n)).filter((i): i is TrendItem => !!i);
  return (
    <details>
      <summary className="text-xs text-brand-text cursor-pointer">Ver de onde veio ({list.length})</summary>
      <ul className="grid gap-2 mt-2">{list.map(i => (
        <li key={i.n} className="border-l-2 border-line-strong pl-3 text-[13px]">
          <p className="text-ink break-words">{i.title}</p>
          <p className="text-xs text-ink-subtle">{SOURCE_LABEL[i.src]} · {i.metric}{i.date ? ` · ${i.date.split('-').reverse().join('/')}` : ''}{i.url && <> · <a href={i.url} target="_blank" rel="noreferrer" className="text-brand-text hover:underline inline-flex items-center gap-1">Abrir <ExternalLink size={11} aria-hidden="true" /></a></>}</p>
        </li>
      ))}</ul>
    </details>
  );
}
