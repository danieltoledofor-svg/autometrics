"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { fetchAllRows, fetchByProducts } from '@/lib/fetchRows';
import { resolveProductStatus } from '@/lib/campaignStatus';
import { APP_CLOCK, appDay, dayInClock } from '@/lib/tracking/platformClock';
import { NEW_CAMPAIGN, addDays, creationDay, newCampaignAlert, type NewCampaignAlert } from '@/lib/alerts/newCampaignClicks';

/**
 * Campanha nova para analisar: chegou a 30 cliques nos 3 primeiros dias, ou
 * completou 4 dias sem chegar (regra em lib/alerts/newCampaignClicks).
 * Campanha pausada não avisa: já foi tratada.
 *
 * Lê os próprios números, sem depender do período escolhido na Dashboard. O
 * aviso fica na tela até ser marcado como visto.
 */

const SEEN_KEY = 'autometrics_new_campaign_seen';
const REFRESH_MS = 5 * 60 * 1000;
/** Dias de números lidos além da janela, para reconhecer campanha antiga recém-importada. */
const HISTORY_DAYS = 30;

interface Item extends NewCampaignAlert {
  id: string; name: string; account: string; mcc: string; currency: string; status: string;
  clicks: number; cost: number; sales: number;
}

const br = (day: string) => day.slice(5).split('-').reverse().join('/');

async function loadAlerts(userId: string): Promise<Item[] | null> {
  const today = appDay();
  const oldest = addDays(today, -NEW_CAMPAIGN.dropAfterDays);
  const since = oldest > NEW_CAMPAIGN.ruleStart ? oldest : NEW_CAMPAIGN.ruleStart;
  const { data: products, error } = await fetchAllRows(() => supabase
    .from('products')
    .select('id, name, currency, account_name, mcc_name, google_start_date, created_at, google_status, google_status_reasons, status')
    .eq('user_id', userId)
    .or(`google_start_date.gte.${since},and(google_start_date.is.null,created_at.gte.${since})`)
    .order('id'));
  if (error) return null;
  if (!products.length) return [];

  const { data: rows, error: rowsError } = await fetchByProducts(products.map(p => p.id), chunk => supabase
    .from('daily_metrics')
    .select('id, product_id, date, clicks, cost, conversions')
    .in('product_id', chunk)
    .gte('date', addDays(since, -HISTORY_DAYS))
    .order('id'));
  if (rowsError) return null;
  const byProduct = new Map<string, any[]>();
  for (const r of rows) {
    if (!byProduct.has(r.product_id)) byProduct.set(r.product_id, []);
    byProduct.get(r.product_id)!.push(r);
  }

  const out: Item[] = [];
  for (const p of products) {
    const status = resolveProductStatus(p).key;
    if (status === 'pausado') continue;
    const list = byProduct.get(p.id) || [];
    const days = list.map(r => ({ date: String(r.date).slice(0, 10), clicks: Number(r.clicks || 0) }));
    const alert = newCampaignAlert(creationDay(p.google_start_date, dayInClock(APP_CLOCK, new Date(p.created_at)), days), days, today);
    if (!alert) continue;
    const sum = (key: string) => list.reduce((s, r) => s + Number(r[key] || 0), 0);
    out.push({
      ...alert, id: p.id, name: p.name, account: p.account_name || '',
      mcc: p.mcc_name?.trim() ? p.mcc_name : 'Contas Individuais',
      currency: p.currency || 'BRL', status,
      clicks: sum('clicks'), cost: sum('cost'), sales: sum('conversions'),
    });
  }
  return out.sort((a, b) => a.kind.localeCompare(b.kind) || b.createdDay.localeCompare(a.createdDay) || b.clicks - a.clicks);
}

export function NewCampaignAlerts({ userId, selectedMcc }: { userId?: string; selectedMcc: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [seen, setSeen] = useState<string[]>([]);

  useEffect(() => {
    try { const s = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); if (Array.isArray(s)) setSeen(s); } catch { /* sem armazenamento */ }
  }, []);

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    const load = async () => {
      const next = await loadAlerts(userId).catch(() => null);
      if (alive && next) setItems(next);   // falha de leitura mantém o que já está na tela
    };
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => { alive = false; clearInterval(timer); };
  }, [userId]);

  const markSeen = (id: string) => {
    const next = [...seen, id].slice(-500);
    setSeen(next);
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(next)); } catch { /* sem armazenamento */ }
  };

  const open = items.filter(a => !seen.includes(a.id) && (selectedMcc === 'all' || a.mcc === selectedMcc));
  if (!open.length) return null;

  return (
    <div className="rounded-xl border border-neg/30 bg-neg/5 mb-4 overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-2 px-4 pt-3 pb-2 text-neg">
        <AlertTriangle size={15} aria-hidden="true" />
        <span className="text-[13px] font-medium">{open.length === 1 ? 'Campanha nova precisa ser analisada' : `Campanhas novas precisam ser analisadas · ${open.length}`}</span>
      </div>
      {open.map(a => {
        const money = new Intl.NumberFormat(a.currency === 'BRL' ? 'pt-BR' : 'en-US', { style: 'currency', currency: a.currency }).format(a.cost);
        return (
          <div key={a.id} className="flex items-start gap-3 px-4 py-2 border-t border-neg/15">
            <div className="flex-1 min-w-0">
              <div className="text-[11px] font-medium text-neg">
                {a.kind === 'chegou'
                  ? `Chegou a ${NEW_CAMPAIGN.clicks} cliques nos ${NEW_CAMPAIGN.maxAgeDays} primeiros dias`
                  : `Está com ${a.ageDays} dias e não chegou a ${NEW_CAMPAIGN.clicks} cliques nos ${NEW_CAMPAIGN.maxAgeDays} primeiros`}
              </div>
              <Link href={`/products/${a.id}`} target="_blank" rel="noopener noreferrer" className="text-[13px] font-medium break-words text-ink hover:underline">{a.name}</Link>
              <div className="text-xs text-ink-subtle">
                {a.account ? `Conta ${a.account} · ` : ''}Criada em {br(a.createdDay)}{a.reachedDay ? `, chegou a ${NEW_CAMPAIGN.clicks} cliques ${a.reachedDay === a.createdDay ? 'no mesmo dia' : `em ${br(a.reachedDay)}`}` : ''}.
                {' '}Até agora: {a.clicks} {a.clicks === 1 ? 'clique' : 'cliques'}, custo {money}, {a.sales > 0 ? `${String(a.sales).replace('.', ',')} ${a.sales === 1 ? 'venda' : 'vendas'}` : 'nenhuma venda'}.
                {a.status === 'suspenso' ? ' Está suspensa.' : ''}
              </div>
            </div>
            <Link href={`/products/${a.id}`} target="_blank" rel="noopener noreferrer"
              className="shrink-0 px-2.5 py-1 rounded-md text-xs font-medium bg-brand text-white hover:bg-brand-hover transition-colors">
              Analisar
            </Link>
            <button type="button" onClick={() => markSeen(a.id)} className="shrink-0 px-2.5 py-1 rounded-md text-xs font-medium border border-line text-ink-subtle hover:text-ink hover:bg-surface-2 transition-colors">
              Visto
            </button>
          </div>
        );
      })}
    </div>
  );
}
