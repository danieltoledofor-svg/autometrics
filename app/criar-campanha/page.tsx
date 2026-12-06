"use client";

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, Search } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { useAuthGuard } from '@/lib/useAuthGuard';
import { applyTheme } from '@/lib/theme';
import type { Template } from '@/lib/campaignBuilder/template';
import { draftFromTemplate, emptyDraft, type Draft } from '@/lib/campaignBuilder/draft';
import { StepCampaign } from './StepCampaign';
import { StepWhere } from './StepWhere';
import { StepAd } from './StepAd';
import { StepReview } from './StepReview';
import { Duplicate } from './Duplicate';
import { History } from './History';
import { Inter } from 'next/font/google';

// Fonte do guia visual (DESIGN.md), nas telas já migradas.
const inter = Inter({ subsets: ['latin'], display: 'swap' });

/**
 * Criador de campanhas de Pesquisa. Passo 1: escolher uma campanha que já
 * existe e ler tudo dela do Google, para servir de modelo (a leitura não altera
 * nada), ou começar do zero. Depois: a configuração da campanha, o anúncio,
 * onde subir e a conferência, que ensaia no Google e, com a confirmação do
 * usuário, cria as campanhas, que já nascem ativas.
 * Ao lado, separado do criador, o "Duplicar campanha" (./Duplicate): copia uma
 * campanha que já roda para outras contas, sem os ajustes de lance.
 * Na terceira aba, o "Histórico" (./History): as campanhas criadas e duplicadas
 * por aqui, com a situação de cada uma, só para consultar.
 * Só para os logins liberados.
 */

const STEPS = ['Modelo', 'Campanha', 'Anúncio', 'Onde subir', 'Conferir'];
const SAVED = 'autometrics_criador_rascunho';
const TERMS_HANDOFF = 'autometrics_criador_termos';
const MATCH: Record<string, string> = { EXACT: 'exata', PHRASE: 'frase', BROAD: 'ampla' };
const STRATEGY: Record<string, string> = {
  MAXIMIZE_CONVERSIONS: 'Maximizar conversões', TARGET_CPA: 'CPA desejado', MAXIMIZE_CONVERSION_VALUE: 'Maximizar valor das conversões',
  TARGET_ROAS: 'ROAS desejado', TARGET_SPEND: 'Maximizar cliques', MANUAL_CPC: 'CPC manual', TARGET_IMPRESSION_SHARE: 'Parcela de impressões',
};
const DEVICE: Record<string, string> = { MOBILE: 'Celular', DESKTOP: 'Computador', TABLET: 'Tablet', CONNECTED_TV: 'TV conectada' };
const AUDIENCE: Record<string, string> = { AGE_RANGE: 'Idade', GENDER: 'Gênero', INCOME_RANGE: 'Renda' };
const keyword = (k: { texto: string; tipo: string }) => (k.tipo === 'EXACT' ? `[${k.texto}]` : k.tipo === 'PHRASE' ? `"${k.texto}"` : k.texto);
const adjust = (v: number) => (!v ? 'sem ajuste' : `${v > 0 ? '+' : '−'}${Math.abs(v)}%`);
const yesNo = (v: boolean | null) => (v === null ? 'o Google não informou' : v ? 'ligada' : 'desligada');

