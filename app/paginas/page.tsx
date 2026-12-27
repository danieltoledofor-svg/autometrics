"use client";

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { FileCode2, LayoutGrid, LogOut, Moon, Package, Settings as SettingsIcon, Sparkles, Sun, Target, Route, TextSearch } from 'lucide-react';
import { Inter } from 'next/font/google';
import { supabase } from '@/lib/supabaseClient';
import { useAuthGuard } from '@/lib/useAuthGuard';
import { applyTheme } from '@/lib/theme';
import { Logo } from '@/app/components/Logo';
import { api, cls, ErrorBox, Seg } from './shared';
import { Criar } from './Criar';
import { Clonador } from './Clonador';
import { Lista } from './Lista';
import { Modelos } from './Modelos';
import { Ajustes } from './Ajustes';
import { Editor } from './Editor';

const inter = Inter({ subsets: ['latin'], display: 'swap' });

/**
 * Aba Páginas (só a conta principal): criar páginas de topo com IA (bridge,
 * VSL, advertorial), clonar páginas de topo e de e-com, guardar modelos e
 * publicar direto na Hostinger. Dados em /api/pages.
 */

const NAV = [
  { href: '/dashboard', Icon: LayoutGrid, label: 'Dashboard', short: 'Dashboard' },
  { href: '/planning', Icon: Target, label: 'Metas', short: 'Metas' },
  { href: '/products', Icon: Package, label: 'Campanhas', short: 'Campanhas' },
  { href: '/analise-ia', Icon: Sparkles, label: 'Análise de IA', short: 'Análise IA' },
  { href: '/termos-de-pesquisa', Icon: TextSearch, label: 'Termos', short: 'Termos' },
  { href: '/rastreamento', Icon: Route, label: 'Rastreamento', short: 'Rastreio' },
  { href: '/paginas', Icon: FileCode2, label: 'Páginas', short: 'Páginas' },
  { href: '/integration', Icon: SettingsIcon, label: 'Integração', short: 'Integração' },
];
const HERE = '/paginas';
const SAVED = 'autometrics_paginas';
type View = 'criar' | 'clonar' | 'lista' | 'modelos' | 'ajustes';

export default function PagesPage() {
  const { authChecked } = useAuthGuard();
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [email, setEmail] = useState('');
  const [view, setView] = useState<View>('criar');
  const [meta, setMeta] = useState<any>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<string>('');
  const [start, setStart] = useState<{ kind: 'bridge' | 'vsl'; from: string } | null>(null);

  useEffect(() => {
    const t = localStorage.getItem('autometrics_theme') as 'dark' | 'light' | null;
    if (t) setTheme(t);
    try { const s = localStorage.getItem(SAVED); if (s && ['criar', 'clonar', 'lista', 'modelos', 'ajustes'].includes(s)) setView(s as View); } catch { /* sem preferência */ }
    supabase.auth.getSession().then(({ data: { session } }) => setEmail(session?.user?.email || ''));
    const fromHash = () => setOpen(window.location.hash.replace('#', ''));
    fromHash();
    window.addEventListener('hashchange', fromHash);
    return () => window.removeEventListener('hashchange', fromHash);
  }, []);
  useEffect(() => { applyTheme(theme); }, [theme]);

  const load = useCallback(async () => {
    const { ok, body } = await api('/api/pages?view=list');
    if (!ok) { setError(body.error || 'Não foi possível carregar a aba Páginas.'); return; }
    setError(''); setMeta(body);
  }, []);
  useEffect(() => { if (authChecked) load(); }, [authChecked, load]);

  const pick = (v: View) => { setView(v); try { localStorage.setItem(SAVED, v); } catch { /* ok */ } };
  const openPage = (id: string) => { window.location.hash = id; };
  const closePage = () => { history.replaceState(null, '', window.location.pathname); setOpen(''); pick('lista'); };

  const createFrom = (s: { kind: 'bridge' | 'vsl'; from: string }) => { history.replaceState(null, '', window.location.pathname); setOpen(''); setStart(s); pick('criar'); };

  const isDark = theme === 'dark';
  const navItem = 'w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors';
  const working = (meta?.pages || []).filter((p: any) => p.status === 'gerando').length;

  if (!authChecked) return <div className="min-h-screen bg-canvas" />;
  return (
    <div className={`${inter.className} legivel min-h-screen font-sans flex bg-canvas text-ink-muted`}>
      <aside className="hidden md:flex md:w-60 shrink-0 border-r border-line bg-surface-1 flex-col sticky top-0 h-screen z-20">
        <div className="h-16 flex items-center justify-start px-5 border-b border-line overflow-hidden shrink-0"><Logo /></div>
        <nav className="flex-1 px-3 py-4 space-y-0.5">
          {NAV.map(({ href, Icon, label }) => (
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
        <div className="max-w-[1200px] mx-auto px-4 md:px-8 py-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-[22px] font-semibold tracking-[-0.4px] text-ink">Páginas</h1>
              <p className="text-[13px] text-ink-subtle mt-0.5">Crie e clone páginas de topo e de e-com, com o script do Autometrics já dentro, e publique na Hostinger.</p>
            </div>
            <button onClick={() => { const t = isDark ? 'light' : 'dark'; setTheme(t); localStorage.setItem('autometrics_theme', t); }} aria-label={isDark ? 'Mudar para o tema claro' : 'Mudar para o tema escuro'} className={`${cls.btn} ${cls.secondary} w-8 px-0 justify-center`}>
              {isDark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
            </button>
          </div>

          <ErrorBox text={error} />

          {meta && (open
            ? <Editor key={open} id={open} models={meta.models} imageModels={meta.imageModels || []} rules={meta.rules || []} templates={meta.templates} pages={meta.pages} hosting={!!meta.hosting?.connected} onBack={closePage} onChanged={load} onOpen={openPage} onCreate={createFrom} />
            : <>
              <Seg label="Parte da aba" value={view} onChange={v => { setStart(null); pick(v); }} options={[
                { key: 'criar', label: 'Criar página' },
                { key: 'clonar', label: 'Clonador' },
                { key: 'lista', label: `Minhas páginas${meta.pages.length ? ` (${meta.pages.length})` : ''}${working ? ' · IA escrevendo' : ''}` },
                { key: 'modelos', label: 'Modelos' },
                { key: 'ajustes', label: 'Hostinger e custo' },
              ]} />
              {view === 'criar' && <Criar meta={meta} onRules={load} start={start} onCreated={id => { setStart(null); load(); openPage(id); }} onSettings={() => pick('ajustes')} />}
              {view === 'clonar' && <Clonador onCreated={id => { load(); openPage(id); }} />}
              {view === 'lista' && <Lista pages={meta.pages} onOpen={openPage} />}
              {view === 'modelos' && <Modelos templates={meta.templates} onChanged={load} />}
              {view === 'ajustes' && <Ajustes hosting={meta.hosting} trackingTag={meta.trackingTag} onChanged={load} />}
            </>)}
        </div>
      </main>

      <nav className="fixed bottom-0 inset-x-0 md:hidden z-40 border-t border-line bg-canvas/95 backdrop-blur-md">
        <div className="flex justify-around items-center px-2 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {NAV.filter(n => n.href !== '/integration' && n.href !== '/termos-de-pesquisa').map(({ href, Icon, short }) => (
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
