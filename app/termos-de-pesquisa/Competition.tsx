"use client";

import React, { useState } from 'react';
import { ExternalLink, Loader2, Search } from 'lucide-react';
import { cls, DataTable, ErrorBox, int, post, when } from './ui';

/**
 * Concorrência no Google, em dois passos (Apify):
 * 1) quem anuncia em cada palavra: os anúncios pagos que o Google mostra no
 *    celular, no país e na língua do nicho;
 * 2) os maiores anunciantes achados vão sozinhos para a Central de
 *    Transparência de Anúncios (Ads Transparency): quantos anúncios de
 *    pesquisa têm, quantos rodaram na última semana e desde quando anunciam.
 * (A busca do Transparency acha anunciante por nome ou site, não pela palavra.)
 */

const AD_USD = 0.012;
const TRANSPARENCY_USD = 0.09;
const FOLLOW_MAX = 5;
const MAX_WORDS = 9;
const brl = (v: number) => v.toFixed(2).replace('.', ',');
const split = (t: string) => [...new Set(t.split(/[\n,;]+/).map(x => x.trim()).filter(Boolean))];
const tag = (c?: string) => <span className={`${cls.tag} bg-surface-3 text-ink-subtle`}>{c || 'US'}</span>;
const dash = <span className="text-ink-faint">—</span>;

