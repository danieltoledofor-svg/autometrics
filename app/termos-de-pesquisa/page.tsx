"use client";

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { LayoutGrid, LogOut, Moon, Package, Settings as SettingsIcon, Sparkles, Sun, Target, Route, TextSearch, FileCode2 } from 'lucide-react';
import { Inter } from 'next/font/google';
import { supabase } from '@/lib/supabaseClient';
import { useAuthGuard } from '@/lib/useAuthGuard';
import { useIsOwner } from '@/lib/useIsOwner';
import { applyTheme } from '@/lib/theme';
import { Logo } from '@/app/components/Logo';
import { api, cls, ErrorBox, Seg } from './ui';
import { Overview } from './Overview';
import { Market } from './Market';
import { Plan } from './Plan';
import { Settings } from './Settings';

const inter = Inter({ subsets: ['latin'], display: 'swap' });

/**
 * Aba Termos: os termos de pesquisa de todas as campanhas, por nicho e por área
 * (mecanismo). Nas campanhas (números e mapa), Mercado (fora do Google, pela
 * Apify), Planejar teste (IA) e Nichos e áreas. Números em /api/terms.
 */

const NAV = [
  { href: '/dashboard', Icon: LayoutGrid, label: 'Dashboard', short: 'Dashboard' },
  { href: '/planning', Icon: Target, label: 'Metas', short: 'Metas' },
  { href: '/products', Icon: Package, label: 'Campanhas', short: 'Campanhas' },
  { href: '/analise-ia', Icon: Sparkles, label: 'Análise de IA', short: 'Análise IA' },
  { href: '/termos-de-pesquisa', Icon: TextSearch, label: 'Termos', short: 'Termos' },
  { href: '/rastreamento', Icon: Route, label: 'Rastreamento', short: 'Rastreio' },
  { href: '/paginas', Icon: FileCode2, label: 'Páginas', short: 'Páginas', owner: true },
  { href: '/integration', Icon: SettingsIcon, label: 'Integração', short: 'Integração' },
];
const HERE = '/termos-de-pesquisa';
const SAVED = 'autometrics_termos';
const GROUPS = [{ key: 'nutra', label: 'Nutra' }, { key: 'ecom', label: 'E-com' }];
type View = 'campanhas' | 'mercado' | 'plano' | 'ajustes';

