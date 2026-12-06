"use client";

import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, Sparkles, RefreshCw } from 'lucide-react';
import { api, cls, Empty, ErrorBox, int, moneyFn, post, qty, usd, when } from './ui';
import { Competition } from './Competition';

/** Tela 3: mercado fora do Google (Apify) e o cruzamento com o que já foi testado nas campanhas. */

const SOURCE_PT: Record<string, string> = { trends: 'Google Trends', reddit: 'Reddit', x: 'X (Twitter)', tiktok: 'TikTok', amazon: 'Amazon', anuncios: 'Quem anuncia no Google', transparencia: 'Ads Transparency' };
const SOURCE_HELP: Record<string, string> = {
  trends: 'Procura no Google dos EUA nos últimos 3 meses e as buscas que mais sobem',
  reddit: 'Posts do mês mais votados com o assunto',
  x: 'Posts em inglês com mais curtidas sobre o assunto (mínimo de 50 por busca)',
  tiktok: 'Vídeos sobre o assunto e as hashtags com mais views',
  amazon: 'Produtos que aparecem na busca, com nota e avaliações',
};

export function Market({ niche, days }: { niche: string; days: number }) {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [queries, setQueries] = useState('');
  const [sources, setSources] = useState<string[]>([]);
  const [auto, setAuto] = useState(false);

  const load = useCallback(async () => {
    setError('');
    const { ok, body } = await api(`/api/terms?view=market&niche=${niche}&days=${days}`);
    if (!ok) { setError(body.error || 'Não foi possível carregar.'); return; }
    setData(body);
    setQueries((body.niche?.market_queries || []).join(', '));
    setSources(body.niche?.market_sources || []);
    setAuto(!!body.niche?.market_auto);
  }, [niche, days]);
  useEffect(() => { setData(null); load(); }, [load]);
  // Coleta em andamento: confere de novo a cada 20 segundos.
  useEffect(() => {
    if (!data?.market?.running?.length) return;
    const t = setTimeout(load, 20000);
    return () => clearTimeout(t);
  }, [data, load]);

  const save = async () => {
    setBusy('save'); setMsg('');
    const { ok, body } = await post({ action: 'market_settings', niche, queries, sources, auto });
    setBusy('');
    if (!ok) setError(body.error || 'Não foi possível salvar.'); else { setMsg('Salvo.'); load(); }
  };
  const collect = async () => {
    setBusy('collect'); setMsg(''); setError('');
    await post({ action: 'market_settings', niche, queries, sources, auto });
    const { ok, body } = await post({ action: 'market_collect', niche, sources });
    setBusy('');
    if (!ok) setError(body.error || 'A coleta não começou.');
    else { setMsg(`Coleta começou: ${body.started.map((s: string) => SOURCE_PT[s]).join(', ')}. Leva de 1 a 5 minutos.${body.errors?.length ? ` ${body.errors.join(' ')}` : ''}`); load(); }
  };
  const cross = async () => {
    setBusy('cross'); setError('');
    const { ok, body } = await post({ action: 'market_cross', niche, days });
    setBusy('');
    if (!ok) setError(body.error || 'A IA não respondeu.'); else load();
  };

  if (error && !data) return <ErrorBox text={error} />;
  if (!data) return <div className="flex items-center gap-2 text-sm text-ink-subtle py-10"><Loader2 size={16} className="animate-spin" /> Lendo o mercado…</div>;
  if (data.empty) return <Empty>{data.reason}</Empty>;
  const m = data.market;
  const money = moneyFn(data.currency);
  const has = m.trends.length || m.reddit.posts || m.tiktok.videos || m.amazon.products || m.x.tweets;

  return (
    <div className="space-y-4">
      {!data.apify && (
        <div className="rounded-xl border border-warn/30 bg-warn/5 px-4 py-3 text-[13px]">
          <div className="font-medium text-ink">A Apify ainda não está ligada</div>
          <p className="text-ink-muted mt-1">Crie a conta em apify.com (o plano grátis dá US$ 5 por mês), copie a chave em Settings → API &amp; Integrations e coloque no servidor como <code className="text-ink">APIFY_TOKEN</code>. Daí as coletas abaixo passam a funcionar.</p>
        </div>
      )}

      <div className={`${cls.card} p-4 grid gap-3 lg:grid-cols-[2fr_auto_auto] items-end`}>
        <label className="grid gap-1"><span className={cls.label}>O que buscar fora do Google (até 6, separe por vírgula; em inglês, como as pessoas buscam)</span>
          <input className={cls.input} value={queries} onChange={e => setQueries(e.target.value)} placeholder="baking soda weight loss, gelatin trick, bariatric yogurt" /></label>
        <div className="grid gap-1">
          <span className={cls.label}>Fontes</span>
          <div className="flex gap-1.5 flex-wrap">
            {data.sources.map((s: string) => (
              <button key={s} aria-pressed={sources.includes(s)} title={SOURCE_HELP[s]} onClick={() => setSources(v => v.includes(s) ? v.filter(x => x !== s) : [...v, s])}
                className={`rounded-md border px-2.5 h-8 text-[13px] ${sources.includes(s) ? 'bg-surface-3 border-line-strong text-ink' : 'bg-surface-1 border-line text-ink-subtle'}`}>{sources.includes(s) ? '✓ ' : ''}{SOURCE_PT[s]}</button>
            ))}
          </div>
        </div>
        <div className="flex gap-2 items-center flex-wrap">
          <label className="flex items-center gap-1.5 text-[13px] text-ink-muted"><input type="checkbox" checked={auto} onChange={e => setAuto(e.target.checked)} className="accent-[rgb(var(--am-brand))]" /> 1 vez por semana</label>
          <button disabled={!!busy} onClick={save} className={`${cls.btn} ${cls.secondary}`}>Salvar</button>
          <button disabled={!!busy || !data.apify || !sources.length} onClick={collect} className={`${cls.btn} ${cls.primary}`}>
            {busy === 'collect' ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} aria-hidden="true" />} Coletar agora
          </button>
        </div>
        <p className={`${cls.help} lg:col-span-3`}>
          Cada coleta tem teto de US$ 0,15 a US$ 0,40 por fonte. Gasto neste mês: {usd(m.spent_month)}.
          {Object.entries(m.runs).map(([s, r]: any) => ` · ${SOURCE_PT[s]}: ${when(r.at)}${r.cost ? ` (${usd(r.cost)})` : ''}`).join('')}
        </p>
      </div>
      {msg && <p className="text-[13px] text-ink-muted" aria-live="polite">{msg}</p>}
      {m.running.length > 0 && <p className="text-[13px] text-ink-muted flex items-center gap-2" aria-live="polite"><Loader2 size={14} className="animate-spin" /> Coletando: {m.running.map((r: any) => SOURCE_PT[r.source]).join(', ')}. A tela atualiza sozinha.</p>}
      {m.errors.length > 0 && <ErrorBox text={m.errors.map((e: any) => `${SOURCE_PT[e.source]} (${when(e.at)}): ${e.error}`).join(' · ')} />}
      <ErrorBox text={error} />

      <Competition niche={niche} data={data} money={money} onStarted={load} />

      <h2 className={`${cls.h2} pt-2`}>Assuntos fora do Google</h2>
      {!has ? <Empty>Ainda não há coleta neste nicho.</Empty> : (
        <>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            <SourceCard title="Google Trends" tag="EUA · 3 meses" show={m.trends.length > 0}>
              {m.trends.map((t: any) => (
                <div key={t.query} className="flex justify-between gap-2"><span className="truncate">{t.query}</span>
                  <span className={t.change_pct === null ? 'text-ink-faint' : t.change_pct >= 0 ? 'text-pos' : 'text-neg'}>{t.change_pct === null ? '—' : `${t.change_pct >= 0 ? '▲' : '▼'} ${Math.abs(t.change_pct)}%`}</span></div>
              ))}
              {m.trends.some((t: any) => t.rising.length) && <div className="pt-2 text-ink-subtle text-xs">Buscas que mais sobem: {m.trends.flatMap((t: any) => t.rising.slice(0, 3).map((x: any) => `${x.query} (${x.value})`)).slice(0, 6).join(' · ')}</div>}
            </SourceCard>
            <SourceCard title="Reddit" tag={`${m.reddit.posts} posts`} show={m.reddit.posts > 0}>
              <div className="text-ink-subtle text-xs">{m.reddit.communities.map((c: any) => `r/${c.name} (${c.count})`).join(' · ')}</div>
              {m.reddit.top.slice(0, 4).map((p: any) => <a key={p.url} href={p.url} target="_blank" rel="noreferrer" className="block truncate hover:text-brand-text">{p.title} <span className="text-ink-subtle">· {p.comments} com.</span></a>)}
            </SourceCard>
            <SourceCard title="X (Twitter)" tag={`${m.x.tweets} posts`} show={m.x.tweets > 0}>
              {m.x.top.slice(0, 4).map((t: any) => <a key={t.url} href={t.url} target="_blank" rel="noreferrer" className="block truncate hover:text-brand-text">{t.title} <span className="text-ink-subtle">· {int(t.likes)} curtidas</span></a>)}
            </SourceCard>
            <SourceCard title="TikTok" tag={`${m.tiktok.videos} vídeos · ${int(m.tiktok.plays)} views`} show={m.tiktok.videos > 0}>
              <div className="text-ink-subtle text-xs">{m.tiktok.hashtags.slice(0, 6).map((h: any) => `#${h.name}`).join(' ')}</div>
              {m.tiktok.top.slice(0, 4).map((v: any) => <a key={v.url} href={v.url} target="_blank" rel="noreferrer" className="block truncate hover:text-brand-text">{v.title || '(sem texto)'} <span className="text-ink-subtle">· {int(v.plays)}</span></a>)}
            </SourceCard>
            <SourceCard title="Amazon" tag={`${m.amazon.products} produtos`} show={m.amazon.products > 0}>
              <div className="flex justify-between"><span>Preço médio</span><span className="text-ink">{m.amazon.avg_price ? `US$ ${qty(m.amazon.avg_price)}` : '—'}</span></div>
              <div className="flex justify-between"><span>Nota média</span><span className="text-ink">{m.amazon.avg_stars ?? '—'}</span></div>
              {m.amazon.top.slice(0, 3).map((a: any) => <a key={a.url} href={a.url} target="_blank" rel="noreferrer" className="block truncate hover:text-brand-text">{a.title} <span className="text-ink-subtle">· {int(a.reviews)} aval.</span></a>)}
            </SourceCard>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <div>
              <h2 className={cls.h2}>Assuntos em alta × o que já testamos</h2>
              {data.reading && <div className={cls.help}>Cruzamento feito em {when(data.reading.created_at)} · {String(data.reading.model || '').split('/').pop()} · {usd(data.reading.cost_usd)}</div>}
            </div>
            <button disabled={!!busy || !data.ai} onClick={cross} className={`${cls.btn} ${cls.primary}`}>
              {busy === 'cross' ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} aria-hidden="true" />} {data.reading ? 'Cruzar de novo' : 'Cruzar com a IA'}
            </button>
          </div>
          {data.reading ? (
            <>
              <div className={`${cls.card} overflow-x-auto`}>
                <table className="w-full border-collapse">
                  <thead><tr><th className={cls.th}>Assunto</th><th className={`${cls.th} !text-left`}>Onde aparece</th><th className={`${cls.th} !text-left`}>Força</th><th className={`${cls.th} !text-left`}>Nas nossas campanhas</th><th className={`${cls.th} !text-left`}>O que as pessoas falam</th></tr></thead>
                  <tbody>{data.reading.content.assuntos.map((a: any) => {
                    const t = a.tested;
                    const state = !t.terms ? { label: 'Nunca testado', c: 'bg-warn/10 text-warn' } : t.sales >= 1 ? { label: 'Já vende', c: 'bg-pos/10 text-pos' } : t.cost > 0 ? { label: 'Só gastou', c: 'bg-neg/10 text-neg' } : { label: 'Pouco clique', c: 'bg-surface-3 text-ink-subtle' };
                    return (
                      <tr key={a.assunto} className="hover:bg-surface-2 align-top">
                        <td className={`${cls.td} !h-auto py-2.5 text-ink`}>{a.assunto}<div className="text-[11px] text-ink-subtle">busca: “{a.busca}”</div></td>
                        <td className={`${cls.td} !text-left !h-auto py-2.5`}>{a.fontes.map((f: string) => SOURCE_PT[f]).join(' · ')}</td>
                        <td className={`${cls.td} !text-left !h-auto py-2.5`}><div className="h-1.5 w-24 rounded bg-surface-3 overflow-hidden" role="img" aria-label={`Força ${a.forca} de 5`}><div className="h-full bg-chart-1" style={{ width: `${a.forca * 20}%` }} /></div></td>
                        <td className={`${cls.td} !text-left !h-auto py-2.5`}><span className={`${cls.tag} ${state.c}`}>{state.label}</span>{t.terms ? <div className="text-[11px] text-ink-subtle mt-0.5">{t.terms} termos · {int(t.clicks)} cliques · {qty(t.sales)} vendas{t.cpa ? ` · ${money(t.cpa)}/venda` : ''}</div> : null}</td>
                        <td className={`${cls.td} !text-left !h-auto py-2.5 whitespace-normal min-w-[240px] text-ink-muted`}>{a.o_que_dizem}</td>
                      </tr>
                    );
                  })}</tbody>
                </table>
              </div>
              {data.reading.content.dores?.length > 0 && (
                <div className={`${cls.card} p-4`}>
                  <h3 className={cls.h2}>Dores e dúvidas que mais aparecem</h3>
                  <ul className="mt-2 space-y-1 text-[13px]">{data.reading.content.dores.map((d: string) => <li key={d}>• {d}</li>)}</ul>
                </div>
              )}
            </>
          ) : <Empty>Peça o cruzamento: a IA junta o que aparece nas fontes e o painel mostra quanto disso já foi testado nas campanhas do nicho.</Empty>}
        </>
      )}
    </div>
  );
}

function SourceCard({ title, tag, show, children }: { title: string; tag: string; show: boolean; children: React.ReactNode }) {
  return (
    <div className={`${cls.card} p-4 min-w-0`}>
      <div className="flex justify-between gap-2 items-start"><h3 className={cls.h2}>{title}</h3><span className={`${cls.tag} bg-surface-3 text-ink-subtle`}>{tag}</span></div>
      <div className="mt-2 space-y-1 text-[13px] text-ink-muted">{show ? children : <span className="text-ink-subtle">Sem coleta.</span>}</div>
    </div>
  );
}
