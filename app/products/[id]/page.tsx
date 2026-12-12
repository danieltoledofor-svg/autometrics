"use client";

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft, Columns, X, ExternalLink, Calendar, Link as LinkIcon,
  PlayCircle, PauseCircle, RefreshCw, FileText, Sun, Moon,
  Video, NotebookPen, Check, BarChart2, TrendingUp, Tv2, Settings2, Globe, BarChart, Hash,
  SlidersHorizontal, LayoutGrid, Target, Package, Settings, LogOut, AlertTriangle, Layers, Megaphone, KeyRound, ListChecks, Sparkles, Route, Copy, CopyPlus, TextSearch, FileCode2 } from 'lucide-react';
import {
  BarChart as RechartsBarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, CartesianGrid, Legend
} from 'recharts';
import { supabase } from '@/lib/supabaseClient';
import { applyTheme } from '@/lib/theme';
import { useDayInput, isValidDay } from '@/lib/useDayInput';
import Link from 'next/link';
import { useIsOwner } from '@/lib/useIsOwner';
import { Logo } from '@/app/components/Logo';
import { canEdit } from '@/lib/googleAds/editors';
import { CampaignStatusToggle } from '@/app/components/CampaignStatusToggle';
import { Inter } from 'next/font/google';

// Fonte do guia visual (DESIGN.md), nas telas já migradas.
const inter = Inter({ subsets: ['latin'], display: 'swap' });
import { resolveCampaignStatus } from '@/lib/campaignStatus';
import { QuickEntryModal } from '@/app/components/QuickEntryModal';
import { GoogleAdsEntitiesTab, EntityLevel } from './GoogleAdsEntitiesTab';
import { SegmentTab } from './SegmentTab';
import { GoogleControlsBar } from './GoogleControlsBar';
import { noteSummary } from '@/lib/googleAds/changeNotes';
import { AnalysisTab } from './AnalysisTab';
import { ChangeNotes, type ChangeArea } from './ChangeNotes';
import { VturbTab } from './VturbTab';
import { useCustomColumns } from '@/app/components/metrics/useCustomColumns';
import { ColumnPicker } from '@/app/components/metrics/ColumnPicker';
import { useTablePrefs } from '@/app/components/table/useTablePrefs';
import { cellPad, TableControls, tableTone, Th, widthStyle } from '@/app/components/table/tableUi';
import { GOOGLE_METRICS_CATALOG, GOOGLE_COLUMN_KEY } from '@/lib/metrics/catalog';
import { actionColumns, actionNames, actionSlug } from '@/lib/metrics/dimension';
import { toView, type ItemSalesPayload, type TrackedSales } from '@/lib/metrics/itemSales';
import { customValue } from '@/lib/metrics/formula';
import { useLiveMetrics } from '@/lib/useLiveMetrics';
import { googleTaxOn, googleTaxNote } from '@/lib/googleAdsTax';
import { appNow } from '@/lib/tracking/platformClock';