export function Competition({ niche, data, onStarted }: { niche: string; data: any; onStarted: () => void }) {
  const comp = data.competition || {};
  const countries: string[] = data.scope?.countries || ['US'];
  const running: any[] = data.market?.running || [];
  const readingWords = running.some(r => r.source === 'anuncios');
  const readingSites = running.filter(r => r.source === 'transparencia').length;
  const [words, setWords] = useState('');
  const [site, setSite] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const keywords: any[] = comp.keywords || [];
  // Anunciantes achados nas palavras + sites lidos à mão no Transparency.
  const fromWords: any[] = comp.advertisers || [];
  const seen = new Set(fromWords.map(a => `${a.domain}|${a.country}`));
  const advertisers: any[] = [
    ...fromWords,
    ...Object.values(comp.transparency || {}).filter((t: any) => !seen.has(`${t.domain}|${t.country}`))
      .map((t: any) => ({ key: t.key, domain: t.domain, name: t.names?.[0] || null, country: t.country, keywords: [], top: 0, transparency: t })),
  ];

  const list = split(words);
  const est = list.length ? Math.min(list.length, MAX_WORDS) * 3 * AD_USD * countries.length + FOLLOW_MAX * TRANSPARENCY_USD * countries.length : 0;

  const readWords = async () => {
    if (!list.length) { setError('Escreva pelo menos uma palavra, por exemplo: space heater'); return; }
    setBusy('words'); setError(''); setMsg('');
    const { ok, body } = await post({ action: 'market_collect', niche, source: 'anuncios', queries: list.slice(0, MAX_WORDS) });
    setBusy('');
    if (!ok) { setError(body.error || 'A leitura não começou.'); return; }
    setMsg(`Vendo quem anuncia em ${Math.min(list.length, MAX_WORDS)} palavra(s) (${body.started?.join(', ') || ''}). Leva de 1 a 3 minutos; depois o Ads Transparency lê os maiores anunciantes sozinho.`);
    onStarted();
  };

  const readSite = async (domain: string) => {
    const d = domain.trim().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].toLowerCase();
    if (!/\.[a-z]{2,}$/.test(d)) { setError('Digite o site do concorrente, por exemplo: ro.co'); return; }
    setBusy(d); setError(''); setMsg('');
    const { ok, body } = await post({ action: 'market_collect', niche, source: 'transparencia', queries: [d] });
    setBusy('');
    if (!ok) { setError(body.error || 'A coleta não começou.'); return; }
    setMsg(`Lendo os anúncios de ${d} (${body.started?.join(', ') || ''}). Leva de 1 a 3 minutos.`); setSite('');
    onStarted();
  };

  const off = !!busy || !data.apify;

  return (
    <div className={`${cls.card} p-4 space-y-4`}>
      <div>
        <h2 className={cls.h2}>Quem anuncia no Google nas suas palavras</h2>
        <p className={cls.help}>
          Vemos os anúncios que o Google mostra para cada palavra em {countries.join(', ')} (no celular) e, em seguida, o Ads Transparency lê sozinho os {FOLLOW_MAX} maiores anunciantes:
          quantos anúncios de pesquisa eles têm, quantos rodaram na última semana e desde quando anunciam. Lojas enormes (Amazon, Walmart, Target…) aparecem na lista, mas não são lidas.
          Cada leitura é uma foto do momento: o Google troca os anúncios a cada busca e muitas vezes não mostra nenhum. Por isso as leituras dos últimos 30 dias se somam;
          ler as mesmas palavras outras vezes deixa o quadro mais completo.
        </p>
      </div>

      <div className="space-y-2 max-w-[640px]">
        <label className="block text-[13px] text-ink-muted" htmlFor="comp-words">Palavras (uma por linha ou separadas por vírgula, até {MAX_WORDS}; no plano grátis da Apify cada 3 palavras viram uma coleta)</label>
        <textarea id="comp-words" rows={3} className={`${cls.input} w-full h-auto py-2`} value={words} onChange={e => { setWords(e.target.value); setError(''); }} placeholder={'space heater\nportable heater'} />
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={off || readingWords} onClick={readWords} className={`${cls.btn} ${cls.primary}`}>
            {busy === 'words' ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} aria-hidden="true" />} Ver quem anuncia
          </button>
          {(data.ad_terms || []).length > 0 && (
            <button type="button" className={`${cls.btn} ${cls.secondary}`} onClick={() => setWords((data.ad_terms as string[]).slice(0, MAX_WORDS).join('\n'))}>Usar as das minhas campanhas</button>
          )}
          {est > 0 && <span className="text-[12px] text-ink-subtle">até ~US$ {brl(est)} (US$ {brl(AD_USD)} por anúncio achado; palavra sem anúncio não custa)</span>}
        </div>
      </div>

      {(readingWords || readingSites > 0) && (
        <p className="text-[13px] text-ink-muted flex items-center gap-1.5" aria-live="polite">
          <Loader2 size={14} className="animate-spin" /> {readingWords ? 'vendo quem anuncia nas palavras…' : `lendo ${readingSites} anunciante(s) no Ads Transparency…`}
        </p>
      )}
      {msg && !readingWords && !readingSites && <p className="text-[13px] text-ink-muted" aria-live="polite">{msg}</p>}
      <ErrorBox text={error} />

      {keywords.length > 0 && (
        <div className="space-y-1.5">
          <h3 className="text-[13px] font-medium text-ink">Palavras lidas</h3>
          <div className="rounded-lg border border-line overflow-hidden">
            <DataTable label="Anunciantes por palavra" rows={keywords} rowKey={(k: any) => k.key || k.keyword} cols={[
              { key: 'kw', label: 'Palavra', text: true, main: true, min: '170px', cell: (k: any) => <><span className="text-ink">{k.keyword}</span> {tag(k.country)}</> },
              { key: 'n', label: 'Anunciantes', cell: (k: any) => <>{k.advertisers ? int(k.advertisers) : <span className="text-ink-subtle">nenhum</span>}<span className="block text-[12px] text-ink-subtle">{k.readings > 1 ? `${int(k.with_ads)} de ${int(k.readings)} leituras com anúncio` : '1 leitura'}</span></> },
              { key: 'who', label: 'Quem apareceu', text: true, wide: true, min: '240px', cell: (k: any) => k.ads?.length ? (
                <span className="flex flex-wrap gap-1">
                  {(k.ads as any[]).map((a: any) => (
                    <span key={a.domain || a.advertiser} className={`${cls.tag} ${a.position === 1 ? 'bg-brand/15 text-ink' : 'bg-surface-3 text-ink-muted'}`} title={a.title || ''}>
                      {a.position === 1 ? '1º ' : ''}{a.domain || a.advertiser}{k.readings > 1 && a.times ? ` · ${a.times}×` : ''}
                    </span>
                  ))}
                </span>
              ) : dash },
              { key: 'ours', label: 'Nas suas campanhas', cell: (k: any) => k.ours ? `${int(k.ours.clicks)} cliques · ${int(k.ours.sales)} vendas` : dash },
              { key: 'at', label: 'Lida em', cell: (k: any) => <span className="text-ink-subtle">{when(k.at)}</span> },
            ]} />
          </div>
        </div>
      )}

      {advertisers.length > 0 && (
        <div className="space-y-1.5">
          <h3 className="text-[13px] font-medium text-ink">Anunciantes no Ads Transparency</h3>
          <div className="rounded-lg border border-line overflow-hidden">
            <DataTable label="Anunciantes e seus anúncios no Ads Transparency" rows={advertisers} rowKey={(a: any) => a.key || `${a.domain}|${a.country}`} cols={[
              { key: 'site', label: 'Anunciante', text: true, main: true, min: '180px', cell: (a: any) => (
                <>
                  <span className="text-ink">{a.domain || a.name}</span> {tag(a.country)}
                  {a.giant && <span className={`${cls.tag} bg-surface-3 text-ink-subtle ml-1`}>loja grande</span>}
                  {a.name && a.domain && a.name.toLowerCase() !== a.domain ? <span className="block text-[12px] text-ink-subtle">{a.name}</span> : null}
                </>
              ) },
              { key: 'kws', label: 'Palavras', text: true, min: '140px', cell: (a: any) => a.keywords?.length
                ? <span title={a.keywords.join(', ')}>{int(a.keywords.length)}{a.top ? ` · ${int(a.top)}× em 1º` : ''}<span className="block text-[12px] text-ink-subtle">{a.keywords.slice(0, 3).join(', ')}{a.keywords.length > 3 ? '…' : ''}</span></span>
                : <span className="text-ink-subtle">site lido à mão</span> },
              { key: 'ads', label: 'Anúncios de pesquisa', cell: (a: any) => a.transparency ? `${int(a.transparency.ads)}${a.transparency.ads >= 60 ? '+' : ''}` : dash },
              { key: 'active7', label: 'Vistos em 7 dias', cell: (a: any) => a.transparency ? int(a.transparency.active7) : dash },
              { key: 'first', label: 'Anuncia desde', cell: (a: any) => a.transparency?.first ? a.transparency.first.split('-').reverse().join('/') : dash },
              { key: 'longest', label: 'Anúncio mais longo', cell: (a: any) => a.transparency?.longest ? `${int(a.transparency.longest)} dias` : dash },
              { key: 'acts', wide: true, label: 'Ações', text: true, cell: (a: any) => a.domain ? (
                <span className="flex flex-wrap gap-1">
                  <a href={`https://adstransparency.google.com/?region=${a.country || 'US'}&domain=${encodeURIComponent(a.domain)}`} target="_blank" rel="noreferrer" aria-label={`Abrir ${a.domain} no Ads Transparency`} className={`${cls.btn} ${cls.secondary} h-7`}><ExternalLink size={13} aria-hidden="true" /> Abrir</a>
                  <button disabled={off} onClick={() => readSite(a.domain)} className={`${cls.btn} ${cls.secondary} h-7`}>{a.transparency ? 'Atualizar' : 'Ler anúncios'}</button>
                </span>
              ) : dash },
            ]} />
          </div>
        </div>
      )}

      <form className="flex flex-wrap items-center gap-2 max-w-[640px]" onSubmit={e => { e.preventDefault(); readSite(site); }}>
        <label className="text-[13px] text-ink-muted w-full" htmlFor="comp-site">Ler um site específico no Ads Transparency (~US$ {brl(TRANSPARENCY_USD)} por site e país)</label>
        <input id="comp-site" className={`${cls.input} flex-1 min-w-[160px]`} value={site} onChange={e => { setSite(e.target.value); setError(''); }} placeholder="ro.co" />
        <button type="submit" disabled={off} className={`${cls.btn} ${cls.secondary}`}>
          {busy && busy !== 'words' ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} aria-hidden="true" />} Ler anúncios
        </button>
      </form>
    </div>
  );
}
