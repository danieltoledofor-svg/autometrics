"use client";

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Loader2, X } from 'lucide-react';
import { api, cls, DataTable, ddmm, ErrorBox, Growth, int, KIND, moneyFn, qty, Signals, when } from './ui';

/** Tela 2: um termo (ou a família dele) — dia a dia, campanhas, palavras-chave e o que se fala fora do Google. */

const MATCH: Record<string, string> = { EXACT: 'exata', PHRASE: 'frase', BROAD: 'ampla' };

export function TermDrawer({ niche, days, term, family, onClose, areaName }: { niche: string; days: number; term: string; family: boolean; onClose: () => void; areaName: (id: string | null) => string }) {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    setData(null); setError('');
    const p = new URLSearchParams({ view: 'term', niche, days: String(days), term, family: family ? '1' : '0' });
    api(`/api/terms?${p}`).then(({ ok, body }) => { if (!live) return; if (ok) setData(body); else setError(body.error || 'Não foi possível abrir o termo.'); });
    return () => { live = false; };
  }, [niche, days, term, family]);
  useEffect(() => {
    panel.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  const money = moneyFn(data?.currency);
  const r = data?.row;
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} aria-hidden="true" />
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`Termo ${term}`}
        className="relative w-full max-w-[860px] h-full overflow-y-auto bg-surface-1 border-l border-line-strong p-4 md:p-6 focus:outline-none">
        <div className="sticky top-0 z-10 -mx-4 md:-mx-6 -mt-4 md:-mt-6 px-4 md:px-6 pt-3 md:pt-5 pb-3 bg-surface-1 border-b border-line flex justify-between gap-3">
          <div className="min-w-0">
            <div className={cls.help}>{data?.niche?.name}{data?.area ? ` › ${data.area.name}` : ''}{r ? ` · ${KIND[r.kind]}` : ''}</div>
            <h2 className="text-[19px] md:text-[22px] leading-tight font-semibold tracking-[-0.4px] text-ink break-words">{term}</h2>
            {r?.translation && <div className="text-[13px] text-ink-subtle">Tradução: “{r.translation}”</div>}
            {data?.members?.length > 1 && <div className="text-[13px] text-ink-subtle mt-0.5">Família com {data.members.length} termos (mesmas palavras, em outra ordem ou no plural)</div>}
          </div>
          <button onClick={onClose} aria-label="Fechar" className={`${cls.btn} ${cls.secondary} w-9 h-9 px-0 justify-center shrink-0`}><X size={18} aria-hidden="true" /></button>
        </div>

        <ErrorBox text={error} />
        {!data && !error && <div className="flex items-center gap-2 text-sm text-ink-subtle py-10"><Loader2 size={16} className="animate-spin" /> Abrindo o termo…</div>}

        {r && (
          <div className="space-y-4 mt-3">
            <div className="flex flex-wrap gap-1 items-center">
              <Signals list={r.signals} />
              {data.jev && <span className={`${cls.tag} bg-brand/15 text-brand-text`} title="Leitura do Jev">Jev: {data.jev === 'firme' ? 'padrão firme' : 'pode ser acaso'}</span>}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Box label="Custo" value={money(r.cost)} />
              <Box label="Vendas" value={qty(r.sales)} sub={r.checkouts !== null ? `${qty(r.checkouts)} checkouts${r.sales >= 1 && r.checkouts ? ` · ${qty(r.checkouts / r.sales)} por venda` : ''}` : undefined} />
              <Box label="Custo por venda" value={money(r.cpa)} tone={r.cpa === null ? undefined : r.target && r.cpa <= r.target ? 'pos' : r.target && r.cpa > r.target * 1.25 ? 'neg' : undefined} sub={r.target ? `meta: ${money(r.target)}` : undefined} />
              <Box label="Cliques 7 dias" value={int(r.clicks_7)} sub={<Growth c7={r.clicks_7} p7={r.clicks_p7} />} />
            </div>

            <div className={`${cls.card} p-4`}>
              <div className="flex flex-wrap justify-between gap-x-3"><h3 className={cls.h2}>Dia a dia</h3>
                <span className={cls.help}><span className="inline-block w-2 h-2 rounded-sm bg-chart-2 mr-1" />custo <span className="inline-block w-2 h-2 rounded-sm bg-chart-1 ml-2 mr-1" />vendas</span></div>
              <DayChart days={data.days} money={money} />
            </div>

            <div>
              <div className="flex flex-wrap justify-between items-baseline gap-x-3 mb-2"><h3 className={cls.h2}>Em quais campanhas apareceu</h3><span className={cls.help}>{data.campaigns.length} campanhas · {data.period.days} dias</span></div>
              <div className={`${cls.card} overflow-hidden`}>
                <DataTable label="Campanhas em que o termo apareceu" rows={data.campaigns} rowKey={(c: any) => c.id} cols={[
                  { key: 'name', label: 'Campanha', text: true, main: true, min: '200px', cell: (c: any) => <Link href={`/products/${c.id}`} className="text-ink hover:text-brand-text">{c.name}</Link> },
                  { key: 'kw', wide: true, label: 'Palavra-chave que acionou', text: true, min: '180px', cell: (c: any) => c.keywords.length
                    ? <ul className="space-y-0.5 text-ink-muted">{c.keywords.map((k: any) => <li key={`${k.text}${k.match}`}>{k.text}{k.match ? <span className="text-ink-subtle"> · {MATCH[k.match] || k.match.toLowerCase()}</span> : null}</li>)}</ul>
                    : <span className="text-ink-faint">—</span> },
                  { key: 'cost', label: 'Custo', cell: (c: any) => money(c.cost) },
                  { key: 'sales', label: 'Vendas', cell: (c: any) => qty(c.sales) },
                  { key: 'cpa', label: 'Custo/venda', tone: (c: any) => c.cpa !== null && c.target ? (c.cpa <= c.target ? 'text-pos' : c.cpa > c.target * 1.25 ? 'text-neg' : '') : '',
                    cell: (c: any) => c.cpa === null ? <span className="text-ink-faint">—</span> : money(c.cpa) },
                ]} />
              </div>
            </div>

            {data.members.length > 1 && (
              <div>
                <h3 className={`${cls.h2} mb-2`}>Termos da família</h3>
                <div className="flex flex-wrap gap-1.5">{data.members.map((m: any) => (
                  <span key={m.term} className="rounded-md border border-line bg-surface-1 px-2 py-0.5 text-[12px] text-ink-muted">{m.term}{m.translation ? ` (“${m.translation}”)` : ''} <span className="text-ink-subtle">{int(m.clicks)} cl · {qty(m.sales)} v</span></span>
                ))}</div>
              </div>
            )}

            <div className={`${cls.card} p-4`}>
              <h3 className={cls.h2}>Fora do Google</h3>
              {data.outside.ads && (
                <p className="text-[13px] mt-2">No Google agora: <span className="text-ink font-medium">{data.outside.ads.advertisers} anunciantes</span> nesta busca
                  {data.outside.ads.ads.length ? <span className="text-ink-subtle"> ({[...new Set(data.outside.ads.ads.map((a: any) => a.domain))].slice(0, 5).join(' · ')})</span> : null}
                  <span className="text-ink-subtle"> · conferido {when(data.outside.ads.at)}</span></p>
              )}
              {!data.outside.collected ? (
                <p className="text-[13px] text-ink-subtle mt-2">Ainda não há coleta do mercado neste nicho. Ela é feita na aba “Mercado (fora do Google)”.</p>
              ) : (
                <ul className="mt-2 space-y-2 text-[13px] leading-[1.45] break-words">
                  {data.outside.trends.map((t: any) => <li key={t.query}>Google Trends (EUA, 3 meses): “{t.query}” {t.change_pct === null ? '' : <span className={t.change_pct >= 0 ? 'text-pos' : 'text-neg'}>{t.change_pct >= 0 ? '▲' : '▼'} {Math.abs(t.change_pct)}%</span>}</li>)}
                  {data.outside.reddit.map((p: any) => <li key={p.url}>Reddit r/{p.community}: <a href={p.url} target="_blank" rel="noreferrer" className="text-brand-text hover:underline">{p.title}</a> <span className="text-ink-subtle">({p.comments} comentários)</span></li>)}
                  {data.outside.tiktok.map((v: any) => <li key={v.url}>TikTok: <a href={v.url} target="_blank" rel="noreferrer" className="text-brand-text hover:underline">{v.title}</a> <span className="text-ink-subtle">({int(v.plays)} views)</span></li>)}
                  {(data.outside.x || []).map((t: any) => <li key={t.url}>X: <a href={t.url} target="_blank" rel="noreferrer" className="text-brand-text hover:underline">{t.title}</a> <span className="text-ink-subtle">({int(t.likes)} curtidas)</span></li>)}
                  {data.outside.amazon.map((a: any) => <li key={a.url}>Amazon: <a href={a.url} target="_blank" rel="noreferrer" className="text-brand-text hover:underline">{a.title}</a> <span className="text-ink-subtle">({a.stars ?? '—'} estrelas, {int(a.reviews)} avaliações)</span></li>)}
                  {!data.outside.trends.length && !data.outside.reddit.length && !data.outside.tiktok.length && !data.outside.amazon.length && !(data.outside.x || []).length && <li className="text-ink-subtle">A última coleta não trouxe nada com as palavras deste termo.</li>}
                </ul>
              )}
            </div>
            <p className={cls.help}>Área: {areaName(r.area)} · primeiro clique em {r.first_seen ? ddmm(r.first_seen) : '—'} · {r.campaigns} campanhas.</p>
          </div>
        )}
      </div>
    </div>
  );
}

