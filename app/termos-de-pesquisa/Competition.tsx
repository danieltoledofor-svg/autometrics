"use client";

import React, { useEffect, useState } from 'react';
import { ExternalLink, Loader2, Search } from 'lucide-react';
import { cls, ErrorBox, int, post, qty, Signals, when } from './ui';

/**
 * Concorrência no Google: quantos anunciantes aparecem agora em cada palavra
 * (página de resultados do Google, EUA, computador) e, para cada anunciante,
 * o retrato da Central de Transparência de Anúncios (pelo site dele).
 */

const PER_KEYWORD_USD = 0.011;
const TRANSPARENCY_USD = 0.09;

function level(n: number) {
  if (n === 0) return { label: 'ninguém', c: 'bg-pos/10 text-pos' };
  if (n <= 2) return { label: 'pouca', c: 'bg-pos/10 text-pos' };
  if (n <= 4) return { label: 'média', c: 'bg-warn/10 text-warn' };
  return { label: 'alta', c: 'bg-neg/10 text-neg' };
}

export function Competition({ niche, data, money, onStarted }: { niche: string; data: any; money: (v: number | null) => string; onStarted: () => void }) {
  const comp = data.competition || { keywords: [], advertisers: [] };
  const running: string[] = (data.market?.running || []).map((r: any) => r.source);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    // Começa com as palavras já conferidas; sem nenhuma, com as sugeridas pelos termos do nicho.
    const done = comp.keywords.map((k: any) => k.keyword);
    setText((done.length ? done : data.ad_terms || []).slice(0, 15).join('\n'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [niche]);

  const list = [...new Set(text.split(/[\n,]/).map(s => s.trim()).filter(Boolean))].slice(0, 15);
  const run = async (source: 'anuncios' | 'transparencia', queries: string[], key: string) => {
    setBusy(key); setError(''); setMsg('');
    const { ok, body } = await post({ action: 'market_collect', niche, source, queries });
    setBusy('');
    if (!ok) { setError(body.error || 'A coleta não começou.'); return; }
    setMsg(source === 'anuncios' ? `Conferindo ${queries.length} palavras no Google. Leva de 1 a 3 minutos.` : `Lendo os anúncios de ${queries[0]} no Ads Transparency. Leva de 1 a 3 minutos.`);
    onStarted();
  };

  return (
    <div className={`${cls.card} p-4 space-y-4`}>
      <div className="flex flex-wrap justify-between items-start gap-2">
        <div>
          <h2 className={cls.h2}>Concorrência no Google</h2>
          <p className={cls.help}>Quantos anunciantes aparecem agora na pesquisa do Google (EUA, computador) em cada palavra, e há quanto tempo cada um anuncia (Ads Transparency).</p>
        </div>
        {running.includes('anuncios') && <span className="text-[13px] text-ink-muted flex items-center gap-1.5"><Loader2 size={14} className="animate-spin" /> conferindo palavras…</span>}
      </div>

      <div className="grid gap-3 lg:grid-cols-[1fr_auto] items-end">
        <label className="grid gap-1"><span className={cls.label}>Palavras para conferir (uma por linha, até 15). Começa com as que mais venderam e mais gastaram no nicho.</span>
          <textarea rows={3} value={text} onChange={e => setText(e.target.value)} className="px-3 py-2 rounded-lg bg-surface-1 border border-line-strong text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand" />
        </label>
        <div className="grid gap-1 justify-items-end">
          <button disabled={!!busy || !data.apify || !list.length || running.includes('anuncios')} onClick={() => run('anuncios', list, 'kw')} className={`${cls.btn} ${cls.primary}`}>
            {busy === 'kw' ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} aria-hidden="true" />} Ver quem anuncia
          </button>
          <span className={cls.help}>{list.length} palavras · cerca de US$ {(list.length * PER_KEYWORD_USD).toFixed(2).replace('.', ',')}</span>
        </div>
      </div>
      {msg && <p className="text-[13px] text-ink-muted" aria-live="polite">{msg}</p>}
      <ErrorBox text={error} />

      {comp.keywords.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full border-collapse">
            <thead><tr>
              <th className={cls.th}>Palavra</th><th className={`${cls.th} !text-left`}>Disputa</th><th className={`${cls.th} !text-left`}>Quem aparece</th>
              <th className={cls.th}>Nossos cliques</th><th className={cls.th}>Nosso CPC</th><th className={cls.th}>Nossas vendas</th><th className={`${cls.th} !text-left`}>Sinal</th><th className={cls.th}>Conferido</th>
            </tr></thead>
            <tbody>{comp.keywords.map((k: any) => {
              const l = level(k.advertisers);
              const o = k.ours;
              return (
                <tr key={k.keyword} className="hover:bg-surface-2">
                  <td className={`${cls.td} text-ink max-w-[240px] truncate`} title={k.keyword}>{k.keyword}</td>
                  <td className={`${cls.td} !text-left`}><span className={`${cls.tag} ${l.c}`}>{k.advertisers} · {l.label}</span>{k.products > 0 && <span className="ml-1 text-[11px] text-ink-subtle">+{k.products} Shopping</span>}</td>
                  <td className={`${cls.td} !text-left text-ink-muted max-w-[280px] truncate`} title={k.ads.map((a: any) => `${a.position ? `${a.position}º ` : ''}${a.domain}`).join(' · ')}>
                    {k.ads.length ? [...new Set(k.ads.map((a: any) => a.domain))].slice(0, 4).join(' · ') : <span className="text-ink-faint">nenhum anúncio</span>}
                  </td>
                  <td className={cls.td}>{o ? int(o.clicks) : <span className="text-ink-faint">—</span>}</td>
                  <td className={cls.td}>{o?.cpc ? money(o.cpc) : <span className="text-ink-faint">—</span>}</td>
                  <td className={cls.td}>{o ? qty(o.sales) : <span className="text-ink-faint">—</span>}</td>
                  <td className={`${cls.td} !text-left`}>{o ? <Signals list={o.signals} /> : null}</td>
                  <td className={`${cls.td} text-ink-subtle`}>{when(k.at)}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      )}

      {comp.advertisers.length > 0 && (
        <div>
          <h3 className={cls.h2}>Anunciantes que mais aparecem</h3>
          <p className={cls.help}>Em quantas das palavras conferidas cada um aparece. O Ads Transparency mostra quantos anúncios de pesquisa ele tem nos EUA e desde quando anuncia (cerca de US$ {TRANSPARENCY_USD.toFixed(2).replace('.', ',')} por anunciante).</p>
          <div className="overflow-x-auto rounded-lg border border-line mt-2">
            <table className="w-full border-collapse">
              <thead><tr>
                <th className={cls.th}>Anunciante</th><th className={cls.th}>Palavras</th><th className={cls.th}>Em 1º lugar</th>
                <th className={cls.th}>Anúncios de pesquisa</th><th className={cls.th}>Vistos em 7 dias</th><th className={cls.th}>Anuncia desde</th><th className={cls.th} />
              </tr></thead>
              <tbody>{comp.advertisers.map((a: any) => {
                const t = a.transparency;
                return (
                  <tr key={a.domain} className="hover:bg-surface-2">
                    <td className={`${cls.td} max-w-[260px]`}>
                      <span className="text-ink block truncate">{a.domain}</span>
                      <span className="block text-[11px] text-ink-subtle truncate" title={a.titles.join(' · ')}>{t?.names?.[0] || a.titles[0] || ''}</span>
                    </td>
                    <td className={cls.td} title={a.keywords.join(' · ')}>{a.keywords.length}</td>
                    <td className={cls.td}>{a.top}</td>
                    <td className={cls.td}>{t ? `${int(t.ads)}${t.ads >= 60 ? '+' : ''}` : <span className="text-ink-faint">—</span>}</td>
                    <td className={cls.td}>{t ? int(t.active7) : <span className="text-ink-faint">—</span>}</td>
                    <td className={cls.td}>{t?.first ? t.first.split('-').reverse().join('/') : <span className="text-ink-faint">—</span>}</td>
                    <td className={`${cls.td} whitespace-nowrap`}>
                      <a href={`https://adstransparency.google.com/?region=US&domain=${encodeURIComponent(a.domain)}`} target="_blank" rel="noreferrer" aria-label={`Abrir ${a.domain} no Ads Transparency`} className={`${cls.btn} ${cls.quiet} h-7 inline-flex`}><ExternalLink size={13} /></a>
                      <button disabled={!!busy || !data.apify || running.includes('transparencia')} onClick={() => run('transparencia', [a.domain], a.domain)} className={`${cls.btn} ${cls.secondary} h-7 ml-1`}>
                        {busy === a.domain ? <Loader2 size={13} className="animate-spin" /> : null}{t ? 'Atualizar' : 'Ler anúncios'}
                      </button>
                    </td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
          {running.includes('transparencia') && <p className="text-[13px] text-ink-muted mt-2 flex items-center gap-1.5"><Loader2 size={14} className="animate-spin" /> lendo o Ads Transparency…</p>}
        </div>
      )}
    </div>
  );
}
