"use client";

import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, Sparkles, RefreshCw, TrendingUp } from 'lucide-react';
import { api, cls, Empty, ErrorBox, int, moneyFn, post, qty, usd, when } from './ui';
import { Competition } from './Competition';

/**
 * Tela 3: mercado fora do Google (Apify). No alto, as tendências do nicho agora
 * (o que se repete entre as fontes e está subindo) e a leitura da IA; depois
 * as fontes, uma a uma, e o concorrente no Ads Transparency.
 */

export const SOURCE_PT: Record<string, string> = {
  trends: 'Google Trends', tiktok_tags: 'TikTok em alta', tiktok: 'Vídeos TikTok', reddit: 'Reddit', x: 'X (Twitter)', amazon: 'Amazon',
  anuncios: 'Quem anuncia no Google', transparencia: 'Ads Transparency',
};
const SOURCE_HELP: Record<string, string> = {
  trends: 'Procura no Google dos EUA nos últimos 3 meses e as buscas que mais sobem (~US$ 0,03)',
  tiktok_tags: 'Hashtags de saúde em alta no TikTok dos EUA nos últimos 7 dias; vale para todos os nichos (~US$ 0,18)',
  tiktok: 'Vídeos do último mês sobre o assunto, com views e hashtags (~US$ 0,17)',
  reddit: 'Posts sobre o assunto, com votos e comentários (~US$ 0,10)',
  x: 'Posts em inglês com mais curtidas (~US$ 0,06)',
  amazon: 'Produtos que aparecem na busca, com avaliações e selo de mais vendido (~US$ 0,23)',
};
const MOMENT: Record<string, string> = { nascendo: 'bg-warn/10 text-warn', 'em alta': 'bg-pos/10 text-pos', constante: 'bg-surface-3 text-ink-subtle' };
const LEVEL: Record<string, string> = { forte: 'bg-pos/10 text-pos', nascendo: 'bg-warn/10 text-warn', 'em conversa': 'bg-surface-3 text-ink-subtle' };

function TestedTag({ t, money }: { t: any; money: (v: number | null) => string }) {
  const state = !t?.terms ? { label: 'Nunca testado', c: 'bg-warn/10 text-warn' } : t.sales >= 1 ? { label: 'Já vende', c: 'bg-pos/10 text-pos' } : t.cost > 0 ? { label: 'Só gastou', c: 'bg-neg/10 text-neg' } : { label: 'Pouco clique', c: 'bg-surface-3 text-ink-subtle' };
  return (
    <>
      <span className={`${cls.tag} ${state.c}`}>{state.label}</span>
      {t?.terms ? <div className="text-[11px] text-ink-subtle mt-0.5">{t.terms} termos · {int(t.clicks)} cliques · {qty(t.sales)} vendas{t.cpa ? ` · ${money(t.cpa)}/venda` : ''}</div> : null}
    </>
  );
}

