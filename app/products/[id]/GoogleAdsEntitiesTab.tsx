"use client";

import React, { useEffect, useMemo, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Ban, ChevronDown, ChevronRight, ExternalLink } from 'lucide-react';
import { DimensionTable, DimColumn, DimItem } from '@/app/components/metrics/DimensionTable';
import type { Ui } from '@/app/components/metrics/ColumnPicker';
import type { CustomColumnsApi } from '@/app/components/metrics/useCustomColumns';
import type { DayRow } from '@/lib/metrics/dimension';
import { adGroupKey, adKey, groupSales, keywordKey, type TrackedSales } from '@/lib/metrics/itemSales';
import type { PolicyExemption } from '@/lib/googleAds/exemption';
import { useGoogleControls } from './useGoogleControls';
import { CpaCell } from './BidCell';
import { AdForm, AddButton, AssetsBox, ExemptionBox, PageSwapBox, GroupForm, KeywordForm, NegativesBox, ResultLine, RowAction, refusalsOf, useManage, type AdSeed, type ManageGroup, type Refusals, type Result } from './ManageBox';

/**
 * Abas de grupos de anúncios, anúncios e palavras-chave.
 *
 * Os itens vêm de google_ads_entities (como estão hoje no Google) e o
 * desempenho de google_ads_entity_metrics (por dia), somado no período da tela.
 * Os dois são gravados pela coleta da API — o script antigo não traz este nível.
 */

export type EntityLevel = 'ad_group' | 'ad' | 'keyword';

interface Props {
  supabase: SupabaseClient;
  productId: string;
  level: EntityLevel;
  startDate: string;
  endDate: string;
  /** Converte o dinheiro da moeda da conta para a moeda da tela. */
  fx: number;
  /** Vendas ligadas a um clique rastreado; null enquanto não chegam. */
  tracked: TrackedSales | null;
  formatMoney: (v: number) => string;
  custom: CustomColumnsApi;
  channelType?: string | null;
  adGroupFilter: string;
  onAdGroupFilter: (id: string) => void;
  onOpenAdGroup: (id: string, target: 'ad' | 'keyword') => void;
  /** Estratégia e meta atuais da campanha (em lance automático o grupo herda). */
  campaignBid?: { strategy: string | null; target: number };
  ui: Ui;
  /** Nome da campanha: a marcação dele ([BP]…) já vem no campo das sugestões. */
  campaignName?: string;
}

const MANUAL_BIDDING = new Set(['MANUAL_CPC', 'ENHANCED_CPC', 'MANUAL_CPM', 'MANUAL_CPV']);

interface Entity {
  level: EntityLevel;
  entity_id: string;
  ad_group_id: string | null;
  name: string;
  status: string;
  details: any;
}

const STATUS_PT: Record<string, string> = { ENABLED: 'Ativo', PAUSED: 'Pausado', REMOVED: 'Removido' };
const STRENGTH_PT: Record<string, [string, string]> = {
  EXCELLENT: ['Excelente', 'text-pos'],
  GOOD: ['Boa', 'text-pos'],
  AVERAGE: ['Média', 'text-warn'],
  POOR: ['Baixa', 'text-neg'],
  PENDING: ['Pendente', 'text-ink-subtle'],
  NO_ADS: ['Sem anúncios', 'text-ink-subtle'],
};
const APPROVAL_PT: Record<string, [string, string]> = {
  APPROVED: ['Aprovado', 'text-pos'],
  APPROVED_LIMITED: ['Aprovado (limitado)', 'text-warn'],
  AREA_OF_INTEREST_ONLY: ['Aprovado (limitado)', 'text-warn'],
  DISAPPROVED: ['Reprovado', 'text-neg'],
  UNDER_REVIEW: ['Em análise', 'text-ink-subtle'],
  PENDING_REVIEW: ['Em análise', 'text-ink-subtle'],
};
const QUALITY_PT: Record<string, string> = {
  ABOVE_AVERAGE: 'Acima da média',
  AVERAGE: 'Média',
  BELOW_AVERAGE: 'Abaixo da média',
};
const MATCH_PT: Record<string, string> = { EXACT: 'Exata', PHRASE: 'Frase', BROAD: 'Ampla' };
const AD_TYPE_PT: Record<string, string> = {
  RESPONSIVE_SEARCH_AD: 'Pesquisa responsivo',
  RESPONSIVE_DISPLAY_AD: 'Display responsivo',
  EXPANDED_TEXT_AD: 'Texto expandido',
  VIDEO_RESPONSIVE_AD: 'Vídeo responsivo',
  DEMAND_GEN_MULTI_ASSET_AD: 'Geração de demanda',
};