function Box({ label, value, sub, tone }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: 'pos' | 'neg' }) {
  return (
    <div className={`${cls.card} p-3`}>
      <div className={cls.label}>{label}</div>
      <div className={`text-xl font-semibold mt-0.5 tabular-nums ${tone === 'pos' ? 'text-pos' : tone === 'neg' ? 'text-neg' : 'text-ink'}`}>{value}</div>
      {sub ? <div className="text-xs text-ink-subtle mt-0.5">{sub}</div> : null}
    </div>
  );
}

function DayChart({ days, money }: { days: { date: string; cost: number; sales: number }[]; money: (v: number) => string }) {
  const W = 640, H = 130, P = 6;
  const maxCost = Math.max(1, ...days.map(d => d.cost));
  const maxSales = Math.max(1, ...days.map(d => d.sales));
  const step = (W - 2 * P) / Math.max(1, days.length - 1);
  const pts = days.map((d, i) => `${P + i * step},${H - 18 - (d.cost / maxCost) * (H - 30)}`).join(' ');
  const [hover, setHover] = useState<number | null>(null);
  const h = hover !== null ? days[hover] : null;
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto mt-2" role="img" aria-label="Custo e vendas por dia" onMouseLeave={() => setHover(null)}>
        <line x1={0} y1={H - 18} x2={W} y2={H - 18} stroke="rgb(var(--am-line))" />
        {days.map((d, i) => d.sales > 0 && <rect key={d.date} x={P + i * step - 3} y={H - 18 - (d.sales / maxSales) * 50} width={6} height={(d.sales / maxSales) * 50} fill="rgb(var(--am-chart-1))" />)}
        <polyline fill="none" stroke="rgb(var(--am-chart-2))" strokeWidth={2} points={pts} />
        {days.map((d, i) => <rect key={`h${d.date}`} x={P + i * step - step / 2} y={0} width={step} height={H} fill="transparent" onMouseEnter={() => setHover(i)} />)}
      </svg>
      <div className="flex justify-between text-[12px] text-ink-subtle -mt-3"><span>{ddmm(days[0]?.date)}</span><span>{ddmm(days[days.length - 1]?.date)}</span></div>
      {h && <div className="text-[13px] text-ink-muted mt-1">{ddmm(h.date)}: {money(h.cost)} · {qty(h.sales)} vendas</div>}
    </div>
  );
}