export function Market({ niche, days }: { niche: string; days: number }) {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [queries, setQueries] = useState('');
  const [sources, setSources] = useState<string[]>([]);
  const [auto, setAuto] = useState(false);
  const [allSignals, setAllSignals] = useState(false);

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
  const trends: any[] = data.trends || [];
  const has = m.trends.length || m.reddit.posts || m.tiktok.videos || m.amazon.products || m.x.tweets || m.tiktok_tags?.length;
  const reading = data.reading?.content;
  const estimate = sources.reduce((sum, s) => sum + (Number((SOURCE_HELP[s] || '').match(/US\$ ([\d,]+)/)?.[1].replace(',', '.')) || 0), 0);

  return (
    <div className="space-y-4">
      {!data.apify && (
        <div className="rounded-xl border border-warn/30 bg-warn/5 px-4 py-3 text-[13px]">
          <div className="font-medium text-ink">A Apify ainda não está ligada</div>
          <p className="text-ink-muted mt-1">Coloque a chave da Apify no servidor como <code className="text-ink">APIFY_TOKEN</code> para as coletas abaixo funcionarem.</p>
        </div>
      )}

      {/* O que buscar */}
      <div className={`${cls.card} p-4 grid gap-3 lg:grid-cols-[2fr_auto] items-end`}>
        <label className="grid gap-1"><span className={cls.label}>Assuntos amplos do nicho, em inglês (até 5). Use o assunto geral (“weight loss drink”, “belly fat”), não o mecanismo: o que está surgindo aparece sozinho.</span>
          <input className={cls.input} value={queries} onChange={e => setQueries(e.target.value)} placeholder="weight loss drink, belly fat, lose weight fast" /></label>
        <div className="flex gap-2 items-center flex-wrap justify-end">
          <label className="flex items-center gap-1.5 text-[13px] text-ink-muted"><input type="checkbox" checked={auto} onChange={e => setAuto(e.target.checked)} className="accent-[rgb(var(--am-brand))]" /> 1 vez por semana</label>
          <button disabled={!!busy} onClick={save} className={`${cls.btn} ${cls.secondary}`}>Salvar</button>
          <button disabled={!!busy || !data.apify || !sources.length} onClick={collect} className={`${cls.btn} ${cls.primary}`}>
            {busy === 'collect' ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} aria-hidden="true" />} Coletar agora
          </button>
        </div>
        <div className="lg:col-span-2 flex gap-1.5 flex-wrap items-center">
          <span className={`${cls.label} mr-1`}>Fontes</span>
          {data.sources.map((s: string) => (
            <button key={s} aria-pressed={sources.includes(s)} title={SOURCE_HELP[s]} onClick={() => setSources(v => v.includes(s) ? v.filter(x => x !== s) : [...v, s])}
              className={`rounded-md border px-2.5 h-8 text-[13px] ${sources.includes(s) ? 'bg-surface-3 border-line-strong text-ink' : 'bg-surface-1 border-line text-ink-subtle'}`}>{sources.includes(s) ? '✓ ' : ''}{SOURCE_PT[s]}</button>
          ))}
          <span className={`${cls.help} ml-auto`}>
            Esta coleta: cerca de US$ {estimate.toFixed(2).replace('.', ',')} · gasto no mês: {usd(m.spent_month)}
          </span>
        </div>
      </div>
      {msg && <p className="text-[13px] text-ink-muted" aria-live="polite">{msg}</p>}
      {m.running.length > 0 && <p className="text-[13px] text-ink-muted flex items-center gap-2" aria-live="polite"><Loader2 size={14} className="animate-spin" /> Coletando: {m.running.map((r: any) => SOURCE_PT[r.source]).join(', ')}. A tela atualiza sozinha.</p>}
      {m.errors.length > 0 && <ErrorBox text={m.errors.map((e: any) => `${SOURCE_PT[e.source]} (${when(e.at)}): ${e.error}`).join(' · ')} />}
      <ErrorBox text={error} />

      {/* Tendências agora */}
      <div className={`${cls.card} p-4 space-y-4`}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className={`${cls.h2} flex items-center gap-1.5`}><TrendingUp size={16} className="text-brand-text" aria-hidden="true" /> Tendências agora</h2>
            <p className={cls.help}>O que se repete entre as fontes, com engajamento e sinal de subida (Trends, hashtag em alta, ou novo desde a coleta anterior), e quanto disso já foi testado nas campanhas.</p>
          </div>
          <button disabled={!!busy || !data.ai || !trends.length} onClick={cross} className={`${cls.btn} ${cls.primary}`}>
            {busy === 'cross' ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} aria-hidden="true" />} {data.reading ? 'Ler o movimento de novo' : 'Ler o movimento com a IA'}
          </button>
        </div>

        {reading?.movimento && (
          <div className="rounded-lg border border-brand/25 bg-brand/5 px-4 py-3">
            <div className={cls.label}>O movimento agora</div>
            <p className="text-[14px] text-ink mt-1">{reading.movimento}</p>
            <div className={`${cls.help} mt-1`}>Leitura de {when(data.reading.created_at)} · {String(data.reading.model || '').split('/').pop()} · {usd(data.reading.cost_usd)}</div>
          </div>
        )}

        {reading?.assuntos?.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full border-collapse">
              <thead><tr><th className={cls.th}>Tendência</th><th className={`${cls.th} !text-left`}>Momento</th><th className={`${cls.th} !text-left`}>Onde aparece</th><th className={`${cls.th} !text-left`}>Nas nossas campanhas</th><th className={`${cls.th} !text-left`}>O que as pessoas falam</th></tr></thead>
              <tbody>{reading.assuntos.map((a: any) => (
                <tr key={a.assunto} className="hover:bg-surface-2 align-top">
                  <td className={`${cls.td} !h-auto py-2.5 text-ink`}>{a.assunto}<div className="text-[11px] text-ink-subtle">busca: “{a.busca}”</div>
                    <div className="h-1 w-20 rounded bg-surface-3 overflow-hidden mt-1" role="img" aria-label={`Força ${a.forca} de 5`}><div className="h-full bg-chart-1" style={{ width: `${a.forca * 20}%` }} /></div></td>
                  <td className={`${cls.td} !text-left !h-auto py-2.5`}><span className={`${cls.tag} ${MOMENT[a.momento] || MOMENT.constante}`}>{a.momento || 'constante'}</span></td>
                  <td className={`${cls.td} !text-left !h-auto py-2.5 whitespace-normal min-w-[120px]`}>{a.fontes.map((f: string) => SOURCE_PT[f]).join(' · ')}</td>
                  <td className={`${cls.td} !text-left !h-auto py-2.5`}><TestedTag t={a.tested} money={money} /></td>
                  <td className={`${cls.td} !text-left !h-auto py-2.5 whitespace-normal min-w-[260px] text-ink-muted`}>{a.o_que_dizem}
                    {a.exemplos?.length > 0 && <div className="mt-1 space-y-0.5">{a.exemplos.slice(0, 2).map((e: any, i: number) => e.url
                      ? <a key={i} href={e.url} target="_blank" rel="noreferrer" className="block truncate max-w-[360px] text-[11px] text-brand-text hover:underline">{SOURCE_PT[e.src]}: {e.title}</a>
                      : <div key={i} className="truncate max-w-[360px] text-[11px] text-ink-subtle">{SOURCE_PT[e.src]}: {e.title}</div>)}</div>}
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
        {reading?.dores?.length > 0 && (
          <div><div className={cls.label}>Dores e dúvidas que mais aparecem</div><ul className="mt-1 space-y-0.5 text-[13px]">{reading.dores.map((d: string) => <li key={d}>• {d}</li>)}</ul></div>
        )}

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className={cls.label}>Sinais encontrados nas fontes ({trends.length})</div>
            {trends.length > 10 && <button onClick={() => setAllSignals(!allSignals)} className="text-[12px] text-brand-text hover:underline">{allSignals ? 'Mostrar menos' : 'Ver todos'}</button>}
          </div>
          {!trends.length ? <p className="text-[13px] text-ink-subtle mt-1">{has ? 'A última coleta não trouxe nada que se repita entre as fontes. Colete mais fontes ou use assuntos mais amplos.' : 'Ainda não há coleta neste nicho.'}</p> : (
            <div className="overflow-x-auto rounded-lg border border-line mt-1.5">
              <table className="w-full border-collapse">
                <thead><tr><th className={cls.th}>Trecho</th><th className={`${cls.th} !text-left`}>Sinal</th><th className={`${cls.th} !text-left`}>Fontes</th><th className={cls.th}>Menções</th><th className={`${cls.th} !text-left`}>Subindo</th><th className={`${cls.th} !text-left`}>Nas campanhas</th></tr></thead>
                <tbody>{(allSignals ? trends : trends.slice(0, 10)).map((t: any) => (
                  <tr key={t.phrase} className="hover:bg-surface-2 align-top">
                    <td className={`${cls.td} !h-auto py-2 text-ink max-w-[220px]`}><span className="block truncate" title={t.examples.map((e: any) => e.title).join(' · ')}>{t.phrase}</span></td>
                    <td className={`${cls.td} !text-left !h-auto py-2`}><span className={`${cls.tag} ${LEVEL[t.level]}`}>{t.level}</span></td>
                    <td className={`${cls.td} !text-left !h-auto py-2 whitespace-normal text-ink-muted text-[12px]`}>{t.sources.map((s: string) => SOURCE_PT[s]).join(' · ')}</td>
                    <td className={`${cls.td} !h-auto py-2`}>{t.mentions}</td>
                    <td className={`${cls.td} !text-left !h-auto py-2 text-[12px]`}>
                      {[t.rising ? `Trends ${t.rising}` : '', t.tiktok_up ? 'TikTok ↑' : '', t.change === 'nova' ? 'nova' : t.change === 'subindo' ? 'mais que antes' : t.change === 'caindo' ? 'menos que antes' : ''].filter(Boolean).join(' · ') || <span className="text-ink-faint">—</span>}
                    </td>
                    <td className={`${cls.td} !text-left !h-auto py-2`}><TestedTag t={t.tested} money={money} /></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {has ? (
        <>
          {m.tiktok_tags?.length > 0 && (
            <div className={`${cls.card} p-4`}>
              <div className="flex justify-between gap-2 items-start"><h3 className={cls.h2}>Hashtags de saúde em alta no TikTok</h3><span className={`${cls.tag} bg-surface-3 text-ink-subtle`}>EUA · 7 dias · {m.runs.tiktok_tags ? when(m.runs.tiktok_tags.at) : ''}</span></div>
              <p className={cls.help}>A lista geral de saúde do TikTok, de todos os assuntos. Seta para cima: subindo na semana.</p>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {m.tiktok_tags.slice(0, 40).map((t: any) => (
                  <a key={t.tag} href={t.url} target="_blank" rel="noreferrer" title={`${int(t.views)} views · ${int(t.posts)} posts`}
                    className={`rounded-md border px-2 py-0.5 text-[12px] hover:bg-surface-2 ${t.direction === 'up' ? 'border-pos/30 text-pos' : 'border-line text-ink-muted'}`}>#{t.tag}{t.direction === 'up' ? ' ↑' : ''}</a>
                ))}
              </div>
            </div>
          )}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            <SourceCard title="Google Trends" tag="EUA · 3 meses" show={m.trends.length > 0}>
              {m.trends.map((t: any) => (
                <div key={t.query} className="flex justify-between gap-2"><span className="truncate">{t.query}</span>
                  <span className={t.change_pct === null ? 'text-ink-faint' : t.change_pct >= 0 ? 'text-pos' : 'text-neg'}>{t.change_pct === null ? '—' : `${t.change_pct >= 0 ? '▲' : '▼'} ${Math.abs(t.change_pct)}%`}</span></div>
              ))}
              {m.trends.some((t: any) => t.rising.length) && <div className="pt-2 text-ink-subtle text-xs">Buscas que mais sobem: {m.trends.flatMap((t: any) => t.rising.slice(0, 3).map((x: any) => `${x.query} (${x.value})`)).slice(0, 8).join(' · ')}</div>}
            </SourceCard>
            <SourceCard title="Vídeos TikTok" tag={`${m.tiktok.videos} vídeos · ${int(m.tiktok.plays)} views`} show={m.tiktok.videos > 0}>
              <div className="text-ink-subtle text-xs">{m.tiktok.hashtags.slice(0, 6).map((h: any) => `#${h.name}`).join(' ')}</div>
              {m.tiktok.top.slice(0, 4).map((v: any) => <a key={v.url} href={v.url} target="_blank" rel="noreferrer" className="block truncate hover:text-brand-text">{v.title || '(sem texto)'} <span className="text-ink-subtle">· {int(v.plays)}</span></a>)}
            </SourceCard>
            <SourceCard title="Reddit" tag={`${m.reddit.posts} posts`} show={m.reddit.posts > 0}>
              <div className="text-ink-subtle text-xs">{m.reddit.communities.map((c: any) => `r/${c.name} (${c.count})`).join(' · ')}</div>
              {m.reddit.top.slice(0, 4).map((p: any) => <a key={p.url} href={p.url} target="_blank" rel="noreferrer" className="block truncate hover:text-brand-text">{p.title} <span className="text-ink-subtle">· {p.comments} com.</span></a>)}
            </SourceCard>
            <SourceCard title="X (Twitter)" tag={`${m.x.tweets} posts`} show={m.x.tweets > 0}>
              {m.x.top.slice(0, 4).map((t: any) => <a key={t.url} href={t.url} target="_blank" rel="noreferrer" className="block truncate hover:text-brand-text">{t.title} <span className="text-ink-subtle">· {int(t.likes)} curtidas</span></a>)}
            </SourceCard>
            <SourceCard title="Amazon" tag={`${m.amazon.products} produtos`} show={m.amazon.products > 0}>
              <div className="flex justify-between"><span>Preço médio</span><span className="text-ink">{m.amazon.avg_price ? `US$ ${qty(m.amazon.avg_price)}` : '—'}</span></div>
              <div className="flex justify-between"><span>Nota média</span><span className="text-ink">{m.amazon.avg_stars ?? '—'}</span></div>
              {m.amazon.top.slice(0, 3).map((a: any) => <a key={a.url || a.title} href={a.url || undefined} target="_blank" rel="noreferrer" className="block truncate hover:text-brand-text">{a.title} <span className="text-ink-subtle">· {int(a.reviews)} aval.</span></a>)}
            </SourceCard>
          </div>
        </>
      ) : null}

      <Competition niche={niche} data={data} onStarted={load} />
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
