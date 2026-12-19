"use client";

import React, { useMemo, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUp, CheckSquare, EyeOff, Square } from 'lucide-react';
import { resolveProductStatus } from '@/lib/campaignStatus';

/**
 * Tabela do Gerenciador de Campanhas, no jeito do Google Ads: uma linha por
 * campanha, todas as contas na mesma lista, a conta e a MCC em coluna. Os
 * números (impressões, cliques, CPC médio, custo, receita e lucro) são do
 * período escolhido na tela; orçamento e CPA alvo são a última leitura do
 * Google. Não há coluna de status: a bolinha antes do nome
 * diz a situação, com o motivo ao passar o mouse.
 *
 * A mesma tabela serve para ver por conta ou por MCC: cada linha passa a ser
 * a soma das campanhas daquela conta (ou MCC).
 *
 * Por tamanho de tela: celular e tablet (até 1023px) mostram cartões, com todos
 * os números; daí para cima é a tabela, com o nome preso à esquerda quando ela
 * precisa rolar para o lado. A conta só tem coluna própria em tela larga
 * (1640px); antes disso aparece embaixo do nome, para o nome ter espaço.
 */

const CARDS_QUERY = '(max-width: 1023px)';
const watchCards = (onChange: () => void) => {
  const mq = window.matchMedia(CARDS_QUERY);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
};
/** Cartões no lugar da tabela. Só um dos dois vai para a página: são centenas de campanhas. */
const useCards = () => useSyncExternalStore(watchCards, () => window.matchMedia(CARDS_QUERY).matches, () => false);

export type Level = 'campaigns' | 'accounts' | 'mccs';
export type SortKey = 'name' | 'budget' | 'target' | 'impressions' | 'clicks' | 'cpc' | 'cost' | 'tax' | 'revenue' | 'profit';
export interface Sort { key: SortKey; desc: boolean }
export const LEVELS: { key: Level; label: string }[] = [{ key: 'campaigns', label: 'Campanhas' }, { key: 'accounts', label: 'Contas' }, { key: 'mccs', label: 'MCCs' }];

const SORT_KEY = 'autometrics_products_sort', LEVEL_KEY = 'autometrics_products_level';
const SORTS: SortKey[] = ['name', 'budget', 'target', 'impressions', 'clicks', 'cpc', 'cost', 'tax', 'revenue', 'profit'];
export function loadSort(): Sort {
  try { const s = JSON.parse(localStorage.getItem(SORT_KEY) || 'null'); if (s && SORTS.includes(s.key)) return { key: s.key, desc: s.desc !== false }; } catch { /* sem lembrança */ }
  return { key: 'cost', desc: true };
}
export function saveSort(s: Sort) { try { localStorage.setItem(SORT_KEY, JSON.stringify(s)); } catch { /* sem armazenamento */ } }
export function loadLevel(): Level {
  try { const l = localStorage.getItem(LEVEL_KEY); if (l === 'campaigns' || l === 'accounts' || l === 'mccs') return l; } catch { /* sem lembrança */ }
  return 'campaigns';
}
export function saveLevel(l: Level) { try { localStorage.setItem(LEVEL_KEY, l); } catch { /* sem armazenamento */ } }

export type Tone = 'ativo' | 'pausado' | 'suspenso' | 'sem_veicular';
export const DOT: Record<Tone, string> = { ativo: 'bg-pos', pausado: 'bg-ink-faint', suspenso: 'bg-neg', sem_veicular: 'bg-warn' };
const TONE_LABEL: Record<Tone, [string, string]> = { ativo: ['ativa', 'ativas'], pausado: ['pausada', 'pausadas'], suspenso: ['suspensa', 'suspensas'], sem_veicular: ['sem veicular', 'sem veicular'] };
/** Ativas primeiro, depois o que pede atenção, pausadas por último: é o desempate da ordenação. */
const TONE_ORDER: Record<Tone, number> = { ativo: 0, sem_veicular: 1, suspenso: 2, pausado: 3 };

export function toneOf(product: any): { tone: Tone; title: string } {
  const st = resolveProductStatus(product);
  const tone: Tone = st.key === 'suspenso' ? (st.label === 'Sem veicular' ? 'sem_veicular' : 'suspenso') : st.key;
  return { tone, title: `${st.label}: ${st.hint}` };
}