async function api(path: string, body?: Record<string, any>) {
  const { data: { session } } = await supabase.auth.getSession();
  const res = await fetch(path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${session?.access_token || ''}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { ok: res.ok, body: await res.json().catch(() => ({})) };
}

export default function CampaignBuilderPage() {
  const { authChecked } = useAuthGuard();
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [list, setList] = useState<any>(null);
  const [filter, setFilter] = useState('');
  const [picked, setPicked] = useState('');
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ template: Template; currency?: string; migration?: boolean; fonte?: 'guardado' | 'banco' } | null>(null);
  const [step, setStep] = useState(0);
  const [draft, setDraftState] = useState<Draft | null>(null);
  const [currency, setCurrency] = useState('USD');
  // Criar, Duplicar e Histórico ficam na mesma tela, em abas separadas; ?modo=duplicar ou ?modo=historico abre direto na aba.
  const [mode, setModeState] = useState<'criar' | 'duplicar' | 'historico'>('criar');
  // ?campanha=<id> vem dos botões Copiar e Duplicar da página da campanha: já abre com ela escolhida e lida do Google.
  const [preset, setPreset] = useState('');
  useEffect(() => {
    const url = new URL(window.location.href);
    const m = url.searchParams.get('modo');
    if (m === 'duplicar' || m === 'historico') setModeState(m);
    const c = url.searchParams.get('campanha');
    if (c) { setPreset(c); url.searchParams.delete('campanha'); window.history.replaceState(null, '', url.toString()); }
  }, []);
  const setMode = (m: 'criar' | 'duplicar' | 'historico') => {
    setModeState(m);
    const url = new URL(window.location.href);
    if (m !== 'criar') url.searchParams.set('modo', m); else url.searchParams.delete('modo');
    window.history.replaceState(null, '', url.toString());
  };
  const creating = mode === 'criar';

  // O rascunho fica guardado neste navegador, para não se perder ao fechar a aba.
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(SAVED) || 'null');
      // Rascunho de uma versão anterior da tela: completa o que faltava e tira os ajustes de lance.
      if (s?.draft?.grupos) {
        const { aparelhos: _old, ...saved } = s.draft;
        void _old;
        setDraftState({ ...emptyDraft(), ...saved, ia: { ...emptyDraft().ia, ...(saved.ia || {}) }, paginas: (saved.paginas || []).map((p: any) => ({ url: p.url || '', nome: p.nome || '', contas: Array.isArray(p.contas) ? p.contas : [] })), locais: (saved.locais || []).map((l: any) => ({ id: l.id, nome: l.nome, excluido: !!l.excluido })) });
        setCurrency(s.currency || 'USD');
      }
    } catch { /* rascunho ilegível: começa sem */ }
  }, []);
  const keep = (d: Draft | null, cur = currency) => { try { if (d) localStorage.setItem(SAVED, JSON.stringify({ draft: d, currency: cur })); else localStorage.removeItem(SAVED); } catch { /* sem armazenamento */ } };
  const setDraft = (fn: (d: Draft) => Draft) => setDraftState(d => { const next = fn(d || emptyDraft()); keep(next); return next; });
  // Palavras vindas do plano de teste da aba Termos: entram no rascunho que começar (ou no que já existe).
  const [fromTerms, setFromTerms] = useState<{ palavras: { texto: string; tipo: string }[]; negativas: { texto: string; tipo: string }[]; origem: string } | null>(null);
  useEffect(() => { try { const t = JSON.parse(localStorage.getItem(TERMS_HANDOFF) || 'null'); if (t?.palavras) setFromTerms(t); } catch { /* ilegível */ } }, []);
  const withTerms = (d: Draft): Draft => {
    if (!fromTerms) return d;
    const add = (list: { texto: string; tipo: string }[], more: { texto: string; tipo: string }[]) => {
      const seen = new Set(list.map(k => `${k.texto.toLowerCase()}|${k.tipo}`));
      return [...list, ...more.filter(k => !seen.has(`${k.texto.toLowerCase()}|${k.tipo}`))];
    };
    try { localStorage.removeItem(TERMS_HANDOFF); } catch { /* sem armazenamento */ }
    setFromTerms(null);
    return { ...d, palavras: add(d.palavras, fromTerms.palavras), negativas: add(d.negativas, fromTerms.negativas) };
  };
  const start = (d0: Draft, cur: string) => { const d = withTerms(d0); setDraftState(d); setCurrency(cur); keep(d, cur); setStep(1); window.scrollTo({ top: 0 }); };

  useEffect(() => {
    const t = localStorage.getItem('autometrics_theme') as 'dark' | 'light' | null;
    if (t) setTheme(t);
  }, []);
  useEffect(() => { applyTheme(theme); }, [theme]);
  useEffect(() => { if (authChecked) api('/api/campaign-builder').then(({ body }) => setList(body)); }, [authChecked]);
  const [languages, setLanguages] = useState<{ id: string; nome: string }[] | null>(null);
  useEffect(() => { if (list?.allowed && !languages) api('/api/campaign-builder?idiomas=1').then(({ body }) => setLanguages(body.languages || [])); }, [list, languages]);

  const read = useCallback(async (path: string) => {
    setReading(true); setError(''); setResult(null);
    const { ok, body } = await api(path);
    if (!ok || !body.template) setError(body.error || 'Não foi possível ler a campanha.');
    else setResult(body);
    setReading(false);
  }, []);

  // Copiar a partir da página da campanha: escolhe e lê a campanha uma vez, assim que a lista chega.
  const usedPreset = React.useRef(false);
  useEffect(() => {
    if (!preset || usedPreset.current || !list?.allowed || mode !== 'criar') return;
    usedPreset.current = true;
    const found = (list.campaigns || []).find((c: any) => c.id === preset);
    if (found) setFilter(found.name);
    setPicked(preset); setStep(0);
    read(`/api/campaign-builder?product_id=${preset}`);
  }, [preset, list, mode, read]);

  const shown = useMemo(() => {
    const f = filter.trim().toLowerCase();
    const all: any[] = list?.campaigns || [];
    return (f ? all.filter(c => `${c.name} ${c.account} ${c.mcc}`.toLowerCase().includes(f)) : all).slice(0, 40);
  }, [list, filter]);

  const isDark = theme === 'dark';
  const page = 'bg-canvas text-ink-muted';
  const card = 'bg-surface-1 border-line';
  const head = 'text-ink';
  const muted = 'text-ink-subtle';
  const line = 'border-line';
  const soft = 'bg-surface-2';
  const label = `text-xs font-medium ${muted}`;

  if (!authChecked) return null;
  const t = result?.template;
  const symbolOf = (c?: string) => (c === 'BRL' ? 'R$' : c === 'EUR' ? '€' : 'US$');
  const symbol = symbolOf(result?.currency);
  const css = { isDark, card, head, muted, line, soft, label };
  const money = (v: number | null) => (v === null ? 'sem valor' : `${symbol} ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  const Field = ({ name, children }: { name: string; children: React.ReactNode }) => (
    <div className={`${soft} rounded-lg px-3 py-2`}><div className={`text-xs ${muted}`}>{name}</div><div className={`text-[13px] ${head}`}>{children}</div></div>
  );
  const Block = ({ title, count, children }: { title: string; count?: number; children: React.ReactNode }) => (
    <div className={`${card} border rounded-xl p-4 space-y-3`}>
      <div className={`text-sm font-semibold ${head}`}>{title}{count !== undefined && <span className={`ml-2 text-xs font-normal ${muted}`}>{count}</span>}</div>
      {children}
    </div>
  );
  const chips = (items: string[], max = 60) => (
    <div className="flex flex-wrap gap-1.5">
      {items.slice(0, max).map((x, i) => <span key={i} className={`text-xs px-2 py-1 rounded border ${line} ${head}`}>{x}</span>)}
      {items.length > max && <span className={`text-xs px-2 py-1 ${muted}`}>e mais {items.length - max}</span>}
      {!items.length && <span className={`text-xs ${muted}`}>nenhum</span>}
    </div>
  );

  return (
    <div className={`${inter.className} min-h-screen ${page}`}>
      <div className="max-w-5xl mx-auto px-4 py-6 space-y-5">
        <div className="flex items-center gap-3">
          <Link href="/products" aria-label="Voltar para Campanhas" className="shrink-0 w-8 h-8 flex items-center justify-center rounded-lg border border-line bg-surface-1 text-ink-subtle hover:text-ink hover:bg-surface-2 transition-colors"><ArrowLeft size={16} aria-hidden="true" /></Link>
          <div>
            <h1 className="text-[22px] font-semibold tracking-[-0.4px] text-ink">{creating ? 'Criar campanha' : mode === 'duplicar' ? 'Duplicar campanha' : 'Histórico'}</h1>
            <div className={`text-xs ${muted}`}>{creating
              ? 'Rede de Pesquisa · o ensaio não cria nada; a criação só acontece no passo 5, com a sua confirmação, e a campanha já nasce ativa'
              : mode === 'historico' ? 'Campanhas criadas e duplicadas por aqui, com a situação de cada uma · só para consultar'
              : 'Rede de Pesquisa · copia uma campanha que já roda para a mesma conta, outras contas ou outras MCCs, sem os ajustes de lance; a cópia já nasce ativa'}</div>
          </div>
        </div>

        {list?.allowed && (
          <div role="tablist" aria-label="O que fazer" className="inline-flex rounded-lg border border-line bg-surface-1 p-0.5">
            {([['criar', 'Criar campanha', 'do zero ou a partir de um modelo'], ['duplicar', 'Duplicar campanha', 'copiar uma que já roda para outras contas'], ['historico', 'Histórico', 'o que já foi criado e duplicado, e a situação de cada campanha']] as const).map(([id, name, hint]) => (
              <button key={id} role="tab" aria-selected={mode === id} onClick={() => setMode(id)} title={hint}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${mode === id ? 'bg-surface-3 text-ink' : 'text-ink-subtle hover:text-ink'}`}>{name}</button>
            ))}
          </div>
        )}

        {list?.allowed && mode === 'historico' && <History css={css} api={api} />}
        {list?.allowed && mode === 'duplicar' && <Duplicate campaigns={list.campaigns || []} css={css} api={api} preset={preset} />}

        {/* No celular, só número e nome numa linha que rola para o lado; a descrição de cada passo aparece a partir do tablet. */}
        {creating && <div className="flex gap-1.5 overflow-x-auto sm:grid sm:grid-cols-5 sm:overflow-visible">
          {STEPS.map((s, i) => {
            const open = i === 0 || !!draft;
            return (
              <button key={s} disabled={!open} onClick={() => setStep(i)} aria-current={step === i ? 'step' : undefined}
                className={`shrink-0 sm:shrink text-left rounded-lg border px-3 py-2 text-xs ${step === i ? 'border-line-strong bg-surface-2 text-ink' : `${line} ${muted} ${open ? 'hover:text-ink hover:bg-surface-1' : 'opacity-60'}`}`}>
                <span className="block text-[13px] font-medium whitespace-nowrap sm:whitespace-normal">{i + 1}. {s}</span><span className="hidden sm:inline">{i === 0 ? 'copiar ou do zero' : i === 1 ? (draft ? 'lance, locais, grupos' : 'escolha um modelo') : i === 2 ? (draft ? 'palavras, textos e IA' : 'escolha um modelo') : i === 3 ? (draft ? 'páginas, MCCs e contas' : 'escolha um modelo') : (draft ? 'ensaio e criação' : 'escolha um modelo')}</span>
              </button>
            );
          })}
        </div>}

        {list && list.allowed === false && <div className={`${card} border rounded-xl p-5 text-sm ${muted}`}>O criador de campanhas ainda não está liberado para este login.</div>}

        {creating && list?.allowed && step === 1 && draft && (
          <StepCampaign draft={draft} setDraft={setDraft} symbol={symbolOf(currency)} css={css} languages={languages} reloadLanguages={() => setLanguages(null)} onNext={() => setStep(2)}
            findPlaces={async text => (await api(`/api/campaign-builder?local=${encodeURIComponent(text)}`)).body}
            findManyPlaces={async names => (await api('/api/campaign-builder', { action: 'locais', nomes: names })).body} />
        )}
        {creating && list?.allowed && step === 2 && draft && <StepAd draft={draft} setDraft={setDraft} symbol={symbolOf(currency)} css={css} api={api} onNext={() => setStep(3)} />}
        {creating && list?.allowed && step === 3 && draft && <StepWhere draft={draft} setDraft={setDraft} css={css} api={api} onNext={() => setStep(4)} />}
        {creating && list?.allowed && step === 4 && draft && <StepReview draft={draft} setDraft={setDraft} css={css} api={api} goTo={setStep} />}

        {creating && list?.allowed && step === 0 && (
          <div className={`${card} border rounded-xl p-4 space-y-3`}>
            {fromTerms && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand/30 bg-brand/5 px-3 py-2 text-xs">
                <span className={head}>Do plano de termos ({fromTerms.origem}): <b>{fromTerms.palavras.length} palavras-chave</b> e <b>{fromTerms.negativas.length} negativas</b> entram no rascunho quando você escolher o modelo ou começar do zero.</span>
                <span className="flex gap-2">
                  {draft && <button onClick={() => { const d = withTerms(draft); setDraftState(d); keep(d); setStep(1); }} className="font-medium text-brand-text hover:underline">Pôr no rascunho atual</button>}
                  <button onClick={() => { try { localStorage.removeItem(TERMS_HANDOFF); } catch { /* sem armazenamento */ } setFromTerms(null); }} className={`${muted} hover:text-neg`}>Descartar</button>
                </span>
              </div>
            )}
            {draft && (
              <div className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border ${line} ${soft} px-3 py-2 text-xs`}>
                <span className={head}>Há um rascunho em andamento: <b>{draft.nome || 'sem nome'}</b></span>
                <span className="flex gap-2">
                  <button onClick={() => setStep(1)} className="font-medium text-brand-text hover:underline">Continuar</button>
                  <button onClick={() => { setDraftState(null); keep(null); }} className={`${muted} hover:text-neg`}>Descartar</button>
                </span>
              </div>
            )}
            <div className={`text-sm font-semibold ${head}`}>Escolha a campanha que serve de modelo</div>
            <div className={`text-xs ${muted}`}>O Autometrics lê do Google a configuração, a meta de conversão, os locais, as negativas, os grupos, as palavras-chave, os anúncios, os sitelinks e as frases de destaque. Ler não altera nada na campanha.</div>
            {list.migration && <div className="text-xs text-warn">Para guardar os modelos, rode migration_criador.sql no Supabase. Sem ela a leitura funciona, mas o modelo não fica salvo.</div>}
            {list.templates?.length > 0 && (
              <div>
                <div className={`${label} mb-1.5`}>Modelos já lidos</div>
                <div className="flex flex-wrap gap-1.5">
                  {list.templates.map((m: any) => (
                    <button key={m.id} onClick={() => read(`/api/campaign-builder?template=${m.id}`)} className={`text-xs px-2.5 py-1.5 rounded-lg border ${line} ${head} hover:border-brand`}>{m.name}</button>
                  ))}
                </div>
              </div>
            )}
            <div className="relative">
              <Search size={14} aria-hidden="true" className={`absolute left-3 top-1/2 -translate-y-1/2 ${muted}`} />
              <input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Nome da campanha, da conta ou da MCC" aria-label="Procurar campanha"
                className={`w-full rounded-lg border ${line} ${soft} ${head} pl-9 pr-3 py-2 text-[13px] outline-none focus:border-brand`} />
            </div>
            <div className={`max-h-64 overflow-y-auto rounded-lg border ${line} divide-y divide-line`}>
              {shown.map((c: any) => (
                <button key={c.id} onClick={() => setPicked(c.id)} aria-pressed={picked === c.id} className={`w-full text-left px-3 py-2 text-[13px] ${picked === c.id ? 'bg-surface-3' : 'hover:bg-surface-2'}`}>
                  <span className={head}>{c.name}</span>
                  <span className={`block text-xs ${muted}`}>{[c.account, c.mcc].filter(Boolean).join(' · ') || 'conta sem nome'}</span>
                </button>
              ))}
              {!shown.length && <div className={`px-3 py-3 text-xs ${muted}`}>Nenhuma campanha ligada ao Google com esse nome.</div>}
            </div>
            <div className="flex items-center gap-3">
              <button disabled={!picked || reading} onClick={() => read(`/api/campaign-builder?product_id=${picked}`)}
                className="bg-brand hover:bg-brand-hover text-white px-4 py-2 rounded-lg text-xs font-medium disabled:opacity-40 inline-flex items-center gap-2">
                {reading && <Loader2 size={13} aria-hidden="true" className="animate-spin" />} Ler do Google
              </button>
              <button onClick={() => start(emptyDraft(), 'USD')} className={`px-4 py-2 rounded-lg border ${line} text-xs font-medium ${muted} hover:text-ink hover:bg-surface-2`}>Começar do zero</button>
              {(list.campaigns || []).length > 40 && !filter && <span className={`text-xs ${muted}`}>Mostrando 40 de {list.campaigns.length}; use a busca.</span>}
            </div>
            <div aria-live="polite">{error && <div className="text-xs text-neg">{error}</div>}</div>
          </div>
        )}

        {creating && t && step === 0 && (
          <>
            <div className={`${card} border !border-brand/50 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3`}>
              <div className={`text-xs ${muted}`}>Confira abaixo o que foi lido. Usar como modelo copia tudo para um rascunho que você edita; a campanha original não muda. A IA Max entra desligada no rascunho.</div>
              <button onClick={() => start(draftFromTemplate(t), result?.currency || 'USD')} className="bg-brand hover:bg-brand-hover text-white px-4 py-2 rounded-lg text-xs font-medium">Usar como modelo</button>
            </div>
            <div className={`flex items-baseline justify-between gap-3 flex-wrap`}>
              <div className={`text-base font-semibold ${head}`}>{t.origem.nome}</div>
              <div className={`text-xs ${muted}`}>conta {t.origem.conta_id} · lido em {new Date(t.origem.lido_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</div>
            </div>
            {result?.migration && <div className="text-xs text-warn">Este modelo não ficou salvo: rode migration_criador.sql no Supabase.</div>}
            {t.avisos.length > 0 && (
              <div className={`${card} border !border-warn/40 rounded-xl p-4 text-xs text-warn space-y-1`}>
                <div className="font-medium">{result?.fonte ? 'Modelo sem leitura do Google (conta suspensa)' : 'O Google não devolveu tudo'}</div>
                {t.avisos.map((a, i) => <div key={i}>{a}</div>)}
              </div>
            )}

            <Block title="Campanha">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                <Field name="Lance">{STRATEGY[t.campanha.lance.estrategia] || t.campanha.lance.estrategia}{t.campanha.lance.meta_cpa ? ` · meta de CPA ${money(t.campanha.lance.meta_cpa)}` : ''}{t.campanha.lance.limite_cpc ? ` · limite de CPC ${money(t.campanha.lance.limite_cpc)}` : ''}{t.campanha.lance.compartilhada ? ' · estratégia compartilhada' : ''}</Field>
                <Field name="Orçamento diário">{money(t.campanha.orcamento_diario)}</Field>
                <Field name="Meta de conversão">{t.campanha.meta_conversao?.nome || (t.campanha.meta_conversao?.nivel === 'CUSTOMER' ? 'padrão da conta' : 'não identificada')}</Field>
                <Field name="Redes">{['Pesquisa do Google', t.campanha.redes.parceiros && 'parceiros de pesquisa', t.campanha.redes.display && 'Display'].filter(Boolean).join(' · ')}</Field>
                <Field name="Quem conta como no local">{t.campanha.local_incluir === 'PRESENCE' ? 'Só quem está no local' : 'Quem está ou tem interesse no local'}</Field>
                <Field name="IA Max">{yesNo(t.campanha.ia_max.ligada)}{t.campanha.ia_max.ligada ? ` · texto ${yesNo(t.campanha.ia_max.personalizar_texto)} · URL ${yesNo(t.campanha.ia_max.expandir_url)}` : ''}</Field>
                <Field name="Idiomas">{t.idiomas.map(i => i.nome).join(', ') || 'todos'}</Field>
                <Field name="Aparelhos">{t.aparelhos.filter(a => a.ajuste).map(a => `${DEVICE[a.tipo] || a.tipo} ${adjust(a.ajuste)}`).join(' · ') || 'sem ajuste'}</Field>
                <Field name="Nome da empresa">{t.recursos.nome_empresa || 'não informado'}</Field>
              </div>
              {(t.campanha.modelo_rastreamento || t.campanha.sufixo_url) && <div className={`text-xs ${muted} break-all`}>{t.campanha.modelo_rastreamento && <>Modelo de rastreamento: {t.campanha.modelo_rastreamento}<br /></>}{t.campanha.sufixo_url && <>Sufixo da URL: {t.campanha.sufixo_url}</>}</div>}
              <div className={`text-xs ${muted}`}>Metas personalizadas desta conta: {t.metas_da_conta.map(g => g.nome).join(', ') || 'nenhuma'}</div>
            </Block>

            <Block title="Locais" count={t.locais.length}>
              {chips(t.locais.map(l => `${l.excluido ? 'excluído: ' : ''}${l.nome}${l.ajuste ? ` (${adjust(l.ajuste)})` : ''}`))}
              {!t.locais.length && <div className={`text-xs ${muted}`}>Sem local definido: a campanha roda em todos os países.</div>}
            </Block>

            <Block title="Negativas da campanha" count={t.negativas.length}>{chips(t.negativas.map(keyword))}</Block>

            {t.grupos.map(g => (
              <Block key={g.id} title={`Grupo: ${g.nome}`}>
                <div className={`text-xs ${muted}`}>{g.status === 'ENABLED' ? 'ativo' : g.status === 'PAUSED' ? 'pausado' : g.status}{g.meta_cpa ? ` · meta de CPA do grupo ${money(g.meta_cpa)}` : ''}</div>
                <div><div className={`${label} mb-1.5`}>Palavras-chave ({g.palavras.length})</div>{chips(g.palavras.map(k => `${keyword(k)} · ${MATCH[k.tipo] || k.tipo}${k.status === 'PAUSED' ? ' · pausada' : ''}`))}</div>
                {g.negativas.length > 0 && <div><div className={`${label} mb-1.5`}>Negativas do grupo ({g.negativas.length})</div>{chips(g.negativas.map(keyword))}</div>}
                {g.publicos.some(p => p.ajuste || p.excluido) && (
                  <div><div className={`${label} mb-1.5`}>Ajustes de público</div>{chips(g.publicos.filter(p => p.ajuste || p.excluido).map(p => `${AUDIENCE[p.tipo] || p.tipo} ${p.faixa.replace(/^(AGE_RANGE_|INCOME_RANGE_)/, '').replace(/_/g, ' ').toLowerCase()}: ${p.excluido ? 'excluído' : adjust(p.ajuste)}`))}</div>
                )}
                {g.anuncios.map(a => (
                  <div key={a.id} className={`rounded-lg border ${line} p-3 space-y-2`}>
                    <div className={`text-xs ${muted} break-all`}>Anúncio {a.status === 'ENABLED' ? 'ativo' : a.status === 'PAUSED' ? 'pausado' : a.status} · {a.urls[0] || 'sem URL'}{a.caminho1 ? ` · caminho /${a.caminho1}${a.caminho2 ? `/${a.caminho2}` : ''}` : ''}</div>
                    <div><div className={`${label} mb-1.5`}>Títulos ({a.titulos.length})</div>{chips(a.titulos.map(x => `${x.texto}${x.fixo ? ` · fixo na posição ${String(x.fixo).replace(/\D/g, '')}` : ''}`))}</div>
                    <div><div className={`${label} mb-1.5`}>Descrições ({a.descricoes.length})</div><div className="space-y-1">{a.descricoes.map((x, i) => <div key={i} className={`text-[13px] ${head}`}>{x.texto}</div>)}</div></div>
                  </div>
                ))}
                {!g.anuncios.length && <div className={`text-xs ${muted}`}>Nenhum anúncio de pesquisa responsivo neste grupo.</div>}
              </Block>
            ))}

            <Block title="Sitelinks" count={t.recursos.sitelinks.length}>
              <div className="grid md:grid-cols-2 gap-2">
                {t.recursos.sitelinks.map((s, i) => (
                  <div key={i} className={`${soft} rounded-lg px-3 py-2 text-[13px]`}>
                    <div className={head}>{s.texto} <span className={`text-xs ${muted}`}>· {s.nivel}</span></div>
                    <div className={`text-xs ${muted}`}>{[s.desc1, s.desc2].filter(Boolean).join(' · ') || 'sem descrição'}</div>
                    {s.urls[0] && <div className={`text-xs ${muted} break-all`}>{s.urls[0]}</div>}
                  </div>
                ))}
              </div>
              {!t.recursos.sitelinks.length && <div className={`text-xs ${muted}`}>nenhum</div>}
            </Block>

            <Block title="Frases de destaque" count={t.recursos.destaques.length}>{chips(t.recursos.destaques.map(d => d.texto))}</Block>
          </>
        )}
      </div>
    </div>
  );
}