export default function TermsPage() {
  const { authChecked } = useAuthGuard();
  const ownerNav = useIsOwner();
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [email, setEmail] = useState('');
  const [niches, setNiches] = useState<any[]>([]);
  const [niche, setNiche] = useState('');
  const [group, setGroup] = useState('nutra');
  const [days, setDays] = useState(30);
  const [view, setView] = useState<View>('campanhas');
  const [meta, setMeta] = useState<any>(null);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const t = localStorage.getItem('autometrics_theme') as 'dark' | 'light' | null;
    if (t) setTheme(t);
    try {
      const s = JSON.parse(localStorage.getItem(SAVED) || '{}');
      if ([7, 30, 90].includes(s.days)) setDays(s.days);
      if (typeof s.niche === 'string') setNiche(s.niche);
      if (s.group === 'nutra' || s.group === 'ecom') setGroup(s.group);
      if (['campanhas', 'mercado', 'plano', 'ajustes'].includes(s.view)) setView(s.view);
    } catch { /* primeira vez */ }
    supabase.auth.getSession().then(({ data: { session } }) => setEmail(session?.user?.email || ''));
  }, []);
  useEffect(() => { applyTheme(theme); }, [theme]);
  useEffect(() => { try { localStorage.setItem(SAVED, JSON.stringify({ niche, days, view, group })); } catch { /* sem armazenamento */ } }, [niche, days, view, group]);

  const loadNiches = useCallback(async () => {
    const { ok, body } = await api('/api/terms?view=niches');
    if (!ok) { setError(body.error || 'Não foi possível carregar os nichos.'); return; }
    const list = body.niches.filter((n: any) => !n.hidden);
    setNiches(list);
    setNiche(cur => (list.some((n: any) => n.id === cur) ? cur : (list.find((n: any) => n.campaigns.length)?.id || list[0]?.id || '')));
  }, []);
  useEffect(() => { if (authChecked) loadNiches(); }, [authChecked, loadNiches, tick]);
  const onMeta = useCallback((m: any) => setMeta(m), []);
  useEffect(() => {
    if (!niches.length || niches.some(n => n.id === niche && (n.category || 'nutra') === group)) return;
    const list = niches.filter(n => (n.category || 'nutra') === group);
    setNiche(list.find(n => n.campaigns.length)?.id || list[0]?.id || '');
  }, [niches, group, niche]);

  const isDark = theme === 'dark';
  const navItem = 'w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors';
  const current = niches.find(n => n.id === niche);
  const inGroup = niches.filter(n => (n.category || 'nutra') === group);
  const firstOf = (g: string) => { const list = niches.filter(n => (n.category || 'nutra') === g); return list.find(n => n.campaigns.length)?.id || list[0]?.id || ''; };
  const pickGroup = (g: string) => { setGroup(g); if (!niches.some(n => n.id === niche && (n.category || 'nutra') === g)) setNiche(firstOf(g)); };

  if (!authChecked) return <div className="min-h-screen bg-canvas" />;
  return (
    <div className={`${inter.className} legivel min-h-screen font-sans flex bg-canvas text-ink-muted`}>
      <aside className="hidden md:flex md:w-60 shrink-0 border-r border-line bg-surface-1 flex-col sticky top-0 h-screen z-20">
        <div className="h-16 flex items-center justify-start px-5 border-b border-line overflow-hidden shrink-0"><Logo /></div>
        <nav className="flex-1 px-3 py-4 space-y-0.5">
          {NAV.filter(n => !('owner' in n) || ownerNav).map(({ href, Icon, label }) => (
            <Link key={href} href={href} aria-current={href === HERE ? 'page' : undefined}
              className={href === HERE ? `${navItem} bg-surface-2 text-ink` : `${navItem} text-ink-subtle hover:bg-surface-2 hover:text-ink`}>
              <Icon size={18} aria-hidden="true" className={href === HERE ? 'text-brand-text' : ''} /> <span>{label}</span>
            </Link>
          ))}
        </nav>
        <div className="p-3 border-t border-line">
          <button onClick={async () => { await supabase.auth.signOut(); window.location.href = '/'; }} className={`${navItem} text-ink-subtle hover:text-neg hover:bg-neg/10`}>
            <LogOut size={18} aria-hidden="true" /> <span className="truncate">Sair ({email.split('@')[0]})</span>
          </button>
        </div>
      </aside>

      <main className="flex-1 min-w-0 pb-24 md:pb-0">
        <div className="max-w-[1500px] mx-auto px-4 md:px-8 py-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-[22px] font-semibold tracking-[-0.4px] text-ink">Termos de pesquisa</h1>
              <p className="text-[13px] text-ink-subtle mt-0.5">O que as pessoas digitaram e clicou nas suas campanhas, cruzado por nicho e por área.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(view === 'campanhas' || view === 'mercado') && <Seg label="Período" value={String(days)} onChange={v => setDays(Number(v))} options={[{ key: '7', label: '7 dias' }, { key: '30', label: '30 dias' }, { key: '90', label: '90 dias' }]} />}
              <button onClick={() => { const t = isDark ? 'light' : 'dark'; setTheme(t); localStorage.setItem('autometrics_theme', t); }} aria-label={isDark ? 'Mudar para o tema claro' : 'Mudar para o tema escuro'} className={`${cls.btn} ${cls.secondary} w-8 px-0 justify-center`}>
                {isDark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
              </button>
            </div>
          </div>

          <ErrorBox text={error} />

          {/* Grupo (Nutra, E-com) e, dentro dele, o nicho escolhido numa lista */}
          <div className={`${cls.card} p-3 sm:p-4 flex flex-col sm:flex-row sm:items-end gap-3`}>
            <div className="grid gap-1.5">
              <span className={cls.label}>O que você anuncia</span>
              <div role="group" aria-label="Grupo de nichos" className="inline-flex bg-surface-2 border border-line rounded-lg p-1 gap-1">
                {GROUPS.map(g => {
                  const count = niches.filter(n => (n.category || 'nutra') === g.key).length;
                  const on = group === g.key;
                  return (
                    <button key={g.key} aria-pressed={on} onClick={() => pickGroup(g.key)}
                      className={`h-9 px-4 flex-1 sm:flex-none rounded-md text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${on ? 'bg-brand text-white shadow-sm' : 'text-ink-muted hover:text-ink hover:bg-surface-3'}`}>
                      {g.label}
                      <span className={`text-[11px] font-medium rounded px-1.5 py-0.5 ${on ? 'bg-white/20 text-white' : 'bg-surface-3 text-ink-subtle'}`}>{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <label className="grid gap-1.5 flex-1 min-w-0 sm:max-w-[420px]">
              <span className={cls.label}>Nicho para analisar</span>
              <select value={inGroup.some(n => n.id === niche) ? niche : ''} onChange={e => setNiche(e.target.value)} disabled={!inGroup.length}
                className="h-11 px-3 rounded-lg bg-surface-1 border border-line-strong text-[15px] font-medium text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-60">
                {!inGroup.length && <option value="">Nenhum nicho neste grupo ainda</option>}
                {inGroup.map(n => (
                  <option key={n.id} value={n.id}>{n.name}{n.tags[0] ? ` · ${n.tags[0].replace(/[[\]]/g, '')}` : ''} · {n.campaigns.length} {n.campaigns.length === 1 ? 'campanha' : 'campanhas'}</option>
                ))}
              </select>
            </label>
            <button onClick={() => setView('ajustes')} className={`${cls.btn} ${cls.secondary} h-11 sm:ml-auto`}>+ Novo nicho</button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Seg label="Parte da aba" value={view} onChange={setView} options={[{ key: 'campanhas', label: 'Nas campanhas' }, { key: 'mercado', label: 'Mercado (fora do Google)' }, { key: 'plano', label: 'Planejar teste' }, { key: 'ajustes', label: 'Nichos e áreas' }]} />
            {meta?.period && view === 'campanhas' && <span className={cls.help}>{meta.period.from.split('-').reverse().join('/')} a {meta.period.to.split('-').reverse().join('/')} · comparado com os {meta.period.days} dias anteriores</span>}
          </div>

          {niche && view === 'campanhas' && <Overview key={`${niche}-${tick}`} niche={niche} days={days} onMeta={onMeta} openSettings={() => setView('ajustes')} />}
          {niche && view === 'mercado' && <Market niche={niche} days={days} />}
          {niche && view === 'plano' && <Plan niche={niche} nicheName={current?.name || ''} currency={meta?.currency} />}
          {view === 'ajustes' && <Settings niche={niche} group={group} onChanged={() => setTick(t => t + 1)} />}
        </div>
      </main>

      <nav className="fixed bottom-0 inset-x-0 md:hidden z-40 border-t border-line bg-canvas/95 backdrop-blur-md">
        <div className="flex justify-around items-center px-2 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {NAV.filter(n => n.href !== '/integration' && n.href !== '/paginas').map(({ href, Icon, short }) => (
            <Link key={href} href={href} aria-current={href === HERE ? 'page' : undefined}
              className={`flex flex-col items-center gap-1 flex-1 py-1 rounded-lg transition-colors ${href === HERE ? 'text-brand-text' : 'text-ink-subtle'}`}>
              <Icon size={22} aria-hidden="true" /><span className="text-[10px] font-medium">{short}</span>
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
