"use client";

import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, Sparkles, RefreshCw, TrendingUp } from 'lucide-react';
import { api, cls, DataTable, Empty, ErrorBox, int, moneyFn, post, qty, usd, when } from './ui';
import { Competition } from './Competition';

/**
 * Tela 3: mercado fora do Google (Apify). No alto, as tendências do nicho agora
 * (o que se repete entre as fontes e está subindo) e a leitura da IA; depois
 * as fontes, uma a uma, e o concorrente no Ads Transparency.
 */

export const SOURCE_PT: Record<string, string> = {
  trends: 'Google Trends', tiktok_tags: 'TikTok em alta', tiktok: 'Vídeos TikTok', reddit: 'Reddit', x: 'X (Twitter)', amazon: 'Amazon', youtube: 'YouTube',
  anuncios: 'Quem anuncia no Google', transparencia: 'Ads Transparency',
};
const SOURCE_HELP: Record<string, string> = {
  trends: 'Procura no Google de cada país nos últimos 3 meses e as buscas que mais sobem (~US$ 0,03 por país)',
  tiktok_tags: 'Hashtags em alta no TikTok na categoria escolhida, por país, nos últimos 7 dias; vale para todos os nichos (~US$ 0,18 por país)',
  tiktok: 'Vídeos do último mês sobre o assunto, vistos de cada país, com views e hashtags (~US$ 0,17 por país)',
  reddit: 'Posts sobre o assunto, com votos e comentários (~US$ 0,10)',
  x: 'Posts na língua escolhida com mais curtidas (~US$ 0,06)',
  amazon: 'Produtos da Amazon de cada país na busca, com avaliações e selo de mais vendido (~US$ 0,23 por país)',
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
  const [countries, setCountries] = useState<string[]>(['US']);
  const [lang, setLang] = useState('en');
  const [tiktok, setTiktok] = useState('29000000000');

  const load = useCallback(async () => {
    setError('');
    const { ok, body } = await api(`/api/terms?view=market&niche=${niche}&days=${days}`);
    if (!ok) { setError(body.error || 'Não foi possível carregar.'); return; }
    setData(body);
    setQueries((body.niche?.market_queries || []).join(', '));
    setSources(body.niche?.market_sources || []);
    setAuto(!!body.niche?.market_auto);
    setCountries(body.scope?.countries || ['US']); setLang(body.scope?.lang || 'en'); setTiktok(body.scope?.tiktok ?? '29000000000');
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
    const { ok, body } = await post({ action: 'market_settings', niche, queries, sources, auto, countries, lang, tiktok });
    setBusy('');
    if (!ok) setError(body.error || 'Não foi possível salvar.'); else { setMsg('Salvo.'); load(); }
  };
  const collect = async () => {
    setBusy('collect'); setMsg(''); setError('');
    const saved = await post({ action: 'market_settings', niche, queries, sources, auto, countries, lang, tiktok });
    if (!saved.ok) { setBusy(''); setError(saved.body.error || 'Não foi possível salvar.'); return; }
    const { ok, body } = await post({ action: 'market_collect', niche, sources });
    setBusy('');
    if (!ok) setError(body.error || 'A coleta não começou.');
    else { setMsg(`Coleta começou: ${body.started.join(', ')}. Leva de 1 a 5 minutos.${body.errors?.length ? ` ${body.errors.join(' ')}` : ''}`); load(); }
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
  const PER_COUNTRY = ['trends', 'tiktok_tags', 'tiktok', 'amazon'];
  const estimate = sources.reduce((sum, s) => sum + (Number((SOURCE_HELP[s] || '').match(/US\$ ([\d,]+)/)?.[1].replace(',', '.')) || 0) * (PER_COUNTRY.includes(s) ? countries.length : 1), 0);
  const opt = data.options || { countries: [], langs: [], tiktok: [], max_countries: 3 };
  const countryName = (c: string) => opt.countries.find((x: any) => x.code === c)?.name || c;
  const toggleCountry = (c: string) => setCountries(v => v.includes(c) ? (v.length > 1 ? v.filter(x => x !== c) : v) : v.length < opt.max_countries ? [...v, c] : v);

  return (
    <div className="space-y-4">
      {!data.apify && (
        <div className="rounded-xl border border-warn/30 bg-warn/5 px-4 py-3 text-[13px]">
          <div className="font-medium text-ink">A Apify ainda não está ligada</div>
          <p className="text-ink-muted mt-1">Coloque a chave da Apify no servidor como <code className="text-ink">APIFY_TOKEN</code> para as coletas abaixo funcionarem.</p>
        </div>
      )}

      {/* O que buscar */}
      <div className={`${cls.card} p-4 space-y-4`}>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div className="grid gap-1.5 content-start">
            <span className={cls.label}>Países do mercado (até {opt.max_countries})</span>
            <div className="flex flex-wrap gap-1.5">
              {countries.map(c => (
                <button key={c} onClick={() => toggleCountry(c)} aria-label={`Tirar ${countryName(c)}`} disabled={countries.length === 1}
                  className="h-8 px-2.5 rounded-md border border-brand/40 bg-brand/10 text-[13px] font-medium text-ink inline-flex items-center gap-1.5 disabled:cursor-default">
                  {countryName(c)} <span className="text-[11px] text-ink-subtle">{c}</span>{countries.length > 1 && <span aria-hidden="true" className="text-ink-subtle">×</span>}
                </button>
              ))}
              {countries.length < opt.max_countries && (
                <select aria-label="Acrescentar país" value="" onChange={e => e.target.value && toggleCountry(e.target.value)} className={`${cls.input} w-auto`}>
                  <option value="">+ país</option>
                  {opt.countries.filter((x: any) => !countries.includes(x.code)).map((x: any) => <option key={x.code} value={x.code}>{x.name}</option>)}
                </select>
              )}
            </div>
            <span className={cls.help}>Trends, TikTok e Amazon coletam cada país separado. Reddit e X não separam por país, só pela língua.</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 content-start">
            <label className="grid gap-1.5"><span className={cls.label}>Língua das buscas</span>
              <select value={lang} onChange={e => setLang(e.target.value)} className={cls.input}>
                {opt.langs.map((l: any) => <option key={l.code} value={l.code}>{l.name}</option>)}
              </select>
            </label>
            <label className="grid gap-1.5"><span className={cls.label}>Categoria do TikTok em alta</span>
              <select value={tiktok} onChange={e => setTiktok(e.target.value)} className={cls.input}>
                {opt.tiktok.map((c: any) => <option key={c.id || 'all'} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          </div>
        </div>

        <label className="grid gap-1.5"><span className={cls.label}>Assuntos amplos do nicho, em {(opt.langs.find((l: any) => l.code === lang)?.name || 'inglês').toLowerCase()} (até 5)</span>
          <input className={`${cls.input} h-10`} value={queries} onChange={e => setQueries(e.target.value)} placeholder={lang === 'es' ? 'bajar de peso, grasa abdominal' : lang === 'pt' ? 'emagrecer, gordura da barriga' : lang === 'de' ? 'heizlüfter, elektroheizung' : 'weight loss drink, belly fat, lose weight fast'} />
          <span className={cls.help}>Use o assunto geral, não o mecanismo: o que está surgindo aparece sozinho.</span>
        </label>

        <div className="grid gap-1.5">
          <span className={cls.label}>Fontes</span>
          <div className="flex gap-1.5 flex-wrap">
            {data.sources.map((s: string) => (
              <button key={s} aria-pressed={sources.includes(s)} title={SOURCE_HELP[s]} onClick={() => setSources(v => v.includes(s) ? v.filter(x => x !== s) : [...v, s])}
                className={`rounded-md border px-2.5 h-8 text-[13px] ${sources.includes(s) ? 'bg-surface-3 border-line-strong text-ink' : 'bg-surface-1 border-line text-ink-subtle'}`}>{sources.includes(s) ? '✓ ' : ''}{SOURCE_PT[s]}</button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 border-t border-line">
          <span className={`${cls.help} pt-2`}>
            Esta coleta: cerca de US$ {estimate.toFixed(2).replace('.', ',')}{countries.length > 1 ? ` (${countries.length} países)` : ''} · gasto no mês: {usd(m.spent_month)}
          </span>
          <div className="flex gap-2 items-center flex-wrap pt-2 sm:ml-auto">
            <label className="flex items-center gap-1.5 text-[13px] text-ink-muted"><input type="checkbox" checked={auto} onChange={e => setAuto(e.target.checked)} className="accent-[rgb(var(--am-brand))]" /> 1 vez por semana</label>
            <button disabled={!!busy} onClick={save} className={`${cls.btn} ${cls.secondary}`}>Salvar</button>
            <button disabled={!!busy || !data.apify || !sources.length} onClick={collect} className={`${cls.btn} ${cls.primary}`}>
              {busy === 'collect' ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} aria-hidden="true" />} Coletar agora
            </button>
          </div>
        </div>
      </div>
      {msg && <p className="text-[13px] text-ink-muted" aria-live="polite">{msg}</p>}
      {m.running.length > 0 && <p className="text-[13px] text-ink-muted flex items-center gap-2" aria-live="polite"><Loader2 size={14} className="animate-spin" /> Coletando: {m.running.map((r: any) => `${SOURCE_PT[r.source]}${r.country && countries.length > 1 ? ` ${r.country}` : ''}${r.queued ? ' (na fila)' : ''}`).join(', ')}. A tela atualiza sozinha.{m.running.some((r: any) => r.queued) ? ' A Apify grátis roda 5 coletas por vez; as outras esperam na fila e começam sozinhas.' : ''}</p>}
      {m.errors.length > 0 && <ErrorBox text={m.errors.map((e: any) => `${SOURCE_PT[e.source]}${e.country ? ` ${e.country}` : ''} (${when(e.at)}): ${e.error}`).join(' · ')} />}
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
          <div className="rounded-lg border border-line overflow-hidden">
            <DataTable label="Tendências lidas pela IA" rows={reading.assuntos} rowKey={(a: any) => a.assunto} cols={[
              { key: 'assunto', label: 'Tendência', text: true, main: true, min: '170px', cell: (a: any) => (
                <>
                  <span className="text-ink font-medium">{a.assunto}</span>
                  <span className="block text-[12px] text-ink-subtle">busca: “{a.busca}”</span>
                  <span className="mt-1 flex items-center gap-1.5" role="img" aria-label={`Força ${a.forca} de 5`}>
                    <span className="h-1 w-20 rounded bg-surface-3 overflow-hidden"><span className="block h-full bg-chart-1" style={{ width: `${a.forca * 20}%` }} /></span>
                    <span className="text-[11px] text-ink-subtle">força {a.forca}/5</span>
                  </span>
                </>
              ) },
              { key: 'momento', label: 'Momento', text: true, cell: (a: any) => <span className={`${cls.tag} ${MOMENT[a.momento] || MOMENT.constante}`}>{a.momento || 'constante'}</span> },
              { key: 'fontes', wide: true, label: 'Onde aparece', text: true, min: '120px', cell: (a: any) => a.fontes.map((f: string) => SOURCE_PT[f]).join(' · ') },
              { key: 'tested', label: 'Nas nossas campanhas', wide: true, text: true, min: '150px', cell: (a: any) => <TestedTag t={a.tested} money={money} /> },
              { key: 'dizem', wide: true, label: 'O que as pessoas falam', text: true, min: '280px', cell: (a: any) => (
                <>
                  <span className="text-ink-muted">{a.o_que_dizem}</span>
                  {a.exemplos?.length > 0 && <span className="mt-1.5 block space-y-1">{a.exemplos.slice(0, 2).map((e: any, i: number) => e.url
                    ? <a key={i} href={e.url} target="_blank" rel="noreferrer" className="block line-clamp-2 text-[12px] text-brand-text hover:underline">{SOURCE_PT[e.src]}: {e.title}</a>
                    : <span key={i} className="block line-clamp-2 text-[12px] text-ink-subtle">{SOURCE_PT[e.src]}: {e.title}</span>)}</span>}
                </>
              ) },
            ]} />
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
            <div className="rounded-lg border border-line overflow-hidden mt-1.5">
              <DataTable label="Sinais encontrados nas fontes" rows={allSignals ? trends : trends.slice(0, 10)} rowKey={(t: any) => t.phrase} cols={[
                { key: 'phrase', label: 'Assunto', text: true, main: true, min: '150px', cell: (t: any) => <span className="text-ink" title={t.examples.map((e: any) => e.title).join(' · ')}>{t.phrase}</span> },
                { key: 'level', label: 'Sinal', text: true, cell: (t: any) => <span className={`${cls.tag} ${LEVEL[t.level]}`}>{t.level}</span> },
                { key: 'sources', label: 'Fontes', text: true, min: '160px', cell: (t: any) => <span className="text-ink-muted">{t.sources.map((x: string) => SOURCE_PT[x]).join(' · ')}</span> },
                { key: 'mentions', label: 'Menções', cell: (t: any) => t.mentions },
                { key: 'rising', label: 'Subindo', text: true, min: '110px', cell: (t: any) => [t.rising ? `Trends ${t.rising}` : '', t.tiktok_up ? 'TikTok ↑' : '', t.change === 'nova' ? 'nova' : t.change === 'subindo' ? 'mais que antes' : t.change === 'caindo' ? 'menos que antes' : ''].filter(Boolean).join(' · ') || <span className="text-ink-faint">—</span> },
                { key: 'tested', label: 'Nas campanhas', wide: true, text: true, min: '170px', cell: (t: any) => <TestedTag t={t.tested} money={money} /> },
              ]} />
            </div>
          )}
        </div>
      </div>

      {has ? (
        <>
          {m.tiktok_tags?.length > 0 && (
            <div className={`${cls.card} p-4`}>
              <div className="flex flex-wrap justify-between gap-x-2 gap-y-1 items-start"><h3 className={cls.h2}>Hashtags em alta no TikTok · {opt.tiktok.find((c: any) => c.id === tiktok)?.name || 'todas'}</h3><span className={`${cls.tag} bg-surface-3 text-ink-subtle`}>{(m.runs.tiktok_tags?.countries || countries).join(', ')} · 7 dias · {m.runs.tiktok_tags ? when(m.runs.tiktok_tags.at) : ''}</span></div>
              <p className={cls.help}>A lista geral da categoria no TikTok, de todos os assuntos. Seta para cima: subindo na semana.</p>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {m.tiktok_tags.slice(0, 40).map((t: any) => (
                  <a key={t.tag} href={t.url} target="_blank" rel="noreferrer" title={`${int(t.views)} views · ${int(t.posts)} posts${t.countries?.length ? ` · ${t.countries.join(', ')}` : ''}`}
                    className={`rounded-md border px-2 py-0.5 text-[12px] hover:bg-surface-2 ${t.direction === 'up' ? 'border-pos/30 text-pos' : 'border-line text-ink-muted'}`}>#{t.tag}{t.direction === 'up' ? ' ↑' : ''}{countries.length > 1 && t.countries?.length ? <span className="text-ink-faint"> {t.countries.join('·')}</span> : null}</a>
                ))}
              </div>
            </div>
          )}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            <SourceCard title="Google Trends" tag={`${(m.runs.trends?.countries || countries).join(", ")} · 3 meses`} show={m.trends.length > 0}>
              {m.trends.map((t: any) => (
                <div key={t.query} className="flex justify-between gap-2"><span className="min-w-0 break-words">{t.query}</span>
                  <span className={t.change_pct === null ? 'text-ink-faint' : t.change_pct >= 0 ? 'text-pos' : 'text-neg'}>{t.change_pct === null ? '—' : `${t.change_pct >= 0 ? '▲' : '▼'} ${Math.abs(t.change_pct)}%`}</span></div>
              ))}
              {m.trends.some((t: any) => t.rising.length) && <div className="pt-2 text-ink-subtle text-xs">Buscas que mais sobem: {m.trends.flatMap((t: any) => t.rising.slice(0, 3).map((x: any) => `${x.query} (${x.value})`)).slice(0, 8).join(' · ')}</div>}
            </SourceCard>
            <SourceCard title="Vídeos TikTok" tag={`${m.tiktok.videos} vídeos · ${int(m.tiktok.plays)} views`} show={m.tiktok.videos > 0}>
              <div className="text-ink-subtle text-xs break-words">{m.tiktok.hashtags.slice(0, 6).map((h: any) => `#${h.name}`).join(' ')}</div>
              {m.tiktok.top.slice(0, 4).map((v: any) => <a key={v.url} href={v.url} target="_blank" rel="noreferrer" className="block line-clamp-2 leading-[1.45] hover:text-brand-text">{v.title || '(sem texto)'} <span className="text-ink-subtle">· {int(v.plays)}</span></a>)}
            </SourceCard>
            <SourceCard title="Reddit" tag={`${m.reddit.posts} posts`} show={m.reddit.posts > 0}>
              <div className="text-ink-subtle text-xs break-words">{m.reddit.communities.map((c: any) => `r/${c.name} (${c.count})`).join(' · ')}</div>
              {m.reddit.top.slice(0, 4).map((p: any) => <a key={p.url} href={p.url} target="_blank" rel="noreferrer" className="block line-clamp-2 leading-[1.45] hover:text-brand-text">{p.title} <span className="text-ink-subtle">· {p.comments} com.</span></a>)}
            </SourceCard>
            <SourceCard title="X (Twitter)" tag={`${m.x.tweets} posts`} show={m.x.tweets > 0}>
              {m.x.top.slice(0, 4).map((t: any) => <a key={t.url} href={t.url} target="_blank" rel="noreferrer" className="block line-clamp-2 leading-[1.45] hover:text-brand-text">{t.title} <span className="text-ink-subtle">· {int(t.likes)} curtidas</span></a>)}
            </SourceCard>
            <SourceCard title="Amazon" tag={`${m.amazon.products} produtos`} show={m.amazon.products > 0}>
              <div className="flex justify-between"><span>Preço médio</span><span className="text-ink">{m.amazon.avg_price ? `${m.amazon.currency || ''} ${qty(m.amazon.avg_price)}`.trim() : countries.length > 1 ? 'moedas diferentes' : '—'}</span></div>
              <div className="flex justify-between"><span>Nota média</span><span className="text-ink">{m.amazon.avg_stars ?? '—'}</span></div>
              {m.amazon.top.slice(0, 3).map((a: any) => <a key={a.url || a.title} href={a.url || undefined} target="_blank" rel="noreferrer" className="block line-clamp-2 leading-[1.45] hover:text-brand-text">{a.title} <span className="text-ink-subtle">· {int(a.reviews)} aval.{a.country && countries.length > 1 ? ` · ${a.country}` : ''}</span></a>)}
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
      <div className="flex flex-wrap justify-between gap-x-2 gap-y-1 items-start"><h3 className={cls.h2}>{title}</h3><span className={`${cls.tag} bg-surface-3 text-ink-subtle`}>{tag}</span></div>
      <div className="mt-2 space-y-1 text-[13px] text-ink-muted">{show ? children : <span className="text-ink-subtle">Sem coleta.</span>}</div>
    </div>
  );
}