function getLocalYYYYMMDD(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const GOOGLE_AVG_KEYS = new Set(GOOGLE_METRICS_CATALOG.filter(c => c.agg === 'avg').map(c => GOOGLE_COLUMN_KEY(c.m)));

interface ColumnDef {
  key: string;
  label: string;
  category: string;
  default: boolean;
  format?: string;
  type?: string;
}

const ALL_COLUMNS: ColumnDef[] = [
  // GERAL
  { key: 'date', label: 'Data', category: 'Geral', default: true },
  { key: 'notes', label: 'Anotações / Histórico', category: 'Geral', default: true },
  { key: 'account_name', label: 'Conta', category: 'Geral', default: true },

  // TRÁFEGO ADS
  { key: 'impressions', label: 'Impressões', category: 'Tráfego', default: true },
  { key: 'clicks', label: 'Cliques Anúncio', category: 'Tráfego', default: true },
  { key: 'ctr', label: 'CTR', category: 'Tráfego', default: true, format: 'percentage' },

  // CUSTO (Onde está o Orçamento)
  { key: 'avg_cpc', label: 'CPC Médio', category: 'Custo', default: true, format: 'currency' },
  { key: 'cost', label: 'Custo Ads', category: 'Custo', default: true, format: 'currency' },
  { key: 'budget', label: 'Orçamento Diário', category: 'Custo', default: true, format: 'currency' },

  // FUNIL (MANUAL)
  { key: 'visits', label: 'Visitas Pág.', category: 'Funil', default: true },
  { key: 'vsl_clicks', label: 'Cliques VSL', category: 'Funil', default: false },
  { key: 'vsl_checkouts', label: 'Checkout VSL', category: 'Funil', default: false },
  { key: 'checkouts', label: 'Checkout Geral', category: 'Funil', default: true },

  // FUGAS (CÁLCULOS)
  { key: 'fuga_pagina', label: 'Fuga Página (%)', category: 'Métricas de Fuga', default: true, format: 'percentage_red' },
  { key: 'fuga_bridge', label: 'Fuga Bridge (%)', category: 'Métricas de Fuga', default: false, format: 'percentage_red' },
  { key: 'fuga_vsl', label: 'Fuga VSL (%)', category: 'Métricas de Fuga', default: false, format: 'percentage_red' },

  // FINANCEIRO
  { key: 'conversions', label: 'Conversões', category: 'Financeiro', default: true },
  { key: 'revenue', label: 'Receita Total', category: 'Financeiro', default: true, format: 'currency' },
  { key: 'refunds', label: 'Reembolso', category: 'Financeiro', default: true, format: 'currency' },
  { key: 'google_tax', label: 'Imposto Google', category: 'Financeiro', default: true, format: 'currency' },
  { key: 'cpa', label: 'CPA (Custo/Conv)', category: 'Financeiro', default: true, format: 'currency' },
  { key: 'profit', label: 'Lucro (R$)', category: 'Financeiro', default: true, format: 'currency' },
  { key: 'roi', label: 'ROI (%)', category: 'Financeiro', default: true, format: 'percentage' },

  // GOOGLE ADS AVANÇADO
  { key: 'strategy', label: 'Estratégia', category: 'Google Ads', default: true },
  { key: 'target_cpa', label: 'Meta (CPA/ROAS)', category: 'Google Ads', default: true, format: 'currency' },
  { key: 'search_impr_share', label: 'Parc. Impr.', category: 'Google Ads', default: false, format: 'percentage_share' },
  { key: 'search_top_share', label: 'Parc. Topo', category: 'Google Ads', default: false, format: 'percentage_share' },
  { key: 'search_abs_share', label: 'Parc. Absoluta', category: 'Google Ads', default: false, format: 'percentage_share' },
  { key: 'final_url', label: 'Página Anúncio', category: 'Google Ads', default: false, type: 'link' },
  { key: 'effective_status', label: 'Status Campanha', category: 'Google Ads', default: true, type: 'status' },

  ...GOOGLE_METRICS_CATALOG.map(c => ({
    key: GOOGLE_COLUMN_KEY(c.m),
    label: c.label,
    category: c.cat,
    default: false,
    format: c.money ? 'currency' : c.rate ? 'percentage' : undefined,
  })),
];

const DATE_PRESET_LABELS: Record<string, string> = {
  today: 'Hoje', yesterday: 'Ontem', '7d': '7 Dias',
  this_month: 'Este Mês', '30d': '30 Dias', last_month: 'Mês Passado',
};

function trendPct(arr: number[]): number {
  if (arr.length < 2) return 0;
  const first = arr[0] || 0;
  const last = arr[arr.length - 1] || 0;
  if (!first) return 0;
  return ((last - first) / Math.abs(first)) * 100;
}

function SparklineSVG({ data, color }: { data: number[]; color: string }) {
  if (!data || data.length < 2) return null;
  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const range = max - min || 1;
  const w = 80, h = 28;
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${h - ((v - min) / range) * h}`).join(' ');
  return (
    <svg width={w} height={h} className="mt-2">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// Quais alterações interessam a cada aba de dados.
const CHANGE_AREAS: Record<string, ChangeArea[]> = {
  ad_groups: ['grupos'],
  ad_list: ['anuncios', 'recursos'],
  keywords: ['palavras'],
  search_terms: ['palavras'],
  audiences: ['segmentacao'],
  locations: ['segmentacao'],
};

export default function ProductDetailPage() {
  const ownerNav = useIsOwner();
  const params = useParams();
  const router = useRouter();
  const productId = typeof params?.id === 'string' ? params.id : '';

  // --- ESTADOS DE DATA ---
  const [dateRange, setDateRange] = useState('this_month');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [authChecked, setAuthChecked] = useState(false);
  const [product, setProduct] = useState<any>(null);
  const [metrics, setMetrics] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  // Venda nova (ou custo novo) desta campanha entra sozinha, sem recarregar a página.
  useLiveMetrics(supabase, authChecked && !loading && !!productId, setMetrics, { productId, ascending: true });

  const [showColumnModal, setShowColumnModal] = useState(false);
  const [showManualEntry, setShowManualEntry] = useState(false);
  const [viewCurrency, setViewCurrency] = useState('BRL');
  const [liveDollar, setLiveDollar] = useState(6.00);
  const [manualDollar, setManualDollar] = useState(5.60);

  // Data pré-selecionada ao abrir o Lançamento Rápido. Os valores do dia são
  // carregados pelo próprio QuickEntryModal, o mesmo usado no dashboard.
  const [manualEntryDate, setManualEntryDate] = useState(getLocalYYYYMMDD(appNow()));

  // Colunas, larguras e densidade da tabela ficam salvas no usuário.
  const overviewPrefs = useTablePrefs('overview', { legacyColumnsKey: 'autometrics_visible_columns' });
  const visibleColumns = overviewPrefs.columns || ALL_COLUMNS.filter(c => c.default).map(c => c.key);
  // Coluna nova do imposto do Google: quem já tinha escolhido as colunas ganha ela uma vez, antes do Lucro.
  // Se depois tirar, ela não volta (a marca fica no navegador).
  useEffect(() => {
    const cols = overviewPrefs.columns;
    if (!cols || cols.includes('google_tax')) return;
    try { if (localStorage.getItem('autometrics_col_google_tax')) return; localStorage.setItem('autometrics_col_google_tax', '1'); } catch { return; }
    const at = cols.indexOf('profit');
    overviewPrefs.setColumns(at >= 0 ? [...cols.slice(0, at), 'google_tax', ...cols.slice(at)] : [...cols, 'google_tax']);
  }, [overviewPrefs.columns]); // eslint-disable-line react-hooks/exhaustive-deps
  const setVisibleColumns = overviewPrefs.setColumns;

  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  // --- ANOTAÇÕES & ESTRATÉGIA ---
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [editingNote, setEditingNote] = useState<string | null>(null);
  const [noteText, setNoteText] = useState('');
  

  // --- DEEP METRICS (Search Terms, Audiences, Locations) ---

  // --- ABAS ---
  const [activeTab, setActiveTab] = useState<'ads' | 'ad_groups' | 'ad_list' | 'keywords' | 'search_terms' | 'audiences' | 'locations' | 'analysis' | 'vturb'>('ads');
  const [entityAdGroup, setEntityAdGroup] = useState('');
  const [showFilterSheet, setShowFilterSheet] = useState(false);
  const [userEmail, setUserEmail] = useState('');
  const [expandedRow, setExpandedRow] = useState<number | null>(null);
  const customColumns = useCustomColumns(supabase);

  // --- INICIALIZAÇÃO ---
  useEffect(() => {
    // Auth guard: block ALL rendering until session is confirmed
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) {
        router.replace('/');
      } else {
        setAuthChecked(true);
        setUserEmail(session.user.email || '');
      }
    });

    // 1. Tema e Moeda
    const savedTheme = localStorage.getItem('autometrics_theme') as 'dark' | 'light';
    if (savedTheme) { setTheme(savedTheme); }
    applyTheme(savedTheme || 'dark');


    const savedDollar = localStorage.getItem('autometrics_manual_dollar');
    if (savedDollar) setManualDollar(parseFloat(savedDollar));

    const savedViewCurrency = localStorage.getItem('autometrics_view_currency') as 'BRL' | 'USD' | 'EUR';
    if (savedViewCurrency && ['BRL', 'USD', 'EUR'].includes(savedViewCurrency)) setViewCurrency(savedViewCurrency);

    fetchLiveDollar();

    // 2. Data Inicial
    setManualEntryDate(getLocalYYYYMMDD(appNow()));
    const savedDateRange = localStorage.getItem('autometrics_date_range');
    if (savedDateRange) {
      if (savedDateRange === 'custom') {
        setDateRange('custom');
        const savedStart = localStorage.getItem('autometrics_start_date');
        const savedEnd = localStorage.getItem('autometrics_end_date');
        if (isValidDay(savedStart)) setStartDate(savedStart!);
        if (isValidDay(savedEnd)) setEndDate(savedEnd!);
      } else {
        handlePresetChange(savedDateRange);
      }
    } else {
      handlePresetChange('this_month');
    }
  }, []);

  const toggleTheme = () => {
    const newTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(newTheme);
    localStorage.setItem('autometrics_theme', newTheme);
    applyTheme(newTheme);
  };

  const toggleViewCurrency = (currency: string) => {
    setViewCurrency(currency);
    localStorage.setItem('autometrics_view_currency', currency);
  };

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace('/');
  }

  async function fetchLiveDollar() {
    try {
      const res = await fetch('https://economia.awesomeapi.com.br/json/last/USD-BRL');
      const data = await res.json();
      if (data.USDBRL) setLiveDollar(parseFloat(data.USDBRL.bid));
    } catch (e) { console.error(e); }
  }

  const fetchData = async () => {
    setLoading(true);
    try {
      const { data: prodData } = await supabase.from('products').select('*').eq('id', productId).single();
      if (prodData) setProduct(prodData);
      const { data: metricsData } = await supabase.from('daily_metrics').select('*').eq('product_id', productId).limit(10000).order('date', { ascending: true });
      setMetrics(metricsData || []);
      // Carregar anotações existentes
      const notesMap: Record<string, string> = {};
      (metricsData || []).forEach((m: any) => { if (m.notes) notesMap[m.date] = m.notes; });
      setNotes(notesMap);


    } catch (error) { console.error(error); }
    finally { setLoading(false); }
  };

  useEffect(() => {
    if (!productId) return;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) fetchData();
    });
  }, [productId]);

  // --- ANOTAÇÕES ---
  const openNote = (rawDate: string, displayDate: string) => {
    // rawDate = 'YYYY-MM-DD', displayDate = 'DD/MM/YYYY'
    // Converter displayDate → rawDate para usar como chave
    const parts = displayDate.split('/');
    const key = parts.length === 3 ? `${parts[2]}-${parts[1]}-${parts[0]}` : rawDate;
    setEditingNote(key);
    setNoteText(notes[key] || '');
  };

  const openNoteByKey = (key: string) => {
    setEditingNote(key);
    setNoteText(notes[key] || '');
  };

  const saveNote = async (dateKey: string) => {
    const text = noteText.trim();
    // Upsert na coluna notes de daily_metrics
    const { error } = await supabase
      .from('daily_metrics')
      .upsert({ product_id: productId, date: dateKey, notes: text }, { onConflict: 'product_id, date' });
    if (!error) {
      setNotes(prev => text ? { ...prev, [dateKey]: text } : Object.fromEntries(Object.entries(prev).filter(([k]) => k !== dateKey)));
    }
    setEditingNote(null);
  };

  // --- LÓGICA DE DATAS ---
  const handlePresetChange = (preset: string) => {
    setDateRange(preset);
    localStorage.setItem('autometrics_date_range', preset);
    const now = appNow();
    let start = appNow();
    let end = appNow();

    if (preset === 'today') { /* hoje */ }
    else if (preset === 'yesterday') { start.setDate(now.getDate() - 1); end.setDate(now.getDate() - 1); }
    else if (preset === '7d') { start.setDate(now.getDate() - 7); }
    else if (preset === '30d') { start.setDate(now.getDate() - 30); }
    else if (preset === 'this_month') { start = new Date(now.getFullYear(), now.getMonth(), 1); }
    else if (preset === 'last_month') { start = new Date(now.getFullYear(), now.getMonth() - 1, 1); end = new Date(now.getFullYear(), now.getMonth(), 0); }
    else if (preset === 'custom') return;

    const startStr = getLocalYYYYMMDD(start);
    const endStr = getLocalYYYYMMDD(end);
    setStartDate(startStr);
    setEndDate(endStr);
    localStorage.setItem('autometrics_start_date', startStr);
    localStorage.setItem('autometrics_end_date', endStr);
  };

  const handleCustomDateChange = (type: 'start' | 'end', value: string) => {
    if (type === 'start') {
      setStartDate(value);
      localStorage.setItem('autometrics_start_date', value);
    } else {
      setEndDate(value);
      localStorage.setItem('autometrics_end_date', value);
    }
    setDateRange('custom');
    localStorage.setItem('autometrics_date_range', 'custom');
  };

  // Os campos de data guardam o que está sendo digitado; a tela só recebe a
  // data quando ela está completa (ver lib/useDayInput).
  const startInput = useDayInput(startDate, v => handleCustomDateChange('start', v));
  const endInput = useDayInput(endDate, v => handleCustomDateChange('end', v));

  const processedData = useMemo(() => {
    const filteredMetrics = metrics.filter(m => m.date >= startDate && m.date <= endDate);
    const stats = { revenue: 0, cost: 0, profit: 0, tax: 0, roi: 0, conversions: 0, clicks: 0, visits: 0 };
    if (!filteredMetrics.length) return { rows: [], stats, chart: [] };

    const rows = filteredMetrics.map(row => {
      let cost = Number(row.cost || 0);
      // Imposto do Google Brasil (2027 em diante, contas em reais), na mesma proporção do custo.
      const taxShare = cost > 0 ? googleTaxOn(cost, row.date, product) / cost : 0;
      let revenue = Number(row.conversion_value || 0); let refunds = Number(row.refunds || 0); let cpc = Number(row.avg_cpc || 0);
      let budget = Number(row.budget_micros || 0) / 1000000; let targetValue = Number(row.target_cpa || 0);

      const rowCurrency = row.currency || 'BRL';

      if (viewCurrency === 'BRL' && rowCurrency === 'USD') {
        cost *= liveDollar; cpc *= liveDollar; budget *= liveDollar; targetValue *= liveDollar;
        revenue *= manualDollar; refunds *= manualDollar;
      } else if (viewCurrency === 'USD' && rowCurrency === 'BRL') {
        cost /= liveDollar; revenue /= manualDollar; refunds /= manualDollar;
      } else if (viewCurrency === 'EUR' && rowCurrency === 'BRL') {
        // Fallback or simplistic approach for EUR
        cost /= liveDollar; revenue /= manualDollar; refunds /= manualDollar; // Note: uses dollar for simplicity right now
      }

      const googleTax = cost * taxShare;
      const profit = revenue - refunds - cost - googleTax;
      const roi = cost > 0 ? (profit / cost) * 100 : 0;
      const conversions = Number(row.conversions || 0);
      const cpa = conversions > 0 ? cost / conversions : 0;

      // Métricas de Funil & Fuga
      const visits = Number(row.visits || 0);
      const checkouts = Number(row.checkouts || 0);
      const vslClicks = Number(row.vsl_clicks || 0);
      const vslCheckouts = Number(row.vsl_checkouts || 0);
      const clicks = Number(row.clicks || 0);

      const fugaPagina = clicks > 0 ? (1 - (checkouts / clicks)) * 100 : 0;
      const fugaBridge = clicks > 0 ? (1 - (vslClicks / clicks)) * 100 : 0;
      const fugaVsl = vslClicks > 0 ? (1 - (vslCheckouts / vslClicks)) * 100 : 0;

      stats.revenue += revenue; stats.cost += cost; stats.profit += profit; stats.tax += googleTax;
      stats.conversions += conversions; stats.clicks += clicks; stats.visits += visits;

      const dateParts = row.date.split('-');
      const shortDate = `${dateParts[2]}/${dateParts[1]}`;
      const fullDate = `${dateParts[2]}/${dateParts[1]}/${dateParts[0]}`;
      const parseShare = (val: any) => (!val || val === '< 10%') ? 0 : parseFloat(val);

      // Bloco completo do Google: cada métrica vira coluna g_<nome>, com o
      // dinheiro na mesma moeda do custo e as taxas já em porcentagem.
      const adFx = cost && Number(row.cost) ? cost / Number(row.cost) : 1;
      const googleCols: Record<string, number> = {};
      if (row.google_metrics && typeof row.google_metrics === 'object') {
        for (const c of GOOGLE_METRICS_CATALOG) {
          const raw = (row.google_metrics as any)[c.m];
          if (raw === undefined || raw === null) continue;
          const v = Number(raw);
          if (!Number.isFinite(v)) continue;
          googleCols[GOOGLE_COLUMN_KEY(c.m)] = c.money ? v * adFx : c.rate ? v * 100 : v;
        }
      }

      // Conversões por ação (Checkout, Compra…), como a coluna personalizada do Google.
      const actionCols: Record<string, number | null> = {};
      for (const [name, ca] of Object.entries((row.google_conversion_actions || {}) as Record<string, any>)) {
        const slug = actionSlug(name);
        const all = Number(ca?.a) || 0;
        actionCols[`ca_${slug}_all`] = all;
        actionCols[`ca_${slug}_conv`] = Number(ca?.c) || 0;
        actionCols[`ca_${slug}_value`] = (Number(ca?.v) || 0) * adFx;
        actionCols[`ca_${slug}_cost`] = all ? cost / all : null;
      }

      return {
        ...row, ...googleCols, ...actionCols, date: fullDate, shortDate, cost, revenue, refunds, google_tax: googleTax, profit, roi, avg_cpc: cpc, budget, cpa, target_cpa: targetValue,
        ctr: Number(row.ctr || 0), account_name: row.account_name || '-', campaign_status: row.campaign_status || 'ENABLED',
        effective_status: row.effective_status || null,
        // Revisão retroativa do Google (cliques inválidos cancelados).
        cost_previous: row.cost_previous,
        clicks_previous: row.clicks_previous,
        revised_at: row.revised_at,
        campaign_status_reasons: row.campaign_status_reasons || null,
        strategy: row.bidding_strategy || '-', final_url: row.final_url,
        // Parcelas
        search_impr_share: parseShare(row.search_impression_share),
        search_top_share: parseShare(row.search_top_impression_share),
        search_abs_share: parseShare(row.search_abs_top_share),
        // Funil
        visits, checkouts, vsl_clicks: vslClicks, vsl_checkouts: vslCheckouts, fuga_pagina: fugaPagina, fuga_bridge: fugaBridge, fuga_vsl: fugaVsl
      };
    });

    stats.roi = stats.cost > 0 ? (stats.profit / stats.cost) * 100 : 0;
    const chartData = rows.map(r => ({ day: r.shortDate, lucro: r.profit, custo: r.cost, receita: r.revenue }));
    return { rows: rows.reverse(), chart: chartData, stats };
  }, [metrics, product, viewCurrency, startDate, endDate, liveDollar, manualDollar]);

  // Vendas ligadas a um clique rastreado, com grupo, anúncio, palavra-chave,
  // aparelho e país do clique: cada aba conta a venda inteira no item certo.
  // Receita pelo dólar manual, a mesma conversão da Visão Geral.
  const [trackedPayload, setTrackedPayload] = useState<ItemSalesPayload | null>(null);
  // Venda ou reembolso novo na Visão Geral (ao vivo) busca de novo.
  const salesSignal = metrics.reduce((sum: number, m: any) => sum + Number(m.conversions || 0) + Number(m.refunds || 0), 0);
  useEffect(() => {
    if (!productId || !startDate || !endDate) return;
    let cancelled = false;
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(`/api/tracking/item-sales?product_id=${productId}&from=${startDate}&to=${endDate}`, { headers: { Authorization: `Bearer ${session?.access_token || ''}` } });
      const body = res.ok ? await res.json().catch(() => null) : null;
      if (!cancelled) setTrackedPayload(body && Array.isArray(body.events) ? body : null);
    })().catch(() => { if (!cancelled) setTrackedPayload(null); });
    return () => { cancelled = true; };
  }, [productId, startDate, endDate, salesSignal]);
  const trackedSales: TrackedSales | null = useMemo(() => trackedPayload
    ? { events: toView(trackedPayload, viewCurrency, manualDollar), untracked: trackedPayload.untracked }
    : null, [trackedPayload, viewCurrency, manualDollar]);

  const formatMoney = (val: number) => new Intl.NumberFormat(viewCurrency === 'BRL' ? 'pt-BR' : 'en-US', { style: 'currency', currency: viewCurrency === 'BRL' ? 'BRL' : 'USD' }).format(val);
  const formatPercent = (val: number) => `${(val || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
  // Grupos/anúncios/palavras-chave vêm na moeda da conta: mesma conversão do custo.
  const entityFx = (() => {
    const cur = metrics[metrics.length - 1]?.currency || product?.currency || 'BRL';
    if (viewCurrency === 'BRL' && cur === 'USD') return liveDollar;
    if (viewCurrency !== 'BRL' && cur === 'BRL') return 1 / liveDollar;
    return 1;
  })();
  const formatShare = (val: number) => val === 0 ? '< 10%' : `${(val * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;


  const isDark = theme === 'dark';
  const bgMain = 'bg-canvas text-ink-muted';
  const bgCard = 'bg-surface-1 border-line';
  const textHead = 'text-ink';
  const textMuted = 'text-ink-subtle';
  const tone = tableTone(isDark);
  const pad = cellPad(overviewPrefs.density);
  const borderCol = 'border-line';
  // Recharts e o desenho das linhas pedem a cor pronta: os mesmos valores dos tokens chart-*.
  const chartColor = isDark
    ? { revenue: '#7c86e0', cost: '#d9913f', profit: '#27a644', loss: '#eb5757', roi: '#9aa3ef', grid: '#23252a', axis: '#8a8f98', tipBg: '#0f1011', tipLine: '#34343a', tipText: '#f7f8f8' }
    : { revenue: '#5e6ad2', cost: '#c27a28', profit: '#1d7f38', loss: '#c93a3a', roi: '#4b56be', grid: '#e2e4e8', axis: '#62666f', tipBg: '#ffffff', tipLine: '#cfd2d8', tipText: '#16171a' };

  // Render nothing until auth is confirmed — prevents any HTML leaking to unauthenticated users
  if (!authChecked) return <div className="min-h-screen bg-canvas" />;

  if (loading) return <div className={`min-h-screen ${bgMain} flex items-center justify-center`}>Carregando dados...</div>;
  if (!product) return <div className={`min-h-screen ${bgMain} flex items-center justify-center ${textMuted}`}>Produto não encontrado.</div>;

  // Atalhos para o criador: copiar (usar como modelo) e duplicar, já com esta campanha escolhida.
  // Só para os logins que podem criar no Google e só em campanha ligada ao Google.
  const builderLinks = canEdit(userEmail) && product.google_ads_campaign_id
    ? { copiar: `/criar-campanha?campanha=${product.id}`, duplicar: `/criar-campanha?modo=duplicar&campanha=${product.id}` }
    : null;

  const { rows, stats, chart } = processedData;

  // Dias em que o Google mexeu no custo depois do fato. A diferença é somada
  // para responder de uma vez "quanto o mês mudou", em vez de conferir dia a dia.
  const revisoes = (() => {
    const afetados = rows.filter((r: any) => r.revised_at && r.cost_previous != null);
    if (!afetados.length) return null;
    const delta = afetados.reduce((acc: number, r: any) => acc + (Number(r.cost) - Number(r.cost_previous)), 0);
    const cliques = afetados.reduce((acc: number, r: any) => {
      const antes = r.clicks_previous == null ? null : Number(r.clicks_previous);
      return antes == null ? acc : acc + (Number(r.clicks) - antes);
    }, 0);
    return { dias: afetados.length, delta, cliques };
  })();

  // Status atual da campanha. O webhook mantém products.google_status com o dia
  // mais recente; antes da migration isso vem vazio, então cai para a linha mais
  // nova da tabela, que já traz o mesmo dado por data.
  const headerStatus = resolveCampaignStatus({
    effective_status: product.google_status || rows[0]?.effective_status,
    campaign_status: rows[0]?.campaign_status,
    campaign_status_reasons: product.google_status_reasons || rows[0]?.campaign_status_reasons,
  });
  const globalCpa = stats.conversions > 0 ? stats.cost / stats.conversions : 0;

  // Ações de conversão do Google que aparecem no período (Checkout, Compra…).
  const actionDefs: ColumnDef[] = actionColumns(actionNames(metrics.map((m: any) => ({ conversion_actions: m.google_conversion_actions }))))
    .map(c => ({ key: c.key, label: c.label, category: c.category, default: false, format: c.format === 'money' ? 'currency' : 'decimal' }));
  // Colunas personalizadas entram na Visão Geral como mais uma categoria.
  const OVERVIEW_COLUMNS: ColumnDef[] = [
    ...ALL_COLUMNS,
    ...actionDefs,
    ...customColumns.compiled.map(c => ({
      key: c.key, label: c.name, category: 'Colunas personalizadas', default: false,
      format: c.format === 'money' ? 'currency' : c.format === 'percent' ? 'percentage' : 'decimal',
    })),
  ];
  const shownColumns = OVERVIEW_COLUMNS.filter(c => visibleColumns.includes(c.key));
  const overviewVar = (r: any) => (name: string): number | null => {
    if (name === 'roas') return r.cost ? r.revenue / r.cost : null;
    if (name === 'conv_rate') return r.clicks ? (r.conversions / r.clicks) * 100 : null;
    const v = r[name];
    return v === undefined || v === null || v === '' ? null : Number(v);
  };
  const tableRows = customColumns.compiled.length
    ? rows.map((r: any) => {
        const out = { ...r };
        for (const c of customColumns.compiled) out[c.key] = customValue(c, overviewVar(r));
        return out;
      })
    : rows;
  // Total do período para as fórmulas: soma o que é somável e recalcula as taxas.
  const customTotals = (() => {
    const t: Record<string, number> = {};
    const SUM_KEYS = ['impressions', 'clicks', 'cost', 'conversions', 'revenue', 'refunds', 'profit', 'visits', 'checkouts', 'vsl_clicks', 'vsl_checkouts',
      ...actionDefs.map(c => c.key).filter(k => !k.endsWith('_cost'))];
    for (const r of rows as any[]) {
      for (const k of SUM_KEYS) t[k] = (t[k] || 0) + Number(r[k] || 0);
      for (const c of GOOGLE_METRICS_CATALOG) {
        const k = GOOGLE_COLUMN_KEY(c.m);
        if (r[k] === undefined) continue;
        t[k] = (t[k] || 0) + Number(r[k]);
        t[`__n_${k}`] = (t[`__n_${k}`] || 0) + 1;
      }
    }
    for (const c of GOOGLE_METRICS_CATALOG) {
      const k = GOOGLE_COLUMN_KEY(c.m);
      if (c.agg === 'avg' && t[`__n_${k}`]) t[k] = t[k] / t[`__n_${k}`];
    }
    const totals: any = {
      ...t,
      ctr: t.impressions ? (t.clicks / t.impressions) * 100 : 0,
      avg_cpc: t.clicks ? t.cost / t.clicks : 0,
      cpa: t.conversions ? t.cost / t.conversions : 0,
      roi: t.cost ? (t.profit / t.cost) * 100 : 0,
      budget: (rows as any[])[0]?.budget,
    };
    for (const c of actionDefs) {
      if (c.key.endsWith('_cost')) {
        const all = t[c.key.replace(/_cost$/, '_all')];
        totals[c.key] = all ? t.cost / all : null;
      }
    }
    const out: Record<string, number | null> = {};
    for (const c of customColumns.compiled) out[c.key] = customValue(c, overviewVar(totals));
    return out;
  })();

  // --- LINHA DE TOTAIS/MÉDIAS (Atualizada conforme regras) ---
  const AVERAGE_COLS = new Set(['ctr', 'avg_cpc', 'fuga_pagina', 'fuga_bridge', 'fuga_vsl', 'cpa', 'roi', 'search_impr_share', 'search_top_share', 'search_abs_share', ...GOOGLE_AVG_KEYS]);
  const LATEST_COLS = new Set(['target_cpa', 'strategy', 'budget', 'account_name']);
  const SKIP_COLS = new Set(['date', 'campaign_status', 'effective_status', 'final_url', 'notes']);

  const summaryRow = (() => {
    if (!rows.length) return null;
    const result: Record<string, any> = {};
    shownColumns.forEach(col => {
      if (SKIP_COLS.has(col.key)) { result[col.key] = null; return; }
      if (col.key in customTotals) { result[col.key] = customTotals[col.key]; return; }
      // Ações de conversão: soma o período; custo por ação recalcula no total.
      if (col.key.startsWith('ca_')) {
        const sum = (k: string) => rows.reduce((a: number, r: any) => a + (Number(r[k]) || 0), 0);
        if (col.key.endsWith('_cost')) {
          const all = sum(col.key.replace(/_cost$/, '_all'));
          result[col.key] = all ? stats.cost / all : null;
        } else result[col.key] = sum(col.key);
        return;
      }
      
      // Valores Atuais (Latest, pegamos da row[0])
      if (LATEST_COLS.has(col.key)) {
        result[col.key] = rows[0]?.[col.key] !== undefined ? rows[0][col.key] : (col.key === 'strategy' || col.key === 'account_name' ? '-' : 0);
        return;
      }

      const vals = rows.map((r: any) => Number(r[col.key] ?? 0)).filter((v: number) => !isNaN(v));
      if (!vals.length) { result[col.key] = 0; return; }
      const sum = vals.reduce((a: number, b: number) => a + b, 0);
      result[col.key] = AVERAGE_COLS.has(col.key) ? sum / vals.length : sum;
    });
    return result;
  })();

  return (
    <div className={`${inter.className} legivel min-h-screen font-sans flex ${bgMain}`}>

      {/* ── SIDEBAR DESKTOP ── */}
      <aside className="hidden md:flex flex-col w-60 shrink-0 border-r bg-surface-1 border-line fixed top-0 left-0 h-screen z-50">
        <div className="h-16 flex items-center px-5 border-b border-line overflow-hidden shrink-0">
          <Logo />
        </div>
        <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
          {[
            { href: '/dashboard', icon: <LayoutGrid size={18} aria-hidden="true" />, label: 'Dashboard' },
            { href: '/planning', icon: <Target size={18} aria-hidden="true" />, label: 'Metas' },
            { href: '/products', icon: <Package size={18} aria-hidden="true" />, label: 'Campanhas', active: true },
            { href: '/analise-ia', icon: <Sparkles size={18} aria-hidden="true" />, label: 'Análise de IA' },
            { href: '/termos-de-pesquisa', icon: <TextSearch size={18} aria-hidden="true" />, label: 'Termos' },
            { href: '/rastreamento', icon: <Route size={18} aria-hidden="true" />, label: 'Rastreamento' },
            ...(ownerNav ? [{ href: '/paginas', icon: <FileCode2 size={18} aria-hidden="true" />, label: 'Páginas' }] : []),
            { href: '/integration', icon: <Settings size={18} aria-hidden="true" />, label: 'Integração' },
          ].map(item => (
            <Link key={item.href} href={item.href} aria-current={(item as any).active ? 'page' : undefined} className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${(item as any).active ? 'bg-surface-2 text-ink [&>svg]:text-brand-text' : 'text-ink-subtle hover:bg-surface-2 hover:text-ink'}`}>
              {item.icon} {item.label}
            </Link>
          ))}
        </nav>
        <div className="p-3 border-t border-line">
          <button onClick={handleLogout} className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors text-ink-subtle hover:text-neg hover:bg-neg/10">
            <LogOut size={18} aria-hidden="true" /> <span className="truncate">Sair ({userEmail.split('@')[0]})</span>
          </button>
        </div>
      </aside>

      {/* ── MAIN ── */}
      <main className="flex-1 min-w-0 md:ml-60 min-h-screen overflow-y-auto pb-40 md:pb-8">

        {/* MOBILE HEADER */}
        <div className={`md:hidden sticky top-0 z-30 flex items-center gap-2 px-4 py-3 border-b backdrop-blur-md bg-canvas/90 border-line`}>
          <Link href="/products" aria-label="Voltar para Campanhas" className="p-1.5 rounded-lg flex-shrink-0 border border-line bg-surface-1 text-ink-subtle hover:text-ink">
            <ArrowLeft size={18} aria-hidden="true" />
          </Link>
          <div className="flex-1 min-w-0">
            <h1 className={`text-sm font-semibold leading-snug break-words ${textHead}`}>{product.name}</h1>
            <span className={`text-[11px] ${textMuted}`}>{product.platform}</span>
          </div>
          <CampaignStatusToggle product={product} isDark={isDark} tokens onChanged={patch => setProduct((p: any) => ({ ...p, ...patch }))}
            badge={{
              className: `flex-shrink-0 flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border ${headerStatus.badge}`,
              hint: headerStatus.hint,
              content: <>{headerStatus.key === 'ativo' ? <PlayCircle size={10} aria-hidden="true" /> : headerStatus.key === 'suspenso' ? <AlertTriangle size={10} aria-hidden="true" /> : <PauseCircle size={10} aria-hidden="true" />} {headerStatus.label}</>,
            }} />
          <button onClick={toggleTheme} aria-label={isDark ? 'Mudar para o tema claro' : 'Mudar para o tema escuro'} className="flex-shrink-0 p-1.5 rounded-lg border border-line bg-surface-1 text-ink-subtle hover:text-ink">
            {isDark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
          </button>
          <button onClick={() => setShowFilterSheet(true)} aria-label="Abrir filtros" aria-expanded={showFilterSheet} className="flex-shrink-0 p-1.5 rounded-lg border border-line bg-surface-1 text-ink-subtle hover:text-ink">
            <SlidersHorizontal size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="p-4 md:p-6">

      <header className="hidden md:flex flex-col xl:flex-row justify-between items-start xl:items-center gap-6 mb-8">
        <div className="flex items-center gap-4 min-w-0">
          <Link href="/products" aria-label="Voltar para Campanhas" className="shrink-0 w-8 h-8 flex items-center justify-center rounded-lg border transition-colors bg-surface-1 border-line text-ink-subtle hover:text-ink hover:bg-surface-2">
            <ArrowLeft size={16} aria-hidden="true" />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-[22px] font-semibold tracking-[-0.4px] text-ink break-words">{product.name}</h1>
              <CampaignStatusToggle product={product} isDark={isDark} tokens onChanged={patch => setProduct((p: any) => ({ ...p, ...patch }))}
                badge={{
                  className: `flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium border ${headerStatus.badge}`,
                  hint: headerStatus.hint,
                  content: <>{headerStatus.key === 'ativo' ? <PlayCircle size={12} aria-hidden="true" /> : headerStatus.key === 'suspenso' ? <AlertTriangle size={12} aria-hidden="true" /> : <PauseCircle size={12} aria-hidden="true" />} {headerStatus.label}</>,
                }} />
            </div>
            <div className={`flex items-center gap-3 text-sm ${textMuted} mt-1`}><span className="flex items-center gap-1"><ExternalLink size={12} aria-hidden="true" /> {product.platform}</span><span>•</span><span className={`font-mono text-xs px-1 rounded flex items-center gap-1 bg-surface-2`}><Hash size={10} aria-hidden="true" /> {product.google_ads_campaign_id || 'N/A'}</span></div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row flex-wrap gap-4 items-stretch sm:items-center w-full xl:w-auto">
          <button onClick={() => setShowManualEntry(true)} className="flex justify-center items-center gap-2 bg-brand hover:bg-brand-hover text-white px-4 py-3 sm:py-2 rounded-xl sm:rounded-lg text-sm sm:text-xs font-medium transition-colors w-full sm:w-auto">
            <FileText size={16} aria-hidden="true" className="sm:w-3.5 sm:h-3.5" /> Lançamento Rápido
          </button>
          {builderLinks && <>
            <Link href={builderLinks.copiar} title="Abre o criador já lendo esta campanha do Google, para usar como modelo de uma nova" className="flex justify-center items-center gap-2 border border-brand bg-brand/15 hover:bg-brand/25 text-brand-text px-4 py-3 sm:py-2 rounded-xl sm:rounded-lg text-sm sm:text-xs font-medium transition-colors w-full sm:w-auto">
              <Copy size={16} aria-hidden="true" className="sm:w-3.5 sm:h-3.5" /> Copiar campanha
            </Link>
            <Link href={builderLinks.duplicar} title="Abre a duplicação já com esta campanha, para copiá-la para a mesma conta ou outras contas" className="flex justify-center items-center gap-2 border border-brand bg-brand/15 hover:bg-brand/25 text-brand-text px-4 py-3 sm:py-2 rounded-xl sm:rounded-lg text-sm sm:text-xs font-medium transition-colors w-full sm:w-auto">
              <CopyPlus size={16} aria-hidden="true" className="sm:w-3.5 sm:h-3.5" /> Duplicar campanha
            </Link>
          </>}

          {/* SELETOR DE DATA */}
          <div className={`flex flex-col sm:flex-row items-stretch sm:items-center p-2 sm:p-1.5 rounded-xl border ${bgCard} w-full sm:w-auto gap-2 sm:gap-0`}>
            <div className="flex items-center justify-between sm:justify-start gap-2 px-2 pb-2 sm:pb-0 sm:border-r border-b sm:border-b-0 border-inherit">
              <div className="flex items-center gap-2 w-full">
                <Calendar size={16} aria-hidden="true" className="text-ink-subtle" />
                <select
                  className={`bg-transparent text-sm font-medium outline-none cursor-pointer text-right sm:text-left flex-1 sm:w-28 ${textHead}`}
                  value={dateRange}
                  onChange={(e) => handlePresetChange(e.target.value)}
                >
                  <option value="today">Hoje</option>
                  <option value="yesterday">Ontem</option>
                  <option value="7d">7 Dias</option>
                  <option value="30d">30 Dias</option>
                  <option value="this_month">Este Mês</option>
                  <option value="last_month">Mês Passado</option>
                  <option value="custom">Personalizado</option>
                </select>
              </div>
            </div>
            <div className="flex items-center justify-between sm:justify-start gap-2 px-2">
              <input
                type="date"
                aria-label="Data inicial"
                className={`bg-transparent flex-1 sm:flex-none sm:w-[110px] text-xs font-mono font-medium outline-none cursor-pointer rounded focus-visible:ring-2 focus-visible:ring-brand ${textHead} dark:[&::-webkit-calendar-picker-indicator]:invert`}
                value={startInput.value}
                onChange={(e) => startInput.onChange(e.target.value)}
              />
              <span className="text-ink-subtle text-xs">até</span>
              <input
                type="date"
                aria-label="Data final"
                className={`bg-transparent flex-1 sm:flex-none sm:w-[110px] text-xs font-mono font-medium outline-none cursor-pointer rounded focus-visible:ring-2 focus-visible:ring-brand ${textHead} dark:[&::-webkit-calendar-picker-indicator]:invert`}
                value={endInput.value}
                onChange={(e) => endInput.onChange(e.target.value)}
              />
            </div>
          </div>

          <div className={`flex flex-col sm:flex-row items-stretch sm:items-center p-2 sm:p-1.5 rounded-lg border gap-4 sm:gap-2 w-full sm:w-auto ${bgCard}`}>
            <div className="flex rounded-md p-1 sm:p-0 bg-surface-2 sm:bg-transparent gap-1 w-full sm:w-auto">
              <button onClick={() => toggleViewCurrency('USD')} aria-pressed={viewCurrency === 'USD'} className={`flex-1 sm:flex-none px-4 py-2 sm:py-1.5 rounded text-sm sm:text-xs font-medium transition-colors ${viewCurrency === 'USD' ? 'bg-surface-3 text-ink' : `${textMuted} hover:text-ink`}`}>USD</button>
              <button onClick={() => toggleViewCurrency('BRL')} aria-pressed={viewCurrency === 'BRL'} className={`flex-1 sm:flex-none px-4 py-2 sm:py-1.5 rounded text-sm sm:text-xs font-medium transition-colors ${viewCurrency === 'BRL' ? 'bg-surface-3 text-ink' : `${textMuted} hover:text-ink`}`}>BRL</button>
              <button onClick={() => toggleViewCurrency('EUR')} aria-pressed={viewCurrency === 'EUR'} className={`flex-1 sm:flex-none px-4 py-2 sm:py-1.5 rounded text-sm sm:text-xs font-medium transition-colors ${viewCurrency === 'EUR' ? 'bg-surface-3 text-ink' : `${textMuted} hover:text-ink`}`}>EUR</button>
            </div>
            <button onClick={toggleTheme} aria-label={isDark ? 'Mudar para o tema claro' : 'Mudar para o tema escuro'} className={`hidden xl:flex w-8 h-8 items-center justify-center rounded-lg ${textMuted} hover:text-ink hover:bg-surface-2`}>{isDark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}</button>
          </div>
        </div>
      </header>

      {/* No celular, os atalhos para o criador ficam logo abaixo do cabeçalho. */}
      {builderLinks && (
        <div className="md:hidden grid grid-cols-2 gap-2 mb-4">
          <Link href={builderLinks.copiar} className="flex justify-center items-center gap-2 border border-brand bg-brand/15 text-brand-text px-3 py-2.5 rounded-xl text-sm font-medium"><Copy size={16} aria-hidden="true" /> Copiar</Link>
          <Link href={builderLinks.duplicar} className="flex justify-center items-center gap-2 border border-brand bg-brand/15 text-brand-text px-3 py-2.5 rounded-xl text-sm font-medium"><CopyPlus size={16} aria-hidden="true" /> Duplicar</Link>
        </div>
      )}

      {/* MOBILE TAB CHIPS */}
      <div className="md:hidden flex overflow-x-auto gap-2 mb-4 pb-1" style={{ scrollbarWidth: 'none' }}>
        {[
          { id: 'ads', label: 'Visão Geral' },
          { id: 'analysis', label: 'Análise' },
          { id: 'ad_groups', label: 'Grupos' },
          { id: 'ad_list', label: 'Anúncios' },
          { id: 'keywords', label: 'Palavras-chave' },
          { id: 'search_terms', label: 'Termos' },
          { id: 'audiences', label: 'Públicos' },
          { id: 'locations', label: 'Locais' },
          { id: 'vturb', label: 'VTurb' },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            aria-pressed={activeTab === tab.id}
            className={`flex-shrink-0 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors border ${activeTab === tab.id ? 'bg-surface-3 border-line-strong text-ink' : 'bg-surface-1 border-line text-ink-subtle'}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className={`hidden md:flex overflow-x-auto gap-0 border-b ${borderCol} mb-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}>
        {[
          { id: 'ads', icon: <BarChart2 size={15} aria-hidden="true" />, label: 'Visão Geral' },
          { id: 'analysis', icon: <ListChecks size={15} aria-hidden="true" />, label: 'Análise' },
          { id: 'ad_groups', icon: <Layers size={15} aria-hidden="true" />, label: 'Grupos de Anúncios' },
          { id: 'ad_list', icon: <Megaphone size={15} aria-hidden="true" />, label: 'Anúncios' },
          { id: 'keywords', icon: <KeyRound size={15} aria-hidden="true" />, label: 'Palavras-chave' },
          { id: 'search_terms', icon: <FileText size={15} aria-hidden="true" />, label: 'Termos de Pesquisa' },
          { id: 'audiences', icon: <BarChart size={15} aria-hidden="true" />, label: 'Públicos' },
          { id: 'locations', icon: <Globe size={15} aria-hidden="true" />, label: 'Locais' },
          { id: 'vturb', icon: <Tv2 size={15} aria-hidden="true" />, label: 'VTurb Analytics' },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            aria-pressed={activeTab === tab.id}
            className={`flex items-center gap-2 px-3 py-2.5 text-sm font-medium border-b-2 -mb-px whitespace-nowrap transition-colors ${activeTab === tab.id
              ? 'border-brand text-ink'
              : `border-transparent ${textMuted} hover:text-ink`
              }`}
          >
            {tab.icon} {tab.label}
          </button>
        ))}
      </div>

      {/* ══════════════════════════ ABA GOOGLE ADS ══════════════════════════ */}
      {activeTab === 'ads' && (<>
        <GoogleControlsBar productId={productId} ui={{ isDark, bgCard, borderCol, textHead, textMuted }} />

        {/* MOBILE KPI CAROUSEL */}
        <div className="md:hidden overflow-x-auto flex gap-3 mb-4 pb-1" style={{ scrollbarWidth: 'none' }}>
          {[
            { label: 'Receita', value: formatMoney(stats.revenue), color: chartColor.revenue, tone: 'text-ink', data: chart.map(c => c.receita) },
            { label: 'Custo Ads', value: formatMoney(stats.cost), color: chartColor.cost, tone: 'text-ink', data: chart.map(c => c.custo) },
            { label: 'Lucro', value: formatMoney(stats.profit), color: stats.profit >= 0 ? chartColor.profit : chartColor.loss, tone: stats.profit >= 0 ? 'text-pos' : 'text-neg', data: chart.map(c => c.lucro) },
            { label: 'ROI', value: `${stats.roi.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`, color: chartColor.roi, tone: stats.roi >= 0 ? 'text-pos' : 'text-neg', data: rows.map(r => r.roi) },
            { label: 'CPA', value: formatMoney(globalCpa), color: chartColor.axis, tone: 'text-ink', data: rows.map(r => r.cpa) },
          ].map((kpi, i) => (
            <div key={i} className={`flex-shrink-0 min-w-[140px] ${bgCard} border rounded-xl p-4`}>
              <p className={`text-xs font-medium ${textMuted} mb-1`}>{kpi.label}</p>
              <p className={`text-base font-semibold tabular-nums whitespace-nowrap ${kpi.tone}`}>{kpi.value}</p>
              <SparklineSVG data={kpi.data} color={kpi.color} />
            </div>
          ))}
        </div>

        <div className="hidden md:grid md:grid-cols-3 xl:grid-cols-5 gap-3 mb-8">
          {[
            { label: 'Receita total', value: formatMoney(stats.revenue), tone: 'text-ink' },
            { label: 'Custo Ads', value: formatMoney(stats.cost), tone: 'text-ink' },
            { label: 'Lucro líquido', value: formatMoney(stats.profit), tone: stats.profit >= 0 ? 'text-pos' : 'text-neg' },
            { label: 'ROI', value: `${stats.roi.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`, tone: stats.roi >= 0 ? 'text-pos' : 'text-neg' },
            { label: 'CPA (custo por conversão)', value: formatMoney(globalCpa), tone: 'text-ink' },
          ].map(k => (
            <div key={k.label} className={`${bgCard} border rounded-xl p-4`}>
              <p className="text-ink-subtle text-xs font-medium mb-1">{k.label}</p>
              <p className={`text-xl xl:text-2xl font-semibold tabular-nums whitespace-nowrap ${k.tone}`}>{k.value}</p>
              {k.label === 'Lucro líquido' && stats.tax > 0 && (
                <p className="text-[11px] text-ink-subtle mt-1" title={googleTaxNote()}>já sem {formatMoney(stats.tax)} de imposto Google</p>
              )}
            </div>
          ))}
        </div>

        <div className={`${bgCard} border rounded-xl p-6 mb-8 h-64`}>
          <ResponsiveContainer width="100%" height="100%">
            <RechartsBarChart data={chart}>
              <CartesianGrid strokeDasharray="3 3" stroke={chartColor.grid} vertical={false} />
              <XAxis dataKey="day" stroke={chartColor.axis} fontSize={11} tickLine={false} axisLine={false} />
              <YAxis stroke={chartColor.axis} fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip cursor={{ fill: chartColor.grid, opacity: 0.4 }} contentStyle={{ backgroundColor: chartColor.tipBg, borderColor: chartColor.tipLine, borderRadius: 8, color: chartColor.tipText, fontSize: 12 }} formatter={(val: any) => formatMoney(val)} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="receita" name="Receita" fill={chartColor.revenue} radius={[4, 4, 0, 0]} maxBarSize={40} />
              <Bar dataKey="custo" name="Custo" fill={chartColor.cost} radius={[4, 4, 0, 0]} maxBarSize={40} />
              <Bar dataKey="lucro" name="Lucro" fill={chartColor.profit} radius={[4, 4, 0, 0]} maxBarSize={40} />
            </RechartsBarChart>
          </ResponsiveContainer>
        </div>

        {/* MOBILE DAY CARDS */}
        <div className="md:hidden space-y-2 mt-4">
          {rows.slice(0, 30).map((row, idx) => {
            const parts = row.date.split('/');
            const dateKey = parts.length === 3 ? `${parts[2]}-${parts[1]}-${parts[0]}` : '';
            const hasNote = !!notes[dateKey];
            return (
              <div key={idx} className={`rounded-xl border overflow-hidden ${bgCard}`}>
                <button
                  className="w-full flex items-center justify-between p-3"
                  onClick={() => setExpandedRow(expandedRow === idx ? null : idx)}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-lg flex flex-col items-center justify-center text-center flex-shrink-0 bg-surface-2`}>
                      <span className={`text-[9px] font-medium ${textMuted}`}>{parts[1]}/{parts[2]?.slice(2)}</span>
                      <span className={`text-base font-semibold leading-none ${textHead}`}>{parts[0]}</span>
                    </div>
                    <div className="text-left">
                      <p className={`text-sm font-semibold ${row.profit >= 0 ? 'text-pos' : 'text-neg'}`}>{formatMoney(row.profit)}</p>
                      <p className={`text-xs ${textMuted}`}>{row.conversions} conv · ROI {Math.round(row.roi).toLocaleString('pt-BR')}%</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {hasNote && <span className="w-2 h-2 rounded-full bg-warn flex-shrink-0" />}
                    <span className={`text-xs ${textMuted}`} style={{ display: 'inline-block', transform: expandedRow === idx ? 'rotate(180deg)' : 'rotate(0deg)' }}>▾</span>
                  </div>
                </button>
                {expandedRow === idx && (
                  <div className={`px-3 pb-3 border-t ${borderCol}`}>
                    <div className="grid grid-cols-2 gap-2 pt-3">
                      <div className={`bg-surface-2 rounded-lg p-2.5`}>
                        <p className={`text-[10px] ${textMuted} mb-0.5`}>Receita</p>
                        <p className="text-sm font-semibold text-brand-text">{formatMoney(row.revenue)}</p>
                      </div>
                      <div className={`bg-surface-2 rounded-lg p-2.5`}>
                        <p className={`text-[10px] ${textMuted} mb-0.5`}>Custo Ads</p>
                        <p className="text-sm font-semibold text-warn">{formatMoney(row.cost)}</p>
                      </div>
                      <div className={`bg-surface-2 rounded-lg p-2.5`}>
                        <p className={`text-[10px] ${textMuted} mb-0.5`}>Cliques</p>
                        <p className={`text-sm font-semibold ${textHead}`}>{(row.clicks || 0).toLocaleString()}</p>
                      </div>
                      <div className={`bg-surface-2 rounded-lg p-2.5`}>
                        <p className={`text-[10px] ${textMuted} mb-0.5`}>CPA</p>
                        <p className="text-sm font-semibold text-brand-text">{formatMoney(row.cpa)}</p>
                      </div>
                    </div>
                    {hasNote && (
                      <div className={`mt-2 p-2 rounded-lg text-xs italic whitespace-pre-line text-warn bg-warn/5`}>
                        {notes[dateKey]}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* DESKTOP TABLE */}
        <div className="hidden md:block">
        <div className={`${bgCard} rounded-xl overflow-hidden shadow-sm border ${borderCol}`}>
          <div className={`p-4 border-b ${borderCol} flex flex-col md:flex-row justify-between items-center gap-4 shrink-0`}>
            <div className="flex items-center gap-3">
              <h3 className={`font-semibold ${textHead}`}>Histórico Detalhado</h3>
              <span className={`text-xs ${textMuted} bg-surface-2 px-2 py-1 rounded border ${borderCol}`}>{rows.length} registros</span>
            </div>
            <div className="flex items-center gap-2">
            <TableControls prefs={overviewPrefs} isDark={isDark} tokens />
            <button onClick={() => setShowColumnModal(true)} className={`flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded transition-colors border text-ink-muted bg-surface-2 hover:bg-surface-3 border-line-strong`}>
              <Columns size={14} aria-hidden="true" /> Personalizar Colunas
            </button>
            </div>
          </div>
          {revisoes && (
            <div className={`px-4 py-2.5 border-b flex items-center gap-2 flex-wrap text-xs ${borderCol} bg-brand/10`}>
              <RefreshCw size={14} aria-hidden="true" className="text-brand-text shrink-0" />
              <span className={'text-brand-text'}>
                <strong>{revisoes.dias}</strong> {revisoes.dias === 1 ? 'dia teve' : 'dias tiveram'} o custo revisado pelo Google no período
                {' — '}
                <strong className={revisoes.delta <= 0 ? 'text-pos' : 'text-neg'}>
                  {revisoes.delta <= 0 ? '' : '+'}{formatMoney(revisoes.delta)}
                </strong>
                {revisoes.cliques !== 0 && <> · {revisoes.cliques > 0 ? '+' : ''}{revisoes.cliques} cliques</>}
              </span>
              <span className={textMuted}>(cliques inválidos cancelados aparecem como devolução)</span>
            </div>
          )}
          <div className="overflow-auto custom-scrollbar flex-1">
            {/* Largura do conteúdo, não da tela: colunas juntas e ajustáveis. */}
            <table className="w-max min-w-0 text-[13px] text-left border-collapse tabular-nums">
              <thead className={`text-xs font-medium ${tone.head} sticky top-0 z-20`}>
                <tr>{shownColumns.map((col, i) => (
                  <Th key={col.key} colKey={col.key} prefs={overviewPrefs}
                    className={`${pad} whitespace-nowrap font-medium border-b ${tone.line} ${tone.headerBg} ${col.key === 'date' || col.key === 'notes' ? 'text-left' : 'text-right'} ${i === 0 ? 'sticky left-0 z-30 text-left' : ''}`}>
                    {col.label}
                  </Th>
                ))}</tr>
              </thead>
              <tbody>

                {/* ── LINHA DE TOTAIS/MÉDIAS ── */}
                {summaryRow && (
                  <tr className="font-semibold border-b-2 bg-surface-2 border-line-strong">
                    {shownColumns.map((col, i) => {
                      if (i === 0) return (
                        <td key={col.key} className={`${pad} sticky left-0 z-[1] text-xs font-semibold bg-surface-2 text-ink`} style={widthStyle(overviewPrefs.widths[col.key])}>
                          Σ Total / Ø Média
                        </td>
                      );
                      const val = summaryRow[col.key];
                      if (val === null || val === undefined) return <td key={col.key} className={`${pad} text-right ${tone.muted}`}>—</td>;
                      const isAvg = AVERAGE_COLS.has(col.key);
                      const isLatest = LATEST_COLS.has(col.key);

                      let textClass = '';
                      if (col.key === 'profit' || col.key === 'roi') textClass = val >= 0 ? tone.pos : tone.neg;
                      else if (col.key === 'revenue') textClass = tone.revenue;
                      else if (col.key === 'cost') textClass = tone.cost;
                      else if (isAvg || isLatest) textClass = tone.text;
                      else textClass = tone.text;

                      let content;
                      if (col.format === 'currency') {
                        content = <span className={textClass}>{formatMoney(val)}</span>;
                      }
                      else if (col.format === 'percentage' || col.format === 'percentage_red' || col.format === 'percentage_share') {
                        const formatted = col.format === 'percentage_share' ? formatShare(val) : formatPercent(val);
                        content = <span className={textClass}>{formatted}</span>;
                      }
                      else if (col.format === 'decimal') {
                        content = <span className={textClass}>{Number(val).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}</span>;
                      }
                      else {
                        const displayVal = typeof val === 'number' ? (Number.isInteger(val) ? val : val.toFixed(0)) : val;
                        content = <span className={textClass}>{displayVal}</span>;
                      }
                      return <td key={col.key} className={`${pad} text-right whitespace-nowrap`} style={widthStyle(overviewPrefs.widths[col.key])}>{content}</td>;
                    })}
                  </tr>
                )}

                {/* ── LINHAS DE DADOS ── */}
                {tableRows.map((row: any, rowIdx: number) => {
                  // Converter data de display (DD/MM/YYYY) de volta para chave (YYYY-MM-DD)
                  const dateParts = row.date.split('/');
                  const dateKey = dateParts.length === 3 ? `${dateParts[2]}-${dateParts[1]}-${dateParts[0]}` : row.id;
                  const hasNote = !!notes[dateKey];
                  const isEditingThisNote = editingNote === dateKey;

                  return (
                    <React.Fragment key={row.id}>
                      <tr className="group">
                        {shownColumns.map(col => {
                          const val = row[col.key];
                          const bg = `${tone.rowBg(rowIdx)} ${tone.rowHover} border-b ${tone.line}`;
                          let content;
                          if (col.key === 'date') return (
                            <td key={col.key} className={`${pad} font-medium sticky left-0 z-[1] ${bg} ${tone.text}`} style={widthStyle(overviewPrefs.widths[col.key])}>
                              <div className="flex items-center gap-2">
                                <span>{val}</span>
                                <button
                                  onClick={() => openNoteByKey(dateKey)}
                                  title={hasNote ? 'Ver/Editar anotação' : 'Adicionar anotação'}
                                  aria-label={`${hasNote ? 'Ver ou editar a anotação' : 'Adicionar anotação'} de ${val}`}
                                  className={`rounded-md p-1 transition-colors ${hasNote
                                    ? 'text-warn bg-warn/10 hover:bg-warn/20'
                                    : `${textMuted} hover:text-brand-text hover:bg-brand/10 opacity-0 group-hover:opacity-100 focus-visible:opacity-100`
                                    }`}
                                >
                                  <NotebookPen size={13} aria-hidden="true" />
                                </button>
                                {hasNote && <span className="w-1.5 h-1.5 rounded-full bg-warn shrink-0" title="Tem anotação" />}
                              </div>
                            </td>
                          );
                          if (col.key === 'notes') return (
                            <td key={col.key} className={`${pad} ${bg} max-w-[200px]`} style={widthStyle(overviewPrefs.widths[col.key])}>
                              {hasNote
                                ? <span role="button" tabIndex={0} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openNoteByKey(dateKey); } }} className={`text-xs italic truncate block max-w-[180px] text-warn/80 cursor-pointer hover:text-warn`} title={notes[dateKey]} onClick={() => openNoteByKey(dateKey)}>{noteSummary(notes[dateKey])}</span>
                                : <button onClick={() => openNoteByKey(dateKey)} className={`text-xs ${textMuted} hover:text-brand-text transition-colors`}>+ nota</button>
                              }
                            </td>
                          );
                          if (col.key === 'campaign_status') content = <span className={`flex items-center justify-end gap-1.5 ${val === 'PAUSED' ? 'text-ink-subtle' : 'text-pos'}`}>{val} {val === 'PAUSED' ? <PauseCircle size={14} aria-hidden="true" /> : <PlayCircle size={14} aria-hidden="true" />}</span>;
                          else if (col.type === 'status') {
                            const st = resolveCampaignStatus(row as any);
                            content = (
                              <span
                                title={st.hint}
                                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-medium whitespace-nowrap ${st.badge}`}
                              >
                                {st.key === 'ativo' ? <PlayCircle size={12} aria-hidden="true" /> : st.key === 'suspenso' ? <AlertTriangle size={12} aria-hidden="true" /> : <PauseCircle size={12} aria-hidden="true" />}
                                {st.label}
                              </span>
                            );
                          }
                          else if (col.type === 'link') content = val ? <a href={val} target="_blank" rel="noopener noreferrer" aria-label="Abrir a página do anúncio" title={val} className="text-brand-text hover:text-brand-text flex justify-end"><LinkIcon size={14} aria-hidden="true" /></a> : '-';
                          else if (col.format === 'currency') {
                            const revisado = col.key === 'cost' && row.revised_at && row.cost_previous != null;
                            const diff = revisado ? Number(row.cost) - Number(row.cost_previous) : 0;
                            content = (
                              <span className={`inline-flex items-center gap-1 ${col.key === 'profit' ? `${val >= 0 ? tone.pos : tone.neg} font-medium` : col.key === 'revenue' ? `${tone.revenue} font-medium` : col.key === 'cost' ? `${tone.cost} font-medium` : tone.text}`}>
                                {formatMoney(val)}
                                {revisado && (
                                  <span
                                    title={`Custo revisado pelo Google: ${formatMoney(Number(row.cost_previous))} → ${formatMoney(Number(row.cost))}${row.clicks_previous != null ? ` · cliques ${row.clicks_previous} → ${row.clicks}` : ''}`}
                                    className={`text-[9px] font-medium px-1 rounded ${diff <= 0 ? 'bg-pos/15 text-pos' : 'bg-neg/15 text-neg'}`}
                                  >
                                    {diff <= 0 ? '↓' : '↑'}
                                  </span>
                                )}
                              </span>
                            );
                          }
                          else if (col.format === 'percentage') content = <span className={col.key === 'roi' ? `${val >= 0 ? tone.pos : tone.neg} font-medium` : tone.text}>{formatPercent(val)}</span>;
                          else if (col.format === 'percentage_share') content = <span className={tone.text}>{formatShare(val)}</span>;
                          else if (col.format === 'percentage_red') content = <span className={val > 50 ? `${tone.neg} font-medium` : tone.text}>{formatPercent(val)}</span>;
                          else if (col.format === 'decimal') content = <span className={val === null || val === undefined ? tone.muted : tone.text}>{val === null || val === undefined ? '—' : Number(val).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}</span>;
                          else content = <span className={col.key === 'conversions' && Number(val) > 0 ? `${tone.pos} font-medium` : tone.text}>{val}</span>;
                          return <td key={col.key} className={`${pad} ${bg} whitespace-nowrap text-right`} style={widthStyle(overviewPrefs.widths[col.key])}>{content}</td>;
                        })}
                      </tr>

                      {/* ── EDITOR INLINE DE NOTA ── */}
                      {isEditingThisNote && (
                        <tr className="bg-warn/5">
                          <td colSpan={shownColumns.length} className="p-0">
                            {/* A célula acompanha a largura TOTAL da tabela, que rola na
                                horizontal. Sem o sticky, a caixa nascia fora da área visível
                                e era preciso rolar para encontrá-la. Presa à esquerda, ela
                                fica sempre à vista, com largura limitada ao viewport. */}
                            <div className="sticky left-0 w-[calc(100vw-2rem)] max-w-3xl px-4 py-3">
                              <div className={`flex flex-col sm:flex-row items-stretch sm:items-start gap-3 p-3 rounded-xl border bg-surface-2 border-warn/30`}>
                                <div className="flex items-start gap-2 flex-1 min-w-0">
                                  <NotebookPen size={16} aria-hidden="true" className="text-warn mt-1 shrink-0" />
                                  <div className="flex-1 min-w-0">
                                    <p className="text-xs font-medium text-warn mb-1">Anotação — {row.date}</p>
                                    <textarea
                                      autoFocus
                                      rows={4}
                                      value={noteText}
                                      onChange={e => setNoteText(e.target.value)}
                                      placeholder="Digite sua anotação para este dia..."
                                      className={`w-full rounded-lg p-2 text-sm leading-relaxed outline-none resize-y min-h-[88px] transition-colors border bg-surface-1 border-line-strong text-ink focus:border-warn placeholder:text-ink-faint`}
                                    />
                                  </div>
                                </div>
                                <div className="flex flex-row sm:flex-col gap-2 shrink-0">
                                  <button onClick={() => saveNote(dateKey)}
                                    className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 bg-brand hover:bg-brand-hover text-white px-3 py-1.5 rounded-lg text-xs font-medium transition-colors">
                                    <Check size={12} aria-hidden="true" /> Salvar
                                  </button>
                                  <button onClick={() => setEditingNote(null)}
                                    className={`flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors bg-surface-2 text-ink-subtle hover:text-ink`}>
                                    <X size={12} aria-hidden="true" /> Fechar
                                  </button>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        </div>{/* end hidden md:block table */}

        <QuickEntryModal
          target={showManualEntry && product ? {
            productId: String(productId),
            productName: product.name,
            accountCurrency: product.currency || 'BRL',
            date: manualEntryDate,
          } : null}
          onClose={() => setShowManualEntry(false)}
          onSaved={fetchData}
          manualDollar={manualDollar}
          isDark={isDark}
        />

        {showColumnModal && (
          <ColumnPicker
            columns={[...ALL_COLUMNS, ...actionDefs]}
            visible={visibleColumns}
            onChange={v => setVisibleColumns(v)}
            onReset={() => setVisibleColumns(undefined)}
            onClose={() => setShowColumnModal(false)}
            custom={customColumns}
            ui={{ isDark, bgCard, borderCol, textHead, textMuted }}
          />
        )}

      </>)}

      {/* ══════════════════════ GRUPOS, ANÚNCIOS E PALAVRAS-CHAVE ══════════════════════ */}
      {/* O que mudou nesta área da campanha e o efeito depois (some quando não há alteração). */}
      {CHANGE_AREAS[activeTab] && (
        <ChangeNotes key={activeTab} productId={productId} areas={CHANGE_AREAS[activeTab]} limit={3} ui={{ isDark, bgCard, borderCol, textHead, textMuted }} />
      )}

      {(activeTab === 'ad_groups' || activeTab === 'ad_list' || activeTab === 'keywords') && (
        <GoogleAdsEntitiesTab
          supabase={supabase}
          productId={productId}
          level={({ ad_groups: 'ad_group', ad_list: 'ad', keywords: 'keyword' } as Record<string, EntityLevel>)[activeTab]}
          startDate={startDate}
          endDate={endDate}
          fx={entityFx}
          tracked={trackedSales}
          formatMoney={formatMoney}
          custom={customColumns}
          channelType={product?.google_channel_type}
          campaignName={product?.google_ads_campaign_name || product?.name || ''}
          campaignBid={{
            strategy: metrics[metrics.length - 1]?.bidding_strategy || null,
            target: Number([...metrics].reverse().find((m: any) => Number(m.target_cpa))?.target_cpa || 0),
          }}
          adGroupFilter={entityAdGroup}
          onAdGroupFilter={setEntityAdGroup}
          onOpenAdGroup={(id, target) => { setEntityAdGroup(id); setActiveTab(target === 'ad' ? 'ad_list' : 'keywords'); }}
          ui={{ isDark, bgCard, borderCol, textHead, textMuted }}
        />
      )}

      {/* ══════════════════════ TERMOS, PÚBLICOS E LOCAIS ══════════════════════ */}
      {(activeTab === 'search_terms' || activeTab === 'audiences' || activeTab === 'locations') && (
        <SegmentTab
          supabase={supabase}
          productId={productId}
          kind={activeTab}
          startDate={startDate}
          endDate={endDate}
          fx={entityFx}
          tracked={trackedSales}
          formatMoney={formatMoney}
          custom={customColumns}
          ui={{ isDark, bgCard, borderCol, textHead, textMuted }}
        />
      )}

      {/* ══════════════════════════ ABA ANÁLISE ══════════════════════════ */}
      {activeTab === 'analysis' && (
        <AnalysisTab productId={productId} ui={{ isDark, bgCard, borderCol, textHead, textMuted }} onOpenVturb={() => setActiveTab('vturb')} />
      )}

      {/* ══════════════════════════ ABA VTURB ══════════════════════════ */}
      {activeTab === 'vturb' && (
        <VturbTab productId={productId} startDate={startDate} endDate={endDate} ui={{ isDark, bgCard, borderCol, textHead, textMuted }} />
      )}

        </div>{/* end p-4 md:p-6 */}
      </main>

      {/* FAB — Lançamento Rápido: redondo e só com o ícone, para não cobrir a lista */}
      <button
        onClick={() => setShowManualEntry(true)}
        aria-label="Lançamento Rápido"
        title="Lançamento Rápido"
        className="md:hidden fixed bottom-24 right-4 z-30 w-12 h-12 flex items-center justify-center bg-brand hover:bg-brand-hover text-white rounded-full shadow-lg transition-colors"
      >
        <FileText size={20} aria-hidden="true" />
      </button>

      {/* BOTTOM NAV */}
      <nav className="fixed bottom-0 inset-x-0 md:hidden z-40 border-t backdrop-blur-md bg-canvas/95 border-line">
        <div className="flex justify-around items-center px-2 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {[
            { href: '/dashboard', icon: <LayoutGrid size={22} aria-hidden="true" />, label: 'Dashboard' },
            { href: '/planning', icon: <Target size={22} aria-hidden="true" />, label: 'Metas' },
            { href: '/products', icon: <Package size={22} aria-hidden="true" />, label: 'Campanhas', active: true },
            { href: '/analise-ia', icon: <Sparkles size={22} aria-hidden="true" />, label: 'Análise IA' },
            { href: '/rastreamento', icon: <Route size={22} aria-hidden="true" />, label: 'Rastreio' },
            { href: '/integration', icon: <Settings size={22} aria-hidden="true" />, label: 'Integração' },
          ].map(item => (
            <Link key={item.href} href={item.href} aria-current={(item as any).active ? 'page' : undefined} className={`flex flex-col items-center gap-1 flex-1 py-1 rounded-lg transition-colors ${(item as any).active ? 'text-brand-text' : 'text-ink-subtle'}`}>
              {item.icon}
              <span className="text-[10px] font-medium">{item.label}</span>
            </Link>
          ))}
        </div>
      </nav>

      {/* FILTER SHEET */}
      {showFilterSheet && (
        <>
          <div className="md:hidden fixed inset-0 bg-black/60 z-40 backdrop-blur-sm" onClick={() => setShowFilterSheet(false)} />
          <div role="dialog" aria-modal="true" aria-labelledby="detail-filter-title" onKeyDown={e => { if (e.key === 'Escape') setShowFilterSheet(false); }}
            className={`md:hidden fixed bottom-0 inset-x-0 z-50 rounded-t-2xl border-t shadow-2xl bg-surface-1 border-line-strong pb-[max(2rem,calc(env(safe-area-inset-bottom)_+_1rem))]`}>
            <div className={`flex items-center justify-between p-4 border-b border-line-strong`}>
              <h3 id="detail-filter-title" className={`font-semibold ${textHead}`}>Filtros</h3>
              <button autoFocus onClick={() => setShowFilterSheet(false)} aria-label="Fechar filtros">
                <X size={20} aria-hidden="true" className={textMuted} />
              </button>
            </div>
            <div className="p-4 space-y-5 overflow-y-auto max-h-[70vh]">
              <div>
                <label className={`text-xs font-medium ${textMuted} block mb-2`}>Período</label>
                <div className="flex flex-wrap gap-2">
                  {(['today', 'yesterday', '7d', 'this_month', '30d', 'last_month'] as const).map(preset => (
                    <button
                      key={preset}
                      onClick={() => handlePresetChange(preset)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${dateRange === preset ? 'bg-surface-3 text-ink' : 'bg-surface-2 text-ink-subtle'}`}
                    >
                      {DATE_PRESET_LABELS[preset]}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="detail-sheet-from" className={`text-xs font-medium ${textMuted} block mb-1`}>De</label>
                  <input id="detail-sheet-from" type="date" className={`w-full border rounded-lg px-3 py-2 text-sm outline-none bg-surface-2 border-line-strong text-ink dark:[&::-webkit-calendar-picker-indicator]:invert`} value={startInput.value} onChange={e => startInput.onChange(e.target.value)} />
                </div>
                <div>
                  <label htmlFor="detail-sheet-to" className={`text-xs font-medium ${textMuted} block mb-1`}>Até</label>
                  <input id="detail-sheet-to" type="date" className={`w-full border rounded-lg px-3 py-2 text-sm outline-none bg-surface-2 border-line-strong text-ink dark:[&::-webkit-calendar-picker-indicator]:invert`} value={endInput.value} onChange={e => endInput.onChange(e.target.value)} />
                </div>
              </div>
              <div>
                <label className={`text-xs font-medium ${textMuted} block mb-2`}>Moeda de Visualização</label>
                <div className="flex gap-2">
                  {['USD', 'BRL', 'EUR'].map(cur => (
                    <button key={cur} onClick={() => toggleViewCurrency(cur)} aria-pressed={viewCurrency === cur} className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${viewCurrency === cur ? 'bg-surface-3 text-ink' : 'bg-surface-2 text-ink-subtle'}`}>{cur}</button>
                  ))}
                </div>
              </div>
              <button onClick={() => setShowFilterSheet(false)} className="w-full bg-brand hover:bg-brand-hover text-white py-3 rounded-xl font-medium">
                Aplicar
              </button>
            </div>
          </div>
        </>
      )}

    </div>
  );
}