function keywordLabel(text: string, matchType?: string | null) {
  if (matchType === 'EXACT') return `[${text}]`;
  if (matchType === 'PHRASE') return `"${text}"`;
  return text;
}

const TITLES: Record<EntityLevel, string> = {
  ad_group: 'Grupos de anúncios',
  ad: 'Anúncios',
  keyword: 'Palavras-chave',
};

/** Leituras recentes, para trocar de aba sem esperar o banco de novo. */
const cache = new Map<string, { at: number; reload: number; entities: Entity[]; metrics: any[] }>();

async function fetchAll(query: () => any) {
  const out: any[] = [];
  for (let page = 0; ; page++) {
    const { data, error } = await query().range(page * 1000, page * 1000 + 999);
    if (error) throw error;
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export function GoogleAdsEntitiesTab(props: Props) {
  const { supabase, productId, level, startDate, endDate, fx, formatMoney, ui } = props;
  const { isDark, borderCol, textMuted, textHead } = ui;

  const [entities, setEntities] = useState<Entity[]>([]);
  const [metrics, setMetrics] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'active' | 'with_data' | 'all'>('active');
  // Meta de CPA de cada grupo, lida do Google (só para os logins que podem alterar).
  const google = useGoogleControls(productId, level === 'ad_group');
  const symbol = google.currency === 'BRL' ? 'R$' : google.currency === 'EUR' ? '€' : 'US$';
  // Montagem da campanha pelo Autometrics (só para os logins liberados): formulário aberto, linha ocupada e o resultado.
  const manage = useManage(supabase, productId);
  const [form, setForm] = useState<null | { type: 'grupo'; copyFrom?: ManageGroup; rename?: ManageGroup } | { type: 'anuncio'; mode: 'novo' | 'copia' | 'editar'; seed?: AdSeed; adKey?: string } | { type: 'palavra' } | { type: 'negativas' } | { type: 'recursos' } | { type: 'pagina' }>(null);
  const [rowBusy, setRowBusy] = useState('');
  const [rowResult, setRowResult] = useState<Result>(null);
  const [rowRefusal, setRowRefusal] = useState<{ item: DimItem; match: string; refused: Refusals } | null>(null);
  const [reload, setReload] = useState(0);
  useEffect(() => { setForm(null); setRowResult(null); setRowRefusal(null); }, [level]);

  useEffect(() => {
    if (!productId || !startDate || !endDate) return;
    const key = `${productId}|${startDate}|${endDate}`;
    const hit = cache.get(key);
    if (hit && hit.reload === reload && Date.now() - hit.at < 60_000) {
      setEntities(hit.entities); setMetrics(hit.metrics); setLoading(false); setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const loadMetrics = (cols: string) => fetchAll(() => supabase.from('google_ads_entity_metrics')
      .select(cols).eq('product_id', productId).gte('date', startDate).lte('date', endDate).order('id'));
    const base = 'level, entity_id, date, impressions, clicks, cost, conversions, conversions_value';
    Promise.all([
      fetchAll(() => supabase.from('google_ads_entities')
        .select('level, entity_id, ad_group_id, name, status, details')
        .eq('product_id', productId).order('id')),
      // Antes da migration de colunas, google_metrics não existe.
      loadMetrics(`${base}, google_metrics, conversion_actions`)
        .catch(() => loadMetrics(`${base}, google_metrics`))
        .catch(() => loadMetrics(base)),
    ]).then(([ents, mets]) => {
      if (cancelled) return;
      cache.set(key, { at: Date.now(), reload, entities: ents, metrics: mets });
      setEntities(ents); setMetrics(mets); setError(null);
    }).catch((e: any) => {
      if (!cancelled) setError(e?.message || 'Erro ao carregar');
    }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [supabase, productId, startDate, endDate, reload]);

  const adGroups = useMemo(
    () => entities.filter(e => e.level === 'ad_group').sort((a, b) => a.name.localeCompare(b.name)),
    [entities],
  );
  const adGroupName = useMemo(() => new Map(adGroups.map(g => [g.entity_id, g.name])), [adGroups]);

  const dayRows: DayRow[] = useMemo(() => metrics
    .filter(m => m.level === level)
    .map(m => ({
      key: m.entity_id, date: m.date,
      impressions: m.impressions, clicks: m.clicks, cost: m.cost,
      conversions: m.conversions, conversions_value: m.conversions_value,
      google_metrics: m.google_metrics,
      conversion_actions: m.conversion_actions,
    })), [metrics, level]);

  const withData = useMemo(() => new Set(dayRows.filter(d => Number(d.impressions) > 0).map(d => d.key)), [dayRows]);

  const items: DimItem[] = useMemo(() => entities
    .filter(e => e.level === level)
    .filter(e => !props.adGroupFilter || level === 'ad_group' || e.ad_group_id === props.adGroupFilter)
    .filter(e => statusFilter === 'all' || (statusFilter === 'active' ? e.status === 'ENABLED' : withData.has(e.entity_id)))
    .map(e => ({
      ...e,
      key: e.entity_id,
      searchText: (e.details?.headlines || []).map((h: any) => h.text).join(' '),
    })), [entities, level, props.adGroupFilter, statusFilter, withData]);

  // Venda inteira no item do clique; sem o dado, fica só no total da campanha.
  const sales = useMemo(() => {
    if (!props.tracked) return null;
    const own = entities.filter(e => e.level === level);
    const keyOf = level === 'ad_group' ? adGroupKey : level === 'ad' ? adKey(own) : keywordKey(own);
    return groupSales(props.tracked.events, keyOf, props.tracked.untracked);
  }, [props.tracked, entities, level]);

  const statusBadge = (status: string) => (
    <span className={`inline-flex items-center gap-1.5 text-xs ${status === 'ENABLED' ? 'text-pos' : status === 'PAUSED' ? 'text-warn' : textMuted}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${status === 'ENABLED' ? 'bg-pos' : status === 'PAUSED' ? 'bg-warn' : 'bg-ink-faint'}`} />
      {STATUS_PT[status] || status}
    </span>
  );

  const dims: DimColumn[] = [];
  if (level !== 'ad_group') dims.push({
    key: 'ad_group', label: 'Grupo',
    value: i => adGroupName.get(i.ad_group_id) || '',
    render: i => <span className={`text-xs ${textMuted} block max-w-[160px] truncate`} title={adGroupName.get(i.ad_group_id) || ''}>{adGroupName.get(i.ad_group_id) || '—'}</span>,
  });
  dims.push({ key: 'status', label: 'Status', value: i => STATUS_PT[i.status] || i.status, render: i => statusBadge(i.status) });
  if (level === 'ad_group') dims.push({
    key: 'bid', label: 'Lance / meta', align: 'right',
    render: i => {
      const d = i.details || {};
      // Lance automático da campanha: o CPC do grupo é resíduo e não vale.
      const cb = props.campaignBid;
      const inherited = cb?.strategy && !MANUAL_BIDDING.has(cb.strategy) ? (() => {
        const isRoas = /ROAS|VALUE/.test(cb.strategy!);
        return <span className="text-xs" title="Herdado da campanha">
          {cb.target ? (isRoas ? `ROAS ${(cb.target * 100).toFixed(0)}%` : `CPA ${formatMoney(cb.target * fx)}`) : 'Automático'}
          <span className={`ml-1 ${textMuted}`}>(campanha)</span>
        </span>;
      })() : null;
      const control = google.allowed ? google.controls.find(c => c.kind === 'meta_cpa_grupo' && c.key === i.entity_id) : undefined;
      if (control?.editable) {
        return <CpaCell control={control} symbol={symbol} inherited={inherited || 'Automático'} isDark={isDark}
          onChange={value => google.change({ kind: 'meta_cpa_grupo', key: control.key, value })} />;
      }
      if (d.target_cpa) return <span className="text-xs">CPA {formatMoney(d.target_cpa * fx)}</span>;
      if (d.target_roas) return <span className="text-xs">ROAS {(d.target_roas * 100).toFixed(0)}%</span>;
      if (inherited) return inherited;
      return <span className="text-xs">{d.cpc_bid ? `CPC ${formatMoney(d.cpc_bid * fx)}` : '—'}</span>;
    },
  });
  if (level === 'ad') {
    dims.push({
      key: 'strength', label: 'Força', value: i => STRENGTH_PT[i.details?.ad_strength]?.[0] || '',
      render: i => <span className={`text-xs ${STRENGTH_PT[i.details?.ad_strength]?.[1] || textMuted}`}>{STRENGTH_PT[i.details?.ad_strength]?.[0] || '—'}</span>,
    });
    dims.push({
      key: 'approval', label: 'Aprovação', value: i => APPROVAL_PT[i.details?.approval]?.[0] || '',
      render: i => <span className={`text-xs ${APPROVAL_PT[i.details?.approval]?.[1] || textMuted}`}>{APPROVAL_PT[i.details?.approval]?.[0] || '—'}</span>,
    });
  }
  if (level === 'keyword') {
    dims.push({
      key: 'match', label: 'Correspondência', value: i => MATCH_PT[i.details?.match_type] || '',
      render: i => <span className={`text-xs ${textMuted}`}>{MATCH_PT[i.details?.match_type] || '—'}</span>,
    });
    dims.push({
      key: 'quality', label: 'Qualidade', align: 'right', value: i => i.details?.quality_score ?? null,
      render: i => {
        const d = i.details || {};
        return (
          <span title={[
            `CTR esperada: ${QUALITY_PT[d.expected_ctr] || '—'}`,
            `Relevância do anúncio: ${QUALITY_PT[d.creative_quality] || '—'}`,
            `Experiência na página: ${QUALITY_PT[d.landing_page_quality] || '—'}`,
          ].join('\n')}>
            {d.quality_score
              ? <span className={`font-medium ${d.quality_score >= 7 ? 'text-pos' : d.quality_score >= 5 ? 'text-warn' : 'text-neg'}`}>{d.quality_score}/10</span>
              : <span className={textMuted}>—</span>}
          </span>
        );
      },
    });
    dims.push({
      key: 'max_cpc', label: 'CPC máx.', align: 'right',
      value: i => (i.details?.cpc_bid || i.details?.effective_cpc_bid || 0) * fx || null,
      render: i => {
        const v = i.details?.cpc_bid || i.details?.effective_cpc_bid;
        return <span className={`text-xs ${textMuted}`}>{v ? formatMoney(v * fx) : '—'}</span>;
      },
    });
  }

  // Ações de cada linha: pausar ou reativar, e duplicar grupo e anúncio. O Google confere antes de valer.
  const NOUN: Record<EntityLevel, [string, string, string]> = { ad_group: ['grupo', 'grupo_status', 'group_id'], ad: ['anúncio', 'anuncio_status', 'ad'], keyword: ['palavra-chave', 'palavra_status', 'keyword'] };
  const toggleStatus = async (i: DimItem) => {
    const pause = i.status === 'ENABLED', [noun, action, field] = NOUN[level];
    const label = level === 'keyword' ? keywordLabel(i.name, i.details?.match_type) : level === 'ad' ? (i.details?.headlines?.[0]?.text || i.name) : i.name;
    if (!window.confirm(`${pause ? 'Pausar' : 'Reativar'} ${noun === 'palavra-chave' ? 'a' : 'o'} ${noun} "${label}" no Google Ads?`)) return;
    setRowBusy(i.entity_id); setRowResult(null); setRowRefusal(null);
    const r = await manage.send(action, { [field]: i.entity_id, status: pause ? 'PAUSED' : 'ENABLED' });
    setRowBusy('');
    setRowResult({ ok: r.ok, text: r.ok ? `${pause ? 'Pausado' : 'Reativado'}: ${r.text}.` : r.text });
    if (r.ok) { setEntities(list => list.map(e => (e.level === level && e.entity_id === i.entity_id ? { ...e, status: pause ? 'PAUSED' : 'ENABLED' } : e))); if (level === 'ad_group') manage.loadGroups(); cache.clear(); }
  };
  // Exata, frase ou ampla: o Google cria a palavra com o tipo novo e retira a antiga, num pedido só.
  const MATCH_PT: Record<string, string> = { EXACT: 'exata', PHRASE: 'frase', BROAD: 'ampla' };
  const changeMatch = async (i: DimItem, match: string, excecoes: PolicyExemption[] = []) => {
    const from = i.details?.match_type;
    if (!match || match === from) return;
    if (!excecoes.length && !window.confirm(`Trocar "${keywordLabel(i.name, from)}" para ${keywordLabel(i.name, match)} (${MATCH_PT[match]})?\n\nO Google não deixa mudar o tipo de uma palavra que já existe: entra a palavra com o tipo novo (mesmo grupo, mesma situação e mesmo lance) e a antiga é retirada. Os números da nova começam do zero; os da antiga continuam no histórico.`)) return;
    setRowBusy(i.entity_id); setRowResult(null);
    const r = await manage.send('palavra_tipo', { keyword: i.entity_id, match, excecoes });
    setRowBusy('');
    const refused = refusalsOf(r.body, excecoes);
    setRowRefusal(refused ? { item: i, match, refused } : null);
    setRowResult({ ok: r.ok, text: r.ok ? `Tipo trocado: ${r.text}.` : r.text });
    if (r.ok) done();
  };
  const groupOf = (id: string): ManageGroup => manage.groups.find(g => g.id === id) || { id, nome: adGroupName.get(id) || `Grupo ${id}`, status: 'ENABLED', meta_cpa: null };
  const seedOf = (i: DimItem): AdSeed => ({
    titulos: (i.details?.headlines || []).map((h: any) => String(h.text || '')), descricoes: (i.details?.descriptions || []).map((h: any) => String(h.text || '')),
    url: String(i.details?.final_url || ''), caminho1: String(i.details?.path1 || ''), caminho2: String(i.details?.path2 || ''), group_id: String(i.ad_group_id || ''),
  });
  if (manage.allowed) dims.push({
    key: 'acoes', label: 'Ações',
    render: i => i.status === 'REMOVED' ? <span className={`text-xs ${textMuted}`}>—</span> : (
      <span className="inline-flex gap-3">
        {level === 'ad_group' && <RowAction label="Renomear" onClick={() => setForm({ type: 'grupo', rename: groupOf(i.entity_id) })} />}
        {level === 'ad_group' && <RowAction label="Duplicar" onClick={() => setForm({ type: 'grupo', copyFrom: groupOf(i.entity_id) })} />}
        {level === 'ad' && i.details?.type === 'RESPONSIVE_SEARCH_AD' && <RowAction label="Editar" onClick={() => setForm({ type: 'anuncio', mode: 'editar', seed: seedOf(i), adKey: i.entity_id })} />}
        {level === 'ad' && i.details?.type === 'RESPONSIVE_SEARCH_AD' && <RowAction label="Duplicar" onClick={() => setForm({ type: 'anuncio', mode: 'copia', seed: seedOf(i), adKey: i.entity_id })} />}
        {level === 'keyword' && (
          <select value="" onChange={e => changeMatch(i, e.target.value)} disabled={rowBusy === i.entity_id} aria-label={`Trocar o tipo de correspondência de ${i.name}`}
            title="Trocar para exata, frase ou ampla"
            className="text-xs font-semibold text-brand-text bg-transparent border-0 p-0 cursor-pointer hover:underline disabled:opacity-40">
            <option value="">Trocar tipo</option>
            {(['EXACT', 'PHRASE', 'BROAD'] as const).filter(m => m !== i.details?.match_type).map(m => <option key={m} value={m}>Para {MATCH_PT[m]}: {keywordLabel(i.name, m)}</option>)}
          </select>
        )}
        <RowAction label={i.status === 'ENABLED' ? 'Pausar' : 'Reativar'} busy={rowBusy === i.entity_id} onClick={() => toggleStatus(i)} danger={i.status === 'ENABLED'} />
      </span>
    ),
  });
  const done = () => { cache.clear(); setReload(n => n + 1); };
  // Anúncio novo do zero já vem com a página e os caminhos de um anúncio do grupo escolhido na tela.
  const blankAd = (): AdSeed | undefined => {
    const base = entities.find(e => e.level === 'ad' && e.status !== 'REMOVED' && (!props.adGroupFilter || e.ad_group_id === props.adGroupFilter));
    return base ? { ...seedOf(base as any), titulos: [], descricoes: [], group_id: props.adGroupFilter || String(base.ad_group_id || '') } : undefined;
  };

  const renderName = (i: DimItem, open: boolean, toggle: () => void) => {
    const d = i.details || {};
    if (level === 'ad_group') return (
      <div>
        <div className="font-medium">{i.name}</div>
        <div className="flex gap-3 mt-1 text-xs">
          <button onClick={() => props.onOpenAdGroup(i.entity_id, 'ad')} className="text-brand-text hover:underline">Anúncios</button>
          <button onClick={() => props.onOpenAdGroup(i.entity_id, 'keyword')} className="text-brand-text hover:underline">Palavras-chave</button>
        </div>
      </div>
    );
    if (level === 'keyword') return <span className="font-medium font-mono text-[13px]">{keywordLabel(i.name, d.match_type)}</span>;
    return (
      <button onClick={toggle} className="text-left w-full">
        <div className="flex items-start gap-1.5">
          {open ? <ChevronDown size={14} className="mt-0.5 flex-shrink-0" /> : <ChevronRight size={14} className="mt-0.5 flex-shrink-0" />}
          <div className="min-w-0">
            <div className="font-medium text-brand-text truncate">
              {(d.headlines || []).slice(0, 3).map((h: any) => h.text).join(' | ') || i.name}
            </div>
            {d.descriptions?.[0]?.text && <div className={`text-xs ${textMuted} truncate`}>{d.descriptions[0].text}</div>}
            <div className={`text-[11px] ${textMuted} mt-0.5`}>{AD_TYPE_PT[d.type] || d.type}</div>
          </div>
        </div>
      </button>
    );
  };

  const expandRender = (i: DimItem) => {
    const d = i.details || {};
    return (
      <div className="grid md:grid-cols-2 gap-6 text-sm">
        <div>
          <div className={`text-xs font-medium ${textMuted} mb-2`}>Títulos ({(d.headlines || []).length})</div>
          <ul className="space-y-1">
            {(d.headlines || []).map((h: any, idx: number) => (
              <li key={idx} className={textHead}>
                {h.text}
                {h.pin && <span className={`ml-2 text-[10px] ${textMuted}`}>fixado {String(h.pin).replace('HEADLINE_', 'na posição ')}</span>}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <div className={`text-xs font-medium ${textMuted} mb-2`}>Descrições ({(d.descriptions || []).length})</div>
          <ul className="space-y-1">
            {(d.descriptions || []).map((h: any, idx: number) => (
              <li key={idx} className={textHead}>
                {h.text}
                {h.pin && <span className={`ml-2 text-[10px] ${textMuted}`}>fixada {String(h.pin).replace('DESCRIPTION_', 'na posição ')}</span>}
              </li>
            ))}
          </ul>
          {d.final_url && (
            <a href={d.final_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 mt-4 text-xs text-brand-text hover:underline break-all">
              <ExternalLink size={12} /> {d.final_url}{d.path1 ? ` (/${d.path1}${d.path2 ? `/${d.path2}` : ''})` : ''}
            </a>
          )}
        </div>
      </div>
    );
  };

  const selectCls = `text-sm rounded-lg px-3 py-1.5 border ${borderCol} bg-surface-2 text-ink`;
  const hasAny = entities.some(e => e.level === level);
  const isPmax = props.channelType === 'PERFORMANCE_MAX';

  let empty: string | null = null;
  if (error) empty = /google_ads_entit/.test(error)
    ? 'As tabelas deste recurso ainda não existem. Rode migration_google_ads_estrutura.sql no Supabase.'
    : `Erro ao carregar: ${error}`;
  else if (!loading && !hasAny) empty = isPmax
    ? 'Campanhas Performance Max não têm grupos de anúncios nem palavras-chave: o Google organiza em grupos de recursos.'
    : 'Nada coletado ainda. Este nível vem pela conexão com a API (Integração → Google Ads) e chega na próxima coleta completa, em até uma hora.';

  return (
    <div className="space-y-4">
    {manage.allowed && form?.type === 'grupo' && <GroupForm key={`${form.copyFrom?.id || ''}${form.rename?.id || ''}`} manage={manage} ui={ui} productId={productId} campaignName={props.campaignName} copyFrom={form.copyFrom} rename={form.rename} onClose={() => setForm(null)} onDone={done} />}
    {manage.allowed && form?.type === 'anuncio' && <AdForm key={`${form.mode}${form.adKey || ''}`} manage={manage} ui={ui} productId={productId} campaignName={props.campaignName} mode={form.mode} seed={form.seed} adKey={form.adKey} onClose={() => setForm(null)} onDone={done} />}
    {manage.allowed && form?.type === 'recursos' && <AssetsBox manage={manage} ui={ui} productId={productId} campaignName={props.campaignName} defaultUrl={blankAd()?.url || ''} onClose={() => setForm(null)} />}
    {manage.allowed && form?.type === 'pagina' && <PageSwapBox manage={manage} ui={ui} productId={productId} onClose={() => setForm(null)} onDone={done} />}
    {manage.allowed && form?.type === 'palavra' && <KeywordForm manage={manage} ui={ui} productId={productId} groupId={props.adGroupFilter || undefined} onClose={() => setForm(null)} onDone={done} />}
    {manage.allowed && form?.type === 'negativas' && <NegativesBox manage={manage} ui={ui} productId={productId} groupId={props.adGroupFilter || undefined} onClose={() => setForm(null)} />}
    <ResultLine result={rowResult} />
    {rowRefusal && <ExemptionBox refusals={rowRefusal.refused} busy={!!rowBusy} onAsk={all => changeMatch(rowRefusal.item, rowRefusal.match, all)} ui={ui} />}
    <DimensionTable
      tableId={level}
      title={TITLES[level]}
      nameLabel={level === 'ad_group' ? 'Grupo' : level === 'ad' ? 'Anúncio' : 'Palavra-chave'}
      items={items}
      dayRows={dayRows}
      fx={fx}
      sales={sales}
      formatMoney={formatMoney}
      custom={props.custom}
      ui={ui}
      dimensionColumns={dims}
      renderName={renderName}
      expandRender={level === 'ad' ? expandRender : undefined}
      rowClassName={i => (i.status === 'REMOVED' ? 'opacity-60' : '')}
      loading={loading}
      empty={empty}
      footnote="Conversões (Google) são as que o Google mede. Vendas, receita, lucro e CPA real são exatos: só a venda ligada a um clique rastreado, inteira, no item que o clique informou."
      toolbar={<>
        {manage.allowed && !isPmax && level === 'ad_group' && <AddButton label="Novo grupo" ui={ui} onClick={() => setForm({ type: 'grupo' })} />}
        {manage.allowed && !isPmax && level === 'ad' && <AddButton label="Novo anúncio" ui={ui} onClick={() => setForm({ type: 'anuncio', mode: 'novo', seed: blankAd() })} />}
        {manage.allowed && !isPmax && level === 'ad' && <button onClick={() => setForm({ type: 'recursos' })} className={`text-sm rounded-lg px-3 py-1.5 border ${borderCol} bg-surface-2 text-ink hover:border-brand`}>Sitelinks e frases</button>}
        {manage.allowed && !isPmax && level === 'ad' && <button onClick={() => setForm({ type: 'pagina' })} className="text-sm font-medium rounded-lg px-3 py-1.5 border border-brand text-brand-text bg-surface-2 hover:bg-brand hover:text-white">Trocar página</button>}
        {manage.allowed && !isPmax && level === 'keyword' && <AddButton label="Palavra-chave" ui={ui} onClick={() => setForm({ type: 'palavra' })} />}
        {manage.allowed && !isPmax && level === 'keyword' && <button onClick={() => setForm({ type: 'negativas' })} className="text-sm font-medium rounded-lg px-3 py-1.5 border border-brand text-brand-text bg-surface-2 hover:bg-brand hover:text-white inline-flex items-center gap-1.5"><Ban size={13} aria-hidden="true" /> Palavras negativas</button>}
        {level !== 'ad_group' && adGroups.length > 0 && (
          <select value={props.adGroupFilter} onChange={e => props.onAdGroupFilter(e.target.value)} className={`${selectCls} max-w-[240px]`}>
            <option value="">Todos os grupos</option>
            {adGroups.map(g => <option key={g.entity_id} value={g.entity_id}>{g.name}{g.status !== 'ENABLED' ? ` (${(STATUS_PT[g.status] || g.status).toLowerCase()})` : ''}</option>)}
          </select>
        )}
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value as any)} className={selectCls}>
          <option value="active">Só ativos</option>
          <option value="with_data">Com impressões no período</option>
          <option value="all">Todos, inclusive pausados e removidos</option>
        </select>
      </>}
    />
    </div>
  );
}