interface Nums { impressions: number; clicks: number; cost: number; tax: number; revenue: number; profit: number; budget: number; target: number }
const numsOf = (p: any): Nums => {
  const m = p.metrics7d || {};
  const cost = Number(m.cost) || 0, revenue = Number(m.revenue) || 0, tax = Number(m.tax) || 0;
  return { impressions: Number(m.impressions) || 0, clicks: Number(m.clicks) || 0, cost, tax, revenue, profit: revenue - cost - tax, budget: Number(m.budget) || 0, target: Number(m.targetCpa) || 0 };
};
const MONEY: (keyof Nums)[] = ['cost', 'tax', 'revenue', 'profit', 'budget', 'target'];

export function CampaignTable({ products, level, sort, onSort, rates, isDark, selected, onToggleSelect, onSelectAll, onOpen, hrefOf, onPickAccount, onPickMcc, actions }: {
  /** Campanhas já filtradas pela busca, pela conta escolhida e por ocultas. */
  products: any[]; level: Level; sort: Sort; onSort: (s: Sort) => void; rates: { USD: number; EUR: number }; isDark: boolean;
  selected: string[]; onToggleSelect: (id: string, e: React.MouseEvent) => void; onSelectAll: (ids: string[]) => void;
  /** onOpen é o clique na linha; hrefOf é o endereço do link no nome da campanha. */
  onOpen: (product: any) => void; hrefOf: (product: any) => string; onPickAccount: (mcc: string, account: string) => void; onPickMcc: (mcc: string) => void;
  actions: (product: any) => React.ReactNode;
}) {
  // Guia visual (DESIGN.md): tokens do tema; números neutros, cor só no lucro.
  void isDark;
  const cards = useCards();
  const head = 'text-ink';
  const text = 'text-ink-muted';
  const muted = 'text-ink-subtle';
  const zero = 'text-ink-faint';
  const line = 'border-line';
  const link = 'text-ink';
  const hover = 'hover:bg-surface-2';

  const toBRL = (value: number, currency?: string) => (currency === 'USD' ? value * rates.USD : currency === 'EUR' ? value * rates.EUR : value);
  const money = (v: number, currency = 'BRL') => new Intl.NumberFormat('pt-BR', { style: 'currency', currency }).format(v);
  const int = (v: number) => Math.round(v).toLocaleString('pt-BR');

  /** Soma de várias campanhas. Moedas diferentes na mesma soma: tudo vira real, pela cotação do painel. */
  const sum = (list: any[]): Nums & { currency: string } => {
    const currencies = new Set(list.map(p => p.currency || 'BRL'));
    const currency = currencies.size === 1 ? [...currencies][0] : 'BRL';
    const out = { impressions: 0, clicks: 0, cost: 0, tax: 0, revenue: 0, profit: 0, budget: 0, target: 0, currency };
    for (const p of list) {
      const n = numsOf(p), active = toneOf(p).tone === 'ativo';
      for (const k of Object.keys(n) as (keyof Nums)[]) {
        if (k === 'target') continue;                               // meta de CPA não se soma
        if (k === 'budget' && !active) continue;                    // orçamento somado: só o das campanhas que estão rodando
        out[k] += MONEY.includes(k) && currencies.size > 1 ? toBRL(n[k], p.currency) : n[k];
      }
    }
    return out;
  };
  const cpc = (n: Nums) => (n.clicks > 0 ? n.cost / n.clicks : 0);
  /** Valor de ordenação, em real quando é dinheiro, para comparar contas de moedas diferentes. */
  const sortValue = (n: Nums, currency: string) => (sort.key === 'cpc' ? toBRL(cpc(n), currency) : sort.key === 'name' ? 0 : MONEY.includes(sort.key as keyof Nums) ? toBRL(n[sort.key as keyof Nums], currency) : n[sort.key as keyof Nums]);

  const rows = useMemo(() => {
    const list = products.map(p => ({ p, n: numsOf(p), ...toneOf(p) }));
    return list.sort((a, b) => {
      const d = sort.key === 'name' ? a.p.name.localeCompare(b.p.name, 'pt-BR') : sortValue(a.n, a.p.currency) - sortValue(b.n, b.p.currency);
      return (sort.desc ? -d : d) || TONE_ORDER[a.tone] - TONE_ORDER[b.tone] || a.p.name.localeCompare(b.p.name, 'pt-BR');
    });
    // sortValue e toBRL dependem só de sort e rates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, sort, rates]);

  const groups = useMemo(() => {
    if (level === 'campaigns') return [];
    const map = new Map<string, { name: string; mcc: string; id: string; list: any[] }>();
    for (const p of products) {
      const mcc = p.mcc_name || 'Outras', account = p.account_name || 'Sem Conta';
      const key = level === 'mccs' ? mcc : `${mcc}|${account}`;
      if (!map.has(key)) map.set(key, { name: level === 'mccs' ? mcc : account, mcc, id: String(p.google_ads_customer_id || ''), list: [] });
      map.get(key)!.list.push(p);
    }
    return [...map.values()].map(g => {
      const tones = g.list.map(p => toneOf(p).tone);
      const count = (t: Tone) => tones.filter(x => x === t).length;
      const tone: Tone = count('suspenso') ? 'suspenso' : count('ativo') ? 'ativo' : count('sem_veicular') ? 'sem_veicular' : 'pausado';
      return { ...g, n: sum(g.list), tone, active: count('ativo'), accounts: new Set(g.list.map(p => p.account_name || 'Sem Conta')).size };
    }).sort((a, b) => {
      const d = sort.key === 'name' ? a.name.localeCompare(b.name, 'pt-BR') : sortValue(a.n, a.n.currency) - sortValue(b.n, b.n.currency);
      return (sort.desc ? -d : d) || a.name.localeCompare(b.name, 'pt-BR');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, level, sort, rates]);

  const total = useMemo(() => sum(products), [products, rates]); // eslint-disable-line react-hooks/exhaustive-deps
  const tally = useMemo(() => {
    const c: Record<Tone, number> = { ativo: 0, sem_veicular: 0, suspenso: 0, pausado: 0 };
    for (const p of products) c[toneOf(p).tone]++;
    return c;
  }, [products]);
  const mixed = new Set(products.map(p => p.currency || 'BRL')).size > 1;

  const th = (key: SortKey, label: string, align: 'left' | 'right' = 'right', sep = false, extra = '') => (
    <th className={`${extra} px-2 py-2.5 font-medium whitespace-nowrap ${align === 'right' ? 'text-right' : 'text-left'} ${sep ? `border-l ${line}` : ''}`} aria-sort={sort.key === key ? (sort.desc ? 'descending' : 'ascending') : undefined}>
      <button onClick={() => onSort({ key, desc: sort.key === key ? !sort.desc : key !== 'name' })} title={`Ordenar por ${label.toLowerCase()}`}
        className={`inline-flex items-center gap-1 ${sort.key === key ? head : `${muted} hover:text-ink`}`}>
        {align === 'right' && sort.key === key && (sort.desc ? <ArrowDown size={11} aria-hidden="true" /> : <ArrowUp size={11} aria-hidden="true" />)}{label}{align === 'left' && sort.key === key && (sort.desc ? <ArrowDown size={11} aria-hidden="true" /> : <ArrowUp size={11} aria-hidden="true" />)}
      </button>
    </th>
  );
  const num = (value: number, shown: string, sep = false, extra = '') => <td className={`px-2 text-right whitespace-nowrap tabular-nums ${sep ? `border-l ${line}` : ''} ${value ? text : zero} ${extra}`}>{shown}</td>;
  const profit = (n: Nums, currency: string) => <td className={`px-2 text-right whitespace-nowrap tabular-nums font-medium ${n.profit > 0 ? 'text-pos' : n.profit < 0 ? 'text-neg' : zero}`}>{money(n.profit, currency)}</td>;
  /** As sete colunas de número, iguais nas três visões: tráfego e, depois da divisória, dinheiro. */
  const numbers = (n: Nums, currency: string) => (
    <>
      {num(n.impressions, int(n.impressions), true)}
      {num(n.clicks, int(n.clicks))}
      {num(n.clicks, n.clicks ? money(cpc(n), currency) : '—')}
      {num(n.cost, money(n.cost, currency), true)}
      {num(n.tax, n.tax ? money(n.tax, currency) : '—', false, n.tax ? 'text-warn' : '')}
      {num(n.revenue, money(n.revenue, currency))}
      {profit(n, currency)}
    </>
  );
  const numberHeads = <>{th('impressions', 'Impr.', 'right', true)}{th('clicks', 'Cliques')}{th('cpc', 'CPC méd.')}{th('cost', 'Custo', 'right', true)}{th('tax', 'Imposto')}{th('revenue', 'Receita')}{th('profit', 'Lucro')}</>;
  const numberCols = <><col className="w-[76px]" /><col className="w-[60px]" /><col className="w-[80px]" /><col className="w-[96px]" /><col className="w-[84px]" /><col className="w-[112px]" /><col className="w-[112px]" /></>;
  const dot = (tone: Tone, title: string) => <span className={`inline-block w-2 h-2 rounded-full ${DOT[tone]}`} title={title} role="img" aria-label={title} />;
  const ids = rows.map(r => r.p.id), allSelected = ids.length > 0 && ids.every(id => selected.includes(id));
  /** Coluna presa à esquerda: fundo opaco, para os números passarem por baixo ao rolar. */
  const pin = (left: string, bg: string) => `sticky z-10 ${left} ${bg}`;
  const pinRow = (isSelected = false) => (isSelected ? 'bg-surface-1 bg-[linear-gradient(rgb(var(--am-brand)/0.1),rgb(var(--am-brand)/0.1))]' : 'bg-surface-1 group-hover/row:bg-surface-2 transition-colors');
  const edge = 'shadow-[inset_-1px_0_0_rgb(var(--am-line))] min-[1640px]:shadow-none';
  const wideCol = 'hidden min-[1640px]:table-cell';
  const totalLabel = `Total${mixed ? ' em R$' : ''}`;

  const accountLink = (p: any, className: string) => (
    <button type="button" onClick={e => { e.stopPropagation(); onPickAccount(p.mcc_name || 'Outras', p.account_name || 'Sem Conta'); }} title="Ver só esta conta" className={className}>{p.account_name || 'Sem Conta'}</button>
  );

  /** Os mesmos números da linha da tabela, com o nome de cada um, para o cartão. */
  const cardNumbers = (n: Nums, currency: string, withTarget: boolean) => {
    const item = (label: string, shown: string, color: string) => (
      <div className="min-w-0"><dt className={`text-[11px] ${muted}`}>{label}</dt><dd className={`text-xs sm:text-[13px] tabular-nums break-words ${color}`}>{shown}</dd></div>
    );
    const tint = (v: number) => (v ? 'text-ink' : zero);
    return (
      <dl className="grid grid-cols-2 min-[360px]:grid-cols-3 gap-x-2 sm:gap-x-3 gap-y-2">
        {item('Custo', money(n.cost, currency), tint(n.cost))}
        {item('Receita', money(n.revenue, currency), tint(n.revenue))}
        {item('Lucro', money(n.profit, currency), `font-medium ${n.profit > 0 ? 'text-pos' : n.profit < 0 ? 'text-neg' : zero}`)}
        {item('Impressões', int(n.impressions), tint(n.impressions))}
        {item('Cliques', int(n.clicks), tint(n.clicks))}
        {item('CPC médio', n.clicks ? money(cpc(n), currency) : '—', tint(n.clicks))}
        {item('Orçam./dia', n.budget ? money(n.budget, currency) : '—', tint(n.budget))}
        {withTarget && item('CPA alvo', n.target ? money(n.target, currency) : '—', tint(n.target))}
        {item('Imposto', n.tax ? money(n.tax, currency) : '—', n.tax ? 'text-warn' : zero)}
      </dl>
    );
  };

  if (cards) {
    const card = `rounded-xl border ${line} p-3 space-y-3`;
    // Fora da tela o navegador não desenha o cartão: a lista pode ter centenas.
    const lazy = '[content-visibility:auto] [contain-intrinsic-size:auto_230px]';
    const nameLabel = level === 'campaigns' ? 'Nome da campanha' : level === 'accounts' ? 'Nome da conta' : 'Nome da MCC';
    const SORT_LABEL: [SortKey, string][] = [['cost', 'Custo'], ['revenue', 'Receita'], ['profit', 'Lucro'], ['impressions', 'Impressões'], ['clicks', 'Cliques'], ['cpc', 'CPC médio'], ['budget', 'Orçamento por dia'], ...(level === 'campaigns' ? [['target', 'CPA alvo'] as [SortKey, string]] : []), ['tax', 'Imposto'], ['name', nameLabel]];
    return (
      <div className="space-y-3 pb-32">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-1">
          {level === 'campaigns' ? (
            <button type="button" onClick={() => onSelectAll(ids)} aria-pressed={allSelected} className={`inline-flex items-center gap-2 py-2 ${head}`}>
              {allSelected ? <CheckSquare size={18} aria-hidden="true" className="text-brand-text" /> : <Square size={18} aria-hidden="true" className={muted} />}
              {products.length} {products.length === 1 ? 'campanha' : 'campanhas'}<span className="sr-only">: selecionar todas</span>
            </button>
          ) : <span className={head}>{products.length} {products.length === 1 ? 'campanha' : 'campanhas'}</span>}
          <div className="flex items-center gap-1.5">
            <select aria-label="Ordenar por" value={sort.key} onChange={e => { const key = e.target.value as SortKey; onSort({ key, desc: key !== 'name' }); }}
              className="h-9 rounded-lg border border-line-strong bg-surface-1 px-2 text-xs font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-brand">
              {SORT_LABEL.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
            <button type="button" onClick={() => onSort({ key: sort.key, desc: !sort.desc })} aria-label={sort.desc ? 'Do maior para o menor. Inverter a ordem' : 'Do menor para o maior. Inverter a ordem'}
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-line-strong bg-surface-1 text-ink">
              {sort.desc ? <ArrowDown size={16} aria-hidden="true" /> : <ArrowUp size={16} aria-hidden="true" />}
            </button>
          </div>
        </div>

        <div className={`${card} bg-surface-2`}>
          <div className={`flex items-center justify-between gap-2 text-sm font-medium ${head}`}><span>{totalLabel}</span><span className={`text-xs font-normal ${muted}`}>{tally.ativo} de {products.length} ativas</span></div>
          {cardNumbers(total, total.currency, false)}
        </div>

        {level === 'campaigns' ? rows.map(({ p, n, tone, title }) => {
          const isSelected = selected.includes(p.id);
          return (
            <div key={p.id} onClick={() => onOpen(p)} className={`${card} ${lazy} cursor-pointer ${isSelected ? 'bg-brand/10' : 'bg-surface-1'} ${p.is_hidden ? 'opacity-60' : ''}`}>
              <div className="flex items-start gap-1">
                <button type="button" onClick={e => onToggleSelect(p.id, e)} aria-label={`Selecionar ${p.name}`} aria-pressed={isSelected} className={`-ml-2 -mt-2 p-2 shrink-0 ${isSelected ? 'text-brand-text' : muted}`}>{isSelected ? <CheckSquare size={18} aria-hidden="true" /> : <Square size={18} aria-hidden="true" />}</button>
                <div className="min-w-0 flex-1">
                  <Link href={hrefOf(p)} onClick={e => e.stopPropagation()} className={`block text-sm leading-snug break-words font-medium rounded ${link} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand`}>{p.name}</Link>
                  <div className={`mt-1 text-xs break-words ${muted}`}>
                    <span className="inline-flex items-center gap-1.5">{dot(tone, title)}<span className="first-letter:uppercase">{TONE_LABEL[tone][0]}</span></span>
                    {p.is_hidden && ' · oculta'} · {accountLink(p, 'py-1 underline underline-offset-2')} · {p.mcc_name || 'Outras'}
                  </div>
                </div>
              </div>
              {cardNumbers(n, p.currency, true)}
              <div className={`flex justify-end gap-1 border-t ${line} pt-2 -mb-1 [&_button]:p-2.5`} onClick={e => e.stopPropagation()}>{actions(p)}</div>
            </div>
          );
        }) : groups.map(g => {
          const open = () => (level === 'mccs' ? onPickMcc(g.mcc) : onPickAccount(g.mcc, g.name));
          return (
            <div key={`${g.mcc}|${g.name}`} onClick={open} className={`${card} ${lazy} bg-surface-1 cursor-pointer`}>
              <div>
                <button type="button" onClick={e => { e.stopPropagation(); open(); }} className={`block w-full text-left text-sm leading-snug break-words font-medium rounded ${link} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand`}>{g.name}</button>
                <div className={`mt-1 text-xs break-words ${muted}`}>
                  <span className="mr-1.5">{dot(g.tone, TONE_LABEL[g.tone][0])}</span>
                  {[`${g.active} de ${g.list.length} ${g.active === 1 ? 'ativa' : 'ativas'}`, ...(level === 'mccs' ? [`${g.accounts} ${g.accounts === 1 ? 'conta' : 'contas'}`] : [g.id, g.mcc])].filter(Boolean).join(' · ')}
                </div>
              </div>
              {cardNumbers(g.n, g.n.currency, false)}
            </div>
          );
        })}
        <div className={`text-[11px] ${muted} px-1`}>O orçamento das contas e das MCCs soma só as campanhas ativas.{mixed ? ' Somas com mais de uma moeda aparecem em reais, pela cotação do painel.' : ''}</div>
      </div>
    );
  }

  return (
    <div className="space-y-2 pb-32">
      <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-xs ${muted} px-1`}>
        <span className={head}>{products.length} {products.length === 1 ? 'campanha' : 'campanhas'}</span>
      </div>
      <div className="border border-line bg-surface-1 rounded-xl overflow-x-auto">
        {level === 'campaigns' ? (
          <table className="w-full table-fixed border-collapse text-xs min-w-[1160px] min-[1640px]:min-w-[1308px]">
            <colgroup><col className="w-8" /><col className="w-4" /><col /><col className="hidden min-[1640px]:table-column w-[108px]" /><col className="w-[96px]" /><col className="w-[84px]" />{numberCols}<col className="w-[112px]" /></colgroup>
            <thead>
              <tr className={`text-xs border-b ${line} bg-surface-2`}>
                <th className={`py-2.5 text-center ${pin('left-0', 'bg-surface-2')}`}><button onClick={() => onSelectAll(ids)} aria-label="Selecionar todas" className="text-ink-subtle hover:text-ink align-middle">{allSelected ? <CheckSquare size={15} aria-hidden="true" /> : <Square size={15} aria-hidden="true" />}</button></th>
                <th className={pin('left-8', 'bg-surface-2')} />
                {th('name', 'Campanha', 'left', false, `${pin('left-12', 'bg-surface-2')} ${edge}`)}
                <th className={`${wideCol} px-2 py-2.5 text-left font-medium ${muted}`}>Conta</th>
                {th('budget', 'Orçam./dia')}
                {th('target', 'CPA alvo')}
                {numberHeads}
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map(({ p, n, tone, title }) => {
                const isSelected = selected.includes(p.id);
                return (
                  <tr key={p.id} onClick={() => onOpen(p)} className={`group/row h-12 border-b ${line} cursor-pointer transition-colors ${isSelected ? 'bg-brand/10' : hover} ${p.is_hidden ? 'opacity-60' : ''}`}>
                    <td className={`text-center ${pin('left-0', pinRow(isSelected))}`} onClick={e => e.stopPropagation()}><button onClick={e => onToggleSelect(p.id, e)} aria-label={`Selecionar ${p.name}`} className={`align-middle ${isSelected ? 'text-brand-text' : 'text-ink-subtle hover:text-ink'}`}>{isSelected ? <CheckSquare size={15} aria-hidden="true" /> : <Square size={15} aria-hidden="true" />}</button></td>
                    <td className={`text-center ${pin('left-8', pinRow(isSelected))}`}>{dot(tone, title)}</td>
                    {/* O nome é um link de verdade: abre pelo teclado e aceita Cmd/Ctrl+clique para nova aba. A linha inteira continua abrindo com o mouse. */}
                    <td className={`px-2 py-2 ${pin('left-12', pinRow(isSelected))} ${edge}`}><div className="flex items-center gap-1.5 min-w-0"><Link href={hrefOf(p)} onClick={e => e.stopPropagation()} className={`min-w-0 leading-snug break-words font-medium rounded ${link} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand`} title={`${p.name}${p.campaign_id ? ` · nº ${p.campaign_id}` : ''}`}>{p.name}</Link>{p.is_hidden && <><EyeOff size={12} aria-hidden="true" className="text-warn shrink-0" /><span className="sr-only">(oculta)</span></>}</div>
                      <div className={`min-[1640px]:hidden mt-0.5 text-[11px] truncate ${muted}`}>{accountLink(p, 'hover:text-ink hover:underline')} · {p.mcc_name || 'Outras'}</div>
                    </td>
                    <td className={`${wideCol} px-2`} onClick={e => e.stopPropagation()}>
                      {accountLink(p, `block w-full text-left truncate ${text} hover:text-ink hover:underline`)}
                      <div className={`text-[11px] truncate ${muted}`}>{p.mcc_name || 'Outras'}</div>
                    </td>
                    <td className={`px-2 text-right tabular-nums whitespace-nowrap ${n.budget ? text : zero}`} title={p.metrics7d?.budgetDate ? `Lido do Google em ${String(p.metrics7d.budgetDate).split('-').reverse().join('/')}` : undefined}>{n.budget ? money(n.budget, p.currency) : '—'}</td>
                    {num(n.target, n.target ? money(n.target, p.currency) : '—')}
                    {numbers(n, p.currency)}
                    <td className="px-1" onClick={e => e.stopPropagation()}><div className="flex justify-end">{actions(p)}</div></td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="h-11 font-medium bg-surface-2">
                <td className={pin('left-0', 'bg-surface-2')} /><td className={pin('left-8', 'bg-surface-2')} /><td className={`px-2 ${head} ${pin('left-12', 'bg-surface-2')} ${edge}`}>{totalLabel}</td><td className={wideCol} />
                {num(total.budget, total.budget ? money(total.budget, total.currency) : '—')}
                <td />
                {numbers(total, total.currency)}
                <td />
              </tr>
            </tfoot>
          </table>
        ) : (
          <table className="w-full table-fixed border-collapse text-xs min-w-[1116px]">
            <colgroup><col className="w-9" /><col /><col className="w-[140px]" /><col className="w-[120px]" />{numberCols}</colgroup>
            <thead>
              <tr className={`text-xs border-b ${line} bg-surface-2`}>
                <th className={pin('left-0', 'bg-surface-2')} />
                {th('name', level === 'mccs' ? 'MCC' : 'Conta', 'left', false, `${pin('left-9', 'bg-surface-2')} ${edge}`)}
                <th className={`px-3 py-2.5 text-right font-medium ${muted}`}>Campanhas</th>
                {th('budget', 'Orçam./dia')}
                {numberHeads}
              </tr>
            </thead>
            <tbody>
              {groups.map(g => (
                <tr key={`${g.mcc}|${g.name}`} onClick={() => (level === 'mccs' ? onPickMcc(g.mcc) : onPickAccount(g.mcc, g.name))} title={level === 'mccs' ? 'Ver as contas desta MCC' : 'Ver as campanhas desta conta'}
                  className={`group/row h-12 border-b ${line} cursor-pointer transition-colors ${hover}`}>
                  <td className={`text-center ${pin('left-0', pinRow())}`}>{dot(g.tone, TONE_LABEL[g.tone][0])}</td>
                  <td className={`px-3 ${pin('left-9', pinRow())} ${edge}`}>
                    {/* A linha abre com o mouse; o botão é o caminho pelo teclado. */}
                    <button type="button" onClick={e => { e.stopPropagation(); level === 'mccs' ? onPickMcc(g.mcc) : onPickAccount(g.mcc, g.name); }}
                      className={`block w-full text-left truncate font-medium rounded ${link} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand`}>{g.name}</button>
                    <div className={`text-[11px] truncate ${muted}`}>{level === 'mccs' ? `${g.accounts} ${g.accounts === 1 ? 'conta' : 'contas'}` : [g.id, g.mcc].filter(Boolean).join(' · ')}</div>
                  </td>
                  <td className={`px-3 text-right tabular-nums ${g.active ? text : zero}`}>{g.active} de {g.list.length} {g.active === 1 ? 'ativa' : 'ativas'}</td>
                  {num(g.n.budget, g.n.budget ? money(g.n.budget, g.n.currency) : '—')}
                  {numbers(g.n, g.n.currency)}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="h-11 font-medium bg-surface-2">
                <td className={pin('left-0', 'bg-surface-2')} /><td className={`px-3 ${head} ${pin('left-9', 'bg-surface-2')} ${edge}`}>{totalLabel}</td>
                <td className={`px-3 text-right tabular-nums ${text}`}>{tally.ativo} de {products.length} ativas</td>
                {num(total.budget, total.budget ? money(total.budget, total.currency) : '—')}
                {numbers(total, total.currency)}
              </tr>
            </tfoot>
          </table>
        )}
      </div>
      <div className={`text-[11px] ${muted} px-1`}>Clique no título de uma coluna para ordenar. O orçamento das contas e das MCCs soma só as campanhas ativas.{mixed ? ' Somas com mais de uma moeda aparecem em reais, pela cotação do painel.' : ''}</div>
    </div>
  );
}
