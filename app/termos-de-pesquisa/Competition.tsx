"use client";

import React, { useState } from 'react';
import { ExternalLink, Loader2, Search } from 'lucide-react';
import { cls, ErrorBox, int, post, when } from './ui';

/**
 * Concorrente no Google: os anúncios de pesquisa de um site nos EUA, pela
 * Central de Transparência de Anúncios (Ads Transparency), via Apify.
 * Quantos anúncios, quantos foram vistos na última semana e desde quando anuncia.
 */

const TRANSPARENCY_USD = 0.09;

export function Competition({ niche, data, onStarted }: { niche: string; data: any; onStarted: () => void }) {
  const list: any[] = Object.values(data.competition?.transparency || {}).sort((a: any, b: any) => String(b.at).localeCompare(String(a.at)));
  const running = (data.market?.running || []).some((r: any) => r.source === 'transparencia');
  const [site, setSite] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const read = async (domain: string) => {
    const d = domain.trim().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].toLowerCase();
    if (!/\.[a-z]{2,}$/.test(d)) { setError('Digite o site do concorrente, por exemplo: ro.co'); return; }
    setBusy(d); setError(''); setMsg('');
    const { ok, body } = await post({ action: 'market_collect', niche, source: 'transparencia', queries: [d] });
    setBusy('');
    if (!ok) { setError(body.error || 'A coleta não começou.'); return; }
    setMsg(`Lendo os anúncios de ${d}. Leva de 1 a 3 minutos.`); setSite('');
    onStarted();
  };

  return (
    <div className={`${cls.card} p-4 space-y-3`}>
      <div>
        <h2 className={cls.h2}>Concorrente no Google (Ads Transparency)</h2>
        <p className={cls.help}>Digite o site de um concorrente para ver quantos anúncios de pesquisa ele tem nos EUA, quantos rodaram na última semana e desde quando anuncia. Cerca de US$ {TRANSPARENCY_USD.toFixed(2).replace('.', ',')} por site.</p>
      </div>
      <form className="flex gap-2 max-w-[520px]" onSubmit={e => { e.preventDefault(); read(site); }}>
        <input className={`${cls.input} flex-1`} value={site} onChange={e => { setSite(e.target.value); setError(''); }} placeholder="ro.co" aria-label="Site do concorrente" />
        <button type="submit" disabled={!!busy || !data.apify || running} className={`${cls.btn} ${cls.primary}`}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} aria-hidden="true" />} Ler anúncios
        </button>
      </form>
      {running && <p className="text-[13px] text-ink-muted flex items-center gap-1.5" aria-live="polite"><Loader2 size={14} className="animate-spin" /> lendo o Ads Transparency…</p>}
      {msg && !running && <p className="text-[13px] text-ink-muted" aria-live="polite">{msg}</p>}
      <ErrorBox text={error} />

      {list.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full border-collapse">
            <thead><tr>
              <th className={cls.th}>Site</th><th className={cls.th}>Anúncios de pesquisa</th><th className={cls.th}>Vistos em 7 dias</th>
              <th className={cls.th}>Anuncia desde</th><th className={cls.th}>Anúncio mais longo</th><th className={cls.th}>Lido em</th><th className={cls.th} />
            </tr></thead>
            <tbody>{list.map((t: any) => (
              <tr key={t.domain} className="hover:bg-surface-2">
                <td className={`${cls.td} max-w-[260px]`}><span className="text-ink block truncate">{t.domain}</span><span className="block text-[11px] text-ink-subtle truncate">{t.names?.[0] || ''}</span></td>
                <td className={cls.td}>{int(t.ads)}{t.ads >= 60 ? '+' : ''}</td>
                <td className={cls.td}>{int(t.active7)}</td>
                <td className={cls.td}>{t.first ? t.first.split('-').reverse().join('/') : <span className="text-ink-faint">—</span>}</td>
                <td className={cls.td}>{t.longest ? `${int(t.longest)} dias` : <span className="text-ink-faint">—</span>}</td>
                <td className={`${cls.td} text-ink-subtle`}>{when(t.at)}</td>
                <td className={`${cls.td} whitespace-nowrap`}>
                  <a href={`https://adstransparency.google.com/?region=US&domain=${encodeURIComponent(t.domain)}`} target="_blank" rel="noreferrer" aria-label={`Abrir ${t.domain} no Ads Transparency`} className={`${cls.btn} ${cls.quiet} h-7 inline-flex`}><ExternalLink size={13} /></a>
                  <button disabled={!!busy || !data.apify || running} onClick={() => read(t.domain)} className={`${cls.btn} ${cls.secondary} h-7 ml-1`}>Atualizar</button>
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
