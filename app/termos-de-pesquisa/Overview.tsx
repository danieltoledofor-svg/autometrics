"use client";

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Search, Sparkles, Plus } from 'lucide-react';
import { api, cls, Delta, Empty, ErrorBox, Growth, int, KIND, Kpi, moneyFn, post, qty, Seg, Signals, usd, when } from './ui';
import { TermDrawer } from './TermDrawer';

/** Tela 1: o nicho — áreas, números, quadro de decisão, leitura da IA e a tabela de termos. */

type Props = { niche: string; days: number; onMeta: (m: any) => void; openSettings: () => void };

export function Overview({ niche, days, onMeta, openSettings }: Props) {
  const [area, setArea] = useState('');
  const [kind, setKind] = useState('');
  const [signal, setSignal] = useState('');
  const [sort, setSort] = useState('cost');
  const [families, setFamilies] = useState(true);
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [reading, setReading] = useState<any>(null);
  const [asking, setAsking] = useState(false);
  const [aiError, setAiError] = useState('');
  const [jev, setJev] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<{ term: string; family: boolean } | null>(null);
  const [newArea, setNewArea] = useState<{ name: string; words: string; kind: string; evidence?: any; from_suggestion?: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const req = useRef(0);

  useEffect(() => { setArea(''); setReading(null); setJev({}); }, [niche]);
  useEffect(() => { const t = setTimeout(() => setSearch(q), 350); return () => clearTimeout(t); }, [q]);

  const load = useCallback(async () => {
    if (!niche) return;
    const id = ++req.current;
    setLoading(true); setError('');
    const p = new URLSearchParams({ view: 'overview', niche, days: String(days), area, kind, signal, sort, families: families ? '1' : '0', q: search });
    const { ok, body } = await api(`/api/terms?${p}`);
    if (id !== req.current) return;
    setLoading(false);
    if (!ok) { setError(body.error || 'Não foi possível carregar.'); return; }
    setData(body); onMeta(body); setReading(body.reading || null);
    // Termos em japonês, coreano…: traduz os que ainda não têm tradução e recarrega a lista.
    if (body.untranslated > 0) {
      const terms = (body.rows || []).filter((r: any) => !r.translation).map((r: any) => r.term);
      const t = await post({ action: 'translate', terms });
      if (t.ok && id === req.current) setData((d: any) => d && ({ ...d, rows: d.rows.map((r: any) => ({ ...r, translation: r.translation || t.body.translations?.[r.term] || null })) }));
    }
  }, [niche, days, area, kind, signal, sort, families, search, onMeta]);
  useEffect(() => { load(); }, [load]);

  // O Jev marca os termos que vendem e os que só gastam: padrão firme ou pode ser acaso.
  useEffect(() => {
    if (!data?.jev || !niche) return;
    let live = true;
    post({ action: 'jev', niche, days }).then(({ ok, body }) => { if (live && ok) setJev(body.jev || {}); });
    return () => { live = false; };
  }, [data?.jev, niche, days]);

  const money = moneyFn(data?.currency);
  const ask = async () => {
    setAsking(true); setAiError('');
    const { ok, body } = await post({ action: 'reading', niche, days, area });
    setAsking(false);
    if (!ok) setAiError(body.error || 'A IA não respondeu.'); else setReading(body.reading);
  };
  const saveArea = async () => {
    if (!newArea) return;
    setSaving(true);
    const { ok, body } = await post({ action: 'area_save', niche, ...newArea });
    setSaving(false);
    if (!ok) { setError(body.error || 'Não foi possível salvar.'); return; }
    setNewArea(null); load();
  };
  const refuse = async (phrase: string) => { await post({ action: 'area_refuse', niche, phrase }); load(); };

  if (error && !data) return <ErrorBox text={error} />;
  if (!data) return <div className="flex items-center gap-2 text-sm text-ink-subtle py-10"><Loader2 size={16} className="animate-spin" /> Somando os termos de todas as campanhas do nicho…</div>;
  if (data.empty) return <Empty>{data.reason} <button onClick={openSettings} className="text-brand-text hover:underline">Ajustar nichos</button></Empty>;

  const s = data.summary;
  const areaName = (id: string | null) => data.areas.find((a: any) => a.id === id)?.name || 'Sem área';
  const emerging = (data.suggestions || []).filter((x: any) => x.emerging);
  const others = (data.suggestions || []).filter((x: any) => !x.emerging);

  return (
    <div className="space-y-4">
      {/* Áreas do nicho */}
      <div className="flex flex-wrap items-center gap-2">
        <span className={`${cls.label} mr-1`}>Área</span>
        <AreaChip on={!area} onClick={() => setArea('')} label="Todas" n={data.areas.reduce((x: number, a: any) => x + a.terms, 0) + data.none.terms} />
        {data.areas.map((a: any) => <AreaChip key={a.id} on={area === a.id} onClick={() => setArea(a.id)} label={a.name} n={a.terms} title={`Palavras: ${a.words.join(', ')}${a.source === 'sistema' ? ' · criada pelo sistema' : ''}`} />)}
        <AreaChip on={area === 'none'} onClick={() => setArea('none')} label="Sem área (amplo)" n={data.none.terms} />
        <button onClick={() => setNewArea({ name: '', words: '', kind: 'mecanismo' })} className={`${cls.btn} ${cls.quiet} h-7 px-2`}><Plus size={14} aria-hidden="true" /> área</button>
      </div>

      {/* Mecanismo novo surgindo */}
      {emerging.length > 0 && (
        <div className="rounded-xl border border-brand/30 bg-brand/5 px-4 py-3" aria-live="polite">
          <div className="text-[13px] font-medium text-ink">Mecanismo novo aparecendo nos termos</div>
          <div className="mt-2 space-y-2">
            {emerging.slice(0, 3).map((x: any) => (
              <div key={x.phrase} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
                <span className="text-ink font-medium">“{x.phrase}”</span>
                <span className="text-ink-subtle">{x.terms} termos · {x.campaigns} campanhas · {int(x.clicks)} cliques ({int(x.clicks_7)} nos últimos 7 dias, {int(x.clicks_p7)} antes) · {qty(x.sales)} vendas{x.first_seen ? ` · desde ${x.first_seen.split('-').reverse().slice(0, 2).join('/')}` : ''}</span>
                <span className="flex gap-1.5 ml-auto">
                  <button onClick={() => setNewArea({ name: x.name, words: x.phrase, kind: 'mecanismo', from_suggestion: true, evidence: { terms: x.terms, campaigns: x.campaigns, clicks: x.clicks, examples: x.examples } })} className={`${cls.btn} ${cls.secondary} h-7`}>Criar estudo</button>
                  <button onClick={() => refuse(x.phrase)} className={`${cls.btn} ${cls.quiet} h-7`}>Não é mecanismo</button>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {newArea && (
        <div role="dialog" aria-label="Nova área" className={`${cls.card} p-4 grid gap-3 md:grid-cols-[1fr_2fr_auto_auto] items-end`}>
          <label className="grid gap-1"><span className={cls.label}>Nome da área</span>
            <input autoFocus className={cls.input} value={newArea.name} onChange={e => setNewArea({ ...newArea, name: e.target.value })} placeholder="Ex.: Iogurte bariátrico" /></label>
          <label className="grid gap-1"><span className={cls.label}>Palavras que o termo contém (separe por vírgula)</span>
            <input className={cls.input} value={newArea.words} onChange={e => setNewArea({ ...newArea, words: e.target.value })} placeholder="bariatric yogurt, yogurt trick" /></label>
          <Seg label="Tipo da área" value={newArea.kind} onChange={v => setNewArea({ ...newArea, kind: v })} options={[{ key: 'mecanismo', label: 'Mecanismo' }, { key: 'amplo', label: 'Amplo' }, { key: 'produto', label: 'Produto' }]} />
          <div className="flex gap-2">
            <button disabled={saving} onClick={saveArea} className={`${cls.btn} ${cls.primary}`}>{saving ? <Loader2 size={14} className="animate-spin" /> : null} Salvar</button>
            <button onClick={() => setNewArea(null)} className={`${cls.btn} ${cls.quiet}`}>Cancelar</button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <span className={cls.label}>Tipo</span>
        <Seg label="Tipo de termo" value={kind} onChange={setKind} options={[{ key: '', label: 'Todos' }, { key: 'mecanismo', label: 'Mecanismo' }, { key: 'amplo', label: 'Amplo' }, { key: 'cauda_longa', label: 'Cauda longa' }, { key: 'produto', label: 'Produto/marca' }]} />
        {loading && <Loader2 size={15} className="animate-spin text-ink-subtle ml-1" aria-label="Carregando" />}
        {data.other_currency > 0 && <span className={`${cls.help} ml-auto`}>{data.other_currency} campanha(s) em outra moeda ficaram de fora.</span>}
      </div>
      <ErrorBox text={error} />

      {/* Números */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <Kpi label="Termos com clique" value={int(s.terms)} sub={`em ${data.campaigns} campanhas`} />
        <Kpi label="Termos que venderam" value={int(s.selling)} sub={s.selling_prev ? <Delta now={s.selling} before={s.selling_prev} /> : `${qty(s.sales)} vendas`} />
        <Kpi label="Custo por venda dos termos" value={money(s.cpa)} sub={<Delta now={s.cpa} before={s.cpa_prev} lowerIsBetter />} />
        <Kpi label="Checkouts por venda" value={s.checkout?.per_sale ? qty(s.checkout.per_sale) : '—'}
          sub={s.checkout ? `${money(s.checkout.cost_per_checkout)} por checkout${s.checkout.share < 0.95 ? ` · ${Math.round(s.checkout.share * 100)}% do gasto mede checkout` : ''}` : 'as campanhas não medem checkout'} />
        <Kpi label="Crescendo agora" value={int(s.growing)} sub="cliques 7 dias vs. 7 anteriores" />
        <Kpi label="Só gasto" value={int(s.waste)} sub={`${money(s.waste_cost)} sem venda`} />
      </div>

      <div className="grid gap-3">
        <DecisionBoard points={data.map} money={money} onPick={t => setOpen({ term: t, family: families })} />
        <div className={`${cls.card} p-4 flex flex-col`}>
          <div className="flex flex-wrap justify-between gap-2 items-start">
            <h2 className={cls.h2}>Leitura da IA{area ? ` · ${area === 'none' ? 'Sem área' : areaName(area)}` : ''}</h2>
            {reading && <span className={`${cls.tag} bg-surface-3 text-ink-subtle`}>{String(reading.model || '').split('/').pop()} · {usd(reading.cost_usd)}</span>}
          </div>
          {reading ? (
            <>
              <div className={`${cls.help} mt-0.5`}>Feita em {when(reading.created_at)} · {reading.period === 'd7' ? '7' : reading.period === 'd90' ? '90' : '30'} dias</div>
              <ul className="mt-3 grid gap-x-6 gap-y-2.5 lg:grid-cols-2">
                {(reading.content?.pontos || []).map((p: any, i: number) => (
                  <li key={i} className="text-[13px] pl-3.5 relative before:absolute before:left-0 before:top-[7px] before:w-1.5 before:h-1.5 before:rounded-sm before:bg-line-strong">
                    <span className="text-ink font-medium">{p.titulo}.</span> {p.texto}
                  </li>
                ))}
              </ul>
            </>
          ) : <p className="text-[13px] text-ink-subtle mt-3">A IA lê os números deste nicho e aponta o que vende, o que cresce e o que só gasta. Custa menos de 1 centavo de dólar.</p>}
          <ErrorBox text={aiError} />
          <div className="mt-auto pt-3 flex flex-wrap gap-2 items-center">
            <button disabled={asking || !data.ai} onClick={ask} className={`${cls.btn} ${cls.primary}`}>
              {asking ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} aria-hidden="true" />} {reading ? 'Ler de novo' : 'Pedir leitura da IA'}
            </button>
            {!data.ai && <span className={cls.help}>A IA não está ligada neste servidor.</span>}
            {Object.keys(jev).length > 0 && <span className={`${cls.tag} bg-brand/15 text-brand-text`}>Jev: {Object.values(jev).filter(v => v === 'firme').length} padrões firmes · {Object.values(jev).filter(v => v === 'acaso').length} podem ser acaso</span>}
          </div>
        </div>
      </div>

      {/* Outros trechos que se repetem e ainda não têm área */}
      {others.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <span className={cls.label}>Também se repetem sem área:</span>
          {others.map((x: any) => (
            <button key={x.phrase} onClick={() => setNewArea({ name: x.name, words: x.phrase, kind: 'mecanismo', from_suggestion: true, evidence: { terms: x.terms, campaigns: x.campaigns, clicks: x.clicks, examples: x.examples } })}
              title={`Ex.: ${x.examples.join(' · ')}`} className="rounded-md border border-line bg-surface-1 px-2 py-0.5 text-ink-muted hover:bg-surface-2">
              “{x.phrase}” <span className="text-ink-subtle">{x.terms} termos · {qty(x.sales)} vendas</span>
            </button>
          ))}
        </div>
      )}

      {/* Tabela */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <h2 className={cls.h2}>Termos{area ? ` · ${area === 'none' ? 'Sem área' : areaName(area)}` : ''} <span className="text-ink-subtle font-normal text-[13px]">({int(data.total)})</span></h2>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative"><span className="sr-only">Buscar termo</span>
            <Search size={14} className="absolute left-2.5 top-2 text-ink-subtle" aria-hidden="true" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar termo" className={`${cls.input} pl-7 w-44`} />
          </label>
          <Seg label="Sinal" value={signal} onChange={setSignal} options={[{ key: '', label: 'Todos' }, { key: 'vende_bem', label: 'Vende bem' }, { key: 'crescendo', label: 'Crescendo' }, { key: 'so_gasto', label: 'Só gasto' }, { key: 'caro', label: 'Caro' }, { key: 'novo', label: 'Novo' }]} />
          <button aria-pressed={families} onClick={() => setFamilies(!families)} className={`${cls.btn} ${cls.secondary}`}>{families ? '✓ ' : ''}Juntar termos parecidos</button>
        </div>
      </div>
      <div className={`${cls.card} overflow-x-auto`}>
        <table className="w-full border-collapse">
          <thead><tr>
            <th className={cls.th}>Termo</th>
            <th className={`${cls.th} !text-left`}>Área · tipo</th>
            <th className={`${cls.th} !text-left`}>Sinal</th>
            <SortTh k="campaigns" label="Campanhas" sort={sort} setSort={setSort} plain />
            <SortTh k="clicks" label="Cliques" sort={sort} setSort={setSort} />
            <SortTh k="cpc" label="CPC médio" sort={sort} setSort={setSort} />
            <SortTh k="cost" label="Custo" sort={sort} setSort={setSort} />
            <SortTh k="sales" label="Vendas" sort={sort} setSort={setSort} />
            <SortTh k="cpa" label="Custo/venda" sort={sort} setSort={setSort} />
            <th className={cls.th}>Checkouts</th>
            <SortTh k="growth" label="7d vs ant." sort={sort} setSort={setSort} />
          </tr></thead>
          <tbody>
            {data.rows.map((r: any) => {
              const tone = r.signals.includes('vende_bem') ? 'text-pos' : r.signals.includes('caro') ? 'text-neg' : '';
              return (
                <tr key={r.term} className="hover:bg-surface-2">
                  <td className={`${cls.td} max-w-[280px]`}>
                    <button onClick={() => setOpen({ term: r.term, family: families })} className="text-left text-ink hover:text-brand-text truncate max-w-full block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded">
                      {r.term}{r.variations ? <span className="text-ink-subtle"> +{r.variations}</span> : null}
                      {jev[r.term] === 'firme' && <span className="ml-1.5 text-[11px] text-brand-text" title="Jev: padrão firme">● firme</span>}
                    </button>
                    {r.translation && <span className="block text-[11px] text-ink-subtle truncate">“{r.translation}”</span>}
                  </td>
                  <td className={`${cls.td} !text-left text-ink-muted max-w-[180px]`}><span className="block truncate">{areaName(r.area)}</span><span className="block text-[11px] text-ink-subtle">{KIND[r.kind]}</span></td>
                  <td className={`${cls.td} !text-left !whitespace-normal min-w-[96px] max-w-[150px]`}><Signals list={r.signals} /></td>
                  <td className={cls.td}>{r.campaigns}</td>
                  <td className={cls.td}>{int(r.clicks)}</td>
                  <td className={cls.td}>{r.clicks ? money(r.cost / r.clicks) : <span className="text-ink-faint">—</span>}</td>
                  <td className={cls.td}>{money(r.cost)}</td>
                  <td className={cls.td}>{qty(r.sales)}</td>
                  <td className={`${cls.td} ${tone}`}>{r.cpa === null ? <span className="text-ink-faint">—</span> : money(r.cpa)}</td>
                  <td className={cls.td}>{r.checkouts === null ? <span className="text-ink-faint" title="As campanhas deste termo não medem checkout">—</span> : qty(r.checkouts)}</td>
                  <td className={cls.td}><Growth c7={r.clicks_7} p7={r.clicks_p7} /></td>
                </tr>
              );
            })}
            {!data.rows.length && <tr><td colSpan={11} className="px-3 py-6 text-center text-[13px] text-ink-subtle">Nenhum termo com estes filtros.</td></tr>}
          </tbody>
        </table>
      </div>
      {data.total > data.rows.length && <p className={cls.help}>Mostrando {data.rows.length} de {int(data.total)}. Use a busca, os filtros ou a ordem das colunas para achar os outros.</p>}
      <p className={cls.help}>Vendas dos termos: conversões do Google das ações que não são checkout (o clique não informa o termo). Meta de cada termo: a meta de CPA das campanhas em que ele apareceu; sem meta, o custo por venda da campanha.</p>

      {open && <TermDrawer niche={niche} days={days} term={open.term} family={open.family} onClose={() => setOpen(null)} areaName={areaName} />}
    </div>
  );
}

function AreaChip({ on, onClick, label, n, title }: { on: boolean; onClick: () => void; label: string; n: number; title?: string }) {
  return (
    <button aria-pressed={on} onClick={onClick} title={title}
      className={`rounded-md border px-2.5 py-1 text-[13px] ${on ? 'bg-surface-3 border-line-strong text-ink' : 'bg-surface-1 border-line text-ink-muted hover:text-ink'}`}>
      {label} <span className="text-ink-subtle text-xs ml-0.5">{int(n)}</span>
    </button>
  );
}

function SortTh({ k, label, sort, setSort, plain }: { k: string; label: string; sort: string; setSort: (v: string) => void; plain?: boolean }) {
  if (plain) return <th className={cls.th}>{label}</th>;
  return (
    <th className={cls.th} aria-sort={sort === k ? 'descending' : 'none'}>
      <button onClick={() => setSort(k)} className={`hover:text-ink ${sort === k ? 'text-ink' : ''}`}>{label}{sort === k ? ' ↓' : ''}</button>
    </th>
  );
}

const BOXES = [
  { key: 'escalar', title: 'Escalar', help: 'vende dentro da meta e os cliques sobem', dot: 'bg-pos', text: 'text-pos' },
  { key: 'manter', title: 'Manter', help: 'vende dentro da meta, cliques parados ou caindo', dot: 'bg-chart-1', text: 'text-ink' },
  { key: 'observar', title: 'Observar', help: 'acima da meta ou sem venda, mas os cliques sobem', dot: 'bg-warn', text: 'text-warn' },
  { key: 'cortar', title: 'Cortar', help: 'acima da meta ou sem venda, e os cliques não sobem', dot: 'bg-neg', text: 'text-neg' },
] as const;

/** Quadro de decisão: os termos com mais gasto separados em 4 listas, cada termo numa linha legível. */
function DecisionBoard({ points, money, onPick }: { points: any[]; money: (v: number | null) => string; onPick: (term: string) => void }) {
  const [order, setOrder] = useState<'clicks' | 'growth' | 'cost'>('clicks');
  const [more, setMore] = useState<Record<string, boolean>>({});
  const maxClicks = Math.max(1, ...points.map(p => p.clicks));
  const key = (p: any) => order === 'clicks' ? p.clicks : order === 'cost' ? p.cost : (p.clicks_7 - p.clicks_p7);
  return (
    <div className={`${cls.card} p-4`}>
      <div className="flex flex-wrap justify-between items-start gap-2">
        <div>
          <h2 className={cls.h2}>Quadro de decisão</h2>
          <p className={cls.help}>Os {points.length} termos com mais gasto, pela meta de CPA de cada campanha e pelos cliques dos últimos 7 dias contra os 7 anteriores. Clique no termo para abrir.</p>
        </div>
        <Seg label="Ordenar o quadro" value={order} onChange={v => setOrder(v as any)} options={[{ key: 'clicks', label: 'Mais cliques' }, { key: 'growth', label: 'Subindo mais' }, { key: 'cost', label: 'Mais gasto' }]} />
      </div>
      {!points.length ? <p className="text-[13px] text-ink-subtle mt-3">Sem termos com gasto suficiente.</p> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4 mt-3">
          {BOXES.map(box => {
            const list = points.filter(p => p.box === box.key).sort((a, b) => key(b) - key(a));
            const shown = more[box.key] ? list.slice(0, 20) : list.slice(0, 6);
            return (
              <section key={box.key} className="rounded-lg border border-line bg-surface-1 p-3 flex flex-col">
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${box.dot}`} aria-hidden="true" />
                  <h3 className={`text-[13px] font-semibold ${box.text}`}>{box.title}</h3>
                  <span className="ml-auto text-[12px] text-ink-subtle">{list.length} termos · {money(list.reduce((s, p) => s + p.cost, 0))}</span>
                </div>
                <p className="text-[11px] text-ink-subtle mt-0.5 mb-2">{box.help}</p>
                {!list.length && <p className="text-[12px] text-ink-faint py-2">Nenhum termo aqui.</p>}
                <ul className="space-y-2.5">
                  {shown.map(p => (
                    <li key={p.term}>
                      <button onClick={() => onPick(p.term)} title={p.term} className="w-full text-left text-[13px] text-ink hover:text-brand-text truncate block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded">
                        {p.term}{p.variations ? <span className="text-ink-subtle"> +{p.variations}</span> : null}
                      </button>
                      <div className="flex items-center gap-2 mt-1">
                        <div className="flex-1 h-1.5 rounded-full bg-surface-3 overflow-hidden" aria-hidden="true">
                          <div className={`h-full rounded-full ${box.dot} opacity-70`} style={{ width: `${Math.max(3, Math.sqrt(p.clicks / maxClicks) * 100)}%` }} />
                        </div>
                        <span className="text-[11px] tabular-nums text-ink-muted whitespace-nowrap">{int(p.clicks)} cliques</span>
                      </div>
                      <div className="flex flex-wrap gap-x-2 text-[11px] tabular-nums text-ink-subtle mt-0.5">
                        <span>CPC {money(p.cpc)}</span>
                        <span>{p.sales >= 1 ? `${money(p.cpa)}/venda (${p.ratio.toFixed(1).replace('.', ',')}× meta)` : `sem venda · ${money(p.cost)}`}</span>
                        <Growth c7={p.clicks_7} p7={p.clicks_p7} />
                      </div>
                    </li>
                  ))}
                </ul>
                {list.length > 6 && (
                  <button onClick={() => setMore(m => ({ ...m, [box.key]: !m[box.key] }))} className="mt-auto pt-2 text-[12px] text-brand-text hover:underline self-start">
                    {more[box.key] ? 'Mostrar menos' : `Ver mais ${Math.min(list.length, 20) - 6}`}
                  </button>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
