"use client";

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plug, RefreshCw, Trash2, CheckCircle2, AlertCircle, Loader2, ShieldCheck, Folder, Clock,
  ChevronRight, ChevronDown, EyeOff, Eye,
} from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';

interface Connection {
  id: string;
  google_email: string;
  status: string;
  last_error: string | null;
  last_discovery_at: string | null;
}

interface Account {
  id: string;
  connection_id: string;
  customer_id: string;
  name: string;
  mcc_name: string | null;
  currency_code: string | null;
  status: string | null;
  sync_enabled: boolean;
  last_sync_at: string | null;
  last_sync_status: string | null;
  last_sync_error: string | null;
  last_sync_summary: any;
  last_reconciled_at?: string | null;
  last_reconcile_status?: string | null;
  last_reconcile_summary?: any;
}

/** Linha da conferência diária com o Google, embaixo de cada conta. */
function reconcileLine(a: Account): { text: string; tone: string } | null {
  if (!a.last_reconciled_at) return null;
  const s = a.last_reconcile_summary || {};
  const when = `Conferido com o Google ${timeAgo(a.last_reconciled_at)}`;
  if (a.last_reconcile_status === 'erro') return { text: `${when} · falhou: ${s.error || 'erro'}`, tone: 'text-neg' };
  if (a.last_reconcile_status === 'sem_acesso') return { text: 'O Google não entrega mais os números desta conta · vale o último valor coletado', tone: 'text-warn' };
  const parts = [when];
  if (a.last_reconcile_status === 'divergente') {
    parts.push(`${s.divergent_days} dia(s) ainda não conferem`);
    if (s.extra?.length) parts.push(`gasto que o Google não tem em ${s.extra.join(', ')}`);
  } else parts.push(`${s.days || 0} dia(s) batendo`);
  if (s.corrected) parts.push(`${s.corrected} correção(ões) com o valor do Google`);
  if (s.created?.length) parts.push(`${s.created.length} campanha(s) trazida(s) (${s.created.join(', ')})`);
  return { text: parts.join(' · '), tone: a.last_reconcile_status === 'divergente' ? 'text-warn' : 'text-brand-text' };
}

async function api(path: string, init: RequestInit = {}) {
  const { data: { session } } = await supabase.auth.getSession();
  const res = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}`, ...(init.headers || {}) },
  });
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok, body };
}

const fmtCustomer = (id: string) => id.replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3');

function timeAgo(ts: string | null) {
  if (!ts) return 'nunca';
  const min = Math.round((Date.now() - new Date(ts).getTime()) / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  return h < 24 ? `há ${h} h` : `há ${Math.round(h / 24)} d`;
}

/**
 * Conexão direta com a Google Ads API: conectar a conta Google, ver as contas
 * encontradas e sincronizar.
 */
export function GoogleAdsApiPanel({ isDark }: { isDark: boolean }) {
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [syncAll, setSyncAll] = useState<{ done: number; total: number } | null>(null);
  const [quota, setQuota] = useState<{ used: number; limit: number } | null>(null);
  // Grupos fechados por padrão: são dezenas de contas, e o que importa no dia a
  // dia é o resumo de cada gerenciador.
  const [openGroups, setOpenGroups] = useState<string[]>([]);
  const [showInactive, setShowInactive] = useState(false);

  const card = 'bg-surface-1 border-line';
  const textHead = 'text-ink';
  const muted = 'text-ink-subtle';
  const rowBorder = 'border-line';
  const btnGhost = 'px-3 py-1.5 rounded-lg text-xs font-medium border border-line bg-surface-1 text-ink-muted hover:text-ink hover:bg-surface-2 transition-colors disabled:opacity-50';

  const load = useCallback(async () => {
    const { ok, body } = await api('/api/google-ads/connections');
    if (!ok) {
      setSetupError(body.error || 'Falha ao carregar');
    } else {
      setSetupError(null);
      setConfigured(body.configured);
      setConnections(body.connections);
      setAccounts(body.accounts);
      setQuota(body.quota || null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    // Volta do Google: mostra o resultado e limpa a URL.
    const params = new URLSearchParams(window.location.search);
    const connected = params.get('gads_connected');
    const error = params.get('gads_error');
    if (connected) setNotice({ kind: 'ok', text: `Conta ${connected} conectada — ${params.get('gads_accounts') || 0} conta(s) de anúncio encontradas.` });
    if (error) setNotice({ kind: 'error', text: error });
    if (connected || error) window.history.replaceState(null, '', '/integration');
  }, [load]);

  const connect = async () => {
    setBusy('connect');
    const { ok, body } = await api('/api/google-ads/oauth/start', { method: 'POST' });
    if (ok && body.url) {
      window.location.href = body.url;
      return;
    }
    setNotice({ kind: 'error', text: body.error || 'Não foi possível iniciar a conexão.' });
    setBusy(null);
  };

  const refreshAccounts = async (id: string) => {
    setBusy(`refresh-${id}`);
    const { ok, body } = await api('/api/google-ads/connections', { method: 'POST', body: JSON.stringify({ id }) });
    setNotice(ok
      ? { kind: 'ok', text: `${body.accounts} conta(s) encontradas.${body.errors?.length ? ' Avisos: ' + body.errors.join(' | ') : ''}` }
      : { kind: 'error', text: body.error });
    await load();
    setBusy(null);
  };

  const disconnect = async (c: Connection) => {
    if (!confirm(`Desconectar ${c.google_email}? A coleta pela API para; os dados já coletados continuam no painel.`)) return;
    setBusy(`del-${c.id}`);
    const { ok, body } = await api(`/api/google-ads/connections?id=${c.id}`, { method: 'DELETE' });
    if (!ok) setNotice({ kind: 'error', text: body.error });
    await load();
    setBusy(null);
  };

  const toggleSync = async (a: Account) => {
    setAccounts(prev => prev.map(x => x.id === a.id ? { ...x, sync_enabled: !a.sync_enabled } : x));
    const { ok, body } = await api('/api/google-ads/accounts', { method: 'PATCH', body: JSON.stringify({ id: a.id, sync_enabled: !a.sync_enabled }) });
    if (!ok) {
      setNotice({ kind: 'error', text: body.error });
      await load();
    }
  };

  const syncOne = async (a: Account) => {
    const { ok, body } = await api('/api/google-ads/sync', { method: 'POST', body: JSON.stringify({ account_id: a.id }) });
    return { ok, body };
  };

  const syncAccount = async (a: Account) => {
    setBusy(`sync-${a.id}`);
    const { ok, body } = await syncOne(a);
    setNotice(ok
      ? { kind: 'ok', text: `${a.name}: ${body.days_written} dia(s) gravados, ${body.days_unchanged} sem mudança${body.errors?.length ? ` — ${body.errors.length} aviso(s)` : ''}.` }
      : { kind: 'error', text: `${a.name}: ${body.error}` });
    await load();
    setBusy(null);
  };

  // Uma conta por requisição: nenhuma chamada estoura o tempo limite do servidor.
  const syncEverything = async () => {
    const list = accounts.filter(a => a.sync_enabled && (a.status || 'ENABLED') === 'ENABLED');
    if (!list.length) {
      setNotice({ kind: 'error', text: 'Nenhuma conta ativa marcada para coleta.' });
      return;
    }
    setSyncAll({ done: 0, total: list.length });
    let fails = 0;
    for (let i = 0; i < list.length; i++) {
      const { ok } = await syncOne(list[i]);
      if (!ok) fails++;
      setSyncAll({ done: i + 1, total: list.length });
    }
    setSyncAll(null);
    setNotice(fails
      ? { kind: 'error', text: `${list.length - fails} conta(s) sincronizadas, ${fails} com erro — veja cada conta abaixo.` }
      : { kind: 'ok', text: `${list.length} conta(s) sincronizadas.` });
    await load();
  };

  const isActive = (a: Account) => (a.status || 'ENABLED') === 'ENABLED';

  /** Contas por gerenciador, com o resumo que aparece no cabeçalho fechado. */
  const groups = useMemo(() => {
    const map = new Map<string, Account[]>();
    for (const a of accounts) {
      const g = a.mcc_name || 'Sem gerenciador';
      if (!map.has(g)) map.set(g, []);
      map.get(g)!.push(a);
    }
    return [...map.entries()].map(([name, list]) => {
      const ativas = list.filter(isActive);
      const coletando = list.filter(a => a.sync_enabled && isActive(a));
      const custoHoje = coletando.reduce((t, a) => t + (Number(a.last_sync_summary?.cost_today) || 0), 0);
      const ultima = coletando
        .map(a => a.last_sync_at)
        .filter(Boolean)
        .sort()
        .pop() as string | undefined;
      const comErro = list.filter(a => a.last_sync_status === 'erro' || a.last_sync_status === 'parcial').length;
      const moeda = ativas[0]?.currency_code || '';
      return { name, list, ativas: ativas.length, coletando: coletando.length, custoHoje, ultima: ultima || null, comErro, moeda };
    }).sort((a, b) => b.ativas - a.ativas || a.name.localeCompare(b.name));
  }, [accounts]);

  const toggleGroup = (name: string) =>
    setOpenGroups(prev => prev.includes(name) ? prev.filter(g => g !== name) : [...prev, name]);

  if (loading) {
    return <div className={`${card} rounded-xl p-6 border flex items-center gap-2 text-sm ${muted}`}><Loader2 size={16} aria-hidden="true" className="animate-spin" /> Carregando conexão com o Google Ads…</div>;
  }

  return (
    <div className={`${card} rounded-xl border overflow-hidden`}>
      <div className={`p-6 border-b ${rowBorder} flex flex-col xl:flex-row xl:items-center justify-between gap-4`}>
        <div>
          <h3 className={`text-base font-semibold flex items-center gap-2 ${textHead}`}>
            <Plug size={18} aria-hidden="true" className="text-brand-text" /> Google Ads API
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-brand/15 text-brand-text">Recomendado</span>
          </h3>
          <p className={`text-sm mt-1 ${muted}`}>
            Conexão direta: atualização de hora em hora (com as revisões de custo do Google), pausar/ativar campanhas pelo painel e sem script para colar.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          {accounts.length > 0 && (
            <button onClick={syncEverything} disabled={!!syncAll || !!busy} className={btnGhost + ' flex items-center gap-1.5'}>
              <RefreshCw size={14} aria-hidden="true" className={syncAll ? 'animate-spin' : ''} />
              {syncAll ? `${syncAll.done}/${syncAll.total}` : 'Sincronizar tudo'}
            </button>
          )}
          <button onClick={connect} disabled={!configured || !!setupError || busy === 'connect'}
            className="px-4 py-2 rounded-lg text-sm font-medium bg-brand hover:bg-brand-hover text-white flex items-center gap-2 disabled:opacity-50">
            {busy === 'connect' ? <Loader2 size={16} aria-hidden="true" className="animate-spin" /> : <Plug size={16} aria-hidden="true" />}
            {connections.length ? 'Conectar outra conta Google' : 'Conectar Google Ads'}
          </button>
        </div>
      </div>

      <div aria-live="polite">
      {notice && (
        <div className={`mx-6 mt-4 p-3 rounded-lg text-sm flex items-start gap-2 ${notice.kind === 'ok' ? 'bg-pos/10 text-pos' : 'bg-neg/10 text-neg'}`}>
          {notice.kind === 'ok' ? <CheckCircle2 size={16} aria-hidden="true" className="mt-0.5 shrink-0" /> : <AlertCircle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />}
          <span className="flex-1 break-words">{notice.text}</span>
          <button onClick={() => setNotice(null)} className="text-xs opacity-70 hover:opacity-100">fechar</button>
        </div>
      )}
      </div>

      {(setupError || !configured) && (
        <div className="mx-6 mt-4 p-3 rounded-lg text-sm bg-warn/10 text-warn flex items-start gap-2">
          <AlertCircle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          <span>{setupError || 'Faltam as credenciais do Google no servidor (GOOGLE_ADS_CLIENT_ID, GOOGLE_ADS_CLIENT_SECRET e GOOGLE_ADS_TOKEN_KEY).'}</span>
        </div>
      )}

      <div className="p-6 space-y-6">
        {quota && connections.length > 0 && (
          <p className={`text-xs ${quota.used >= quota.limit * 0.8 ? 'text-warn' : muted}`}>
            Consultas à API hoje: {quota.used.toLocaleString('pt-BR')} de {quota.limit.toLocaleString('pt-BR')}
            {quota.used >= quota.limit * 0.8 && ' — perto do limite: a coleta automática desacelera até a virada do dia.'}
          </p>
        )}

        {connections.length === 0 && !setupError && (
          <p className={`text-sm ${muted}`}>Nenhuma conta Google conectada. Use o login que tem acesso às suas MCCs — todas as subcontas entram de uma vez.</p>
        )}

        {connections.map(c => (
          <div key={c.id} className={`flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg border ${rowBorder}`}>
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck size={16} aria-hidden="true" className={c.status === 'ok' ? 'text-pos' : 'text-neg'} />
              <span className={`text-sm font-medium truncate ${textHead}`}>{c.google_email}</span>
              {c.status !== 'ok' && <span className="text-xs text-neg font-medium">autorização expirada — reconecte</span>}
            </div>
            <div className="flex gap-2">
              {c.status === 'ok' ? (
                <button onClick={() => refreshAccounts(c.id)} disabled={!!busy} className={btnGhost}>
                  {busy === `refresh-${c.id}` ? 'Buscando…' : 'Atualizar contas'}
                </button>
              ) : (
                // Sem autorização válida, reler as contas só dá erro: abre a tela do Google.
                // Ao escolher o mesmo e-mail, a conexão que já existe é atualizada.
                <button onClick={connect} disabled={!configured || !!setupError || !!busy} aria-label={`Reconectar ${c.google_email}`}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-brand hover:bg-brand-hover text-white disabled:opacity-50">
                  {busy === 'connect' ? 'Abrindo o Google…' : 'Reconectar'}
                </button>
              )}
              <button onClick={() => disconnect(c)} disabled={!!busy} className={`${btnGhost} hover:!text-neg`} title="Desconectar" aria-label={`Desconectar ${c.google_email}`}>
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </div>
            {c.last_error && <p className="w-full text-xs text-warn break-words">{c.last_error}</p>}
          </div>
        ))}

        {accounts.length > 0 && (
          <label className={`flex items-center gap-2 text-xs cursor-pointer ${muted}`}>
            <input type="checkbox" checked={showInactive} onChange={() => setShowInactive(v => !v)} className="accent-brand w-3.5 h-3.5" />
            {showInactive ? <Eye size={13} aria-hidden="true" /> : <EyeOff size={13} aria-hidden="true" />}
            Mostrar contas suspensas e canceladas
          </label>
        )}

        {groups.map(g => {
          const aberto = openGroups.includes(g.name);
          const visiveis = showInactive ? g.list : g.list.filter(isActive);
          return (
            <div key={g.name} className={`rounded-lg border ${rowBorder} overflow-hidden`}>
              <button
                onClick={() => toggleGroup(g.name)}
                aria-expanded={aberto}
                className={`w-full p-3 flex items-center gap-3 text-left transition-colors hover:bg-surface-2`}
              >
                {aberto ? <ChevronDown size={16} aria-hidden="true" className="text-ink-subtle shrink-0" /> : <ChevronRight size={16} aria-hidden="true" className="text-ink-subtle shrink-0" />}
                <Folder size={15} aria-hidden="true" className="text-ink-subtle shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className={`text-sm font-medium truncate ${textHead}`}>{g.name}</p>
                  <p className={`text-[11px] ${muted}`}>
                    {g.ativas} ativa(s) de {g.list.length} · {g.coletando} coletando
                    {g.comErro > 0 && <span className="text-warn"> · {g.comErro} com aviso</span>}
                  </p>
                </div>
                <div className={`text-xs text-right shrink-0 ${muted}`}>
                  {g.coletando > 0 && (
                    <>
                      <p className="flex items-center justify-end gap-1"><Clock size={12} aria-hidden="true" /> {timeAgo(g.ultima)}</p>
                      <p>hoje {g.moeda} {g.custoHoje.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                    </>
                  )}
                </div>
              </button>

              {aberto && (
                <div className={`border-t divide-y ${rowBorder} divide-line`}>
                  {visiveis.length === 0 && (
                    <p className={`p-3 text-xs ${muted}`}>
                      Nenhuma conta ativa aqui. Marque "mostrar contas suspensas e canceladas" para ver as {g.list.length}.
                    </p>
                  )}
                  {visiveis.map(a => {
                    const closed = !isActive(a);
                    const s = a.last_sync_summary;
                    const statusColor = a.last_sync_status === 'ok' ? 'text-pos' : a.last_sync_status === 'parcial' ? 'text-warn' : a.last_sync_status === 'erro' ? 'text-neg' : muted;
                    return (
                      <div key={a.id} className="p-3 flex flex-wrap items-center gap-3">
                        <input type="checkbox" checked={a.sync_enabled} onChange={() => toggleSync(a)}
                          className="accent-brand w-4 h-4 cursor-pointer"
                          title={a.sync_enabled ? 'Coleta ligada' : 'Coleta desligada'} aria-label={`Coletar a conta ${a.name}`} />
                        <div className="flex-1 min-w-[180px]">
                          <p className={`text-sm font-medium ${textHead} ${closed ? 'opacity-60' : ''}`}>
                            {a.name}
                            {closed && <span className="ml-2 text-[11px] font-medium text-neg">{a.status}</span>}
                          </p>
                          <p className={`text-[11px] font-mono ${muted}`}>{fmtCustomer(a.customer_id)} · {a.currency_code || '—'}</p>
                        </div>
                        <div className={`text-xs text-right ${muted}`}>
                          <p className={`flex items-center justify-end gap-1 ${statusColor}`}>
                            <Clock size={12} aria-hidden="true" /> {timeAgo(a.last_sync_at)}{a.last_sync_status ? ` · ${a.last_sync_status}` : ''}
                          </p>
                          {s && typeof s.cost_today === 'number' && (
                            <p>{s.enabled_campaigns} campanha(s) ativa(s) · hoje {a.currency_code} {s.cost_today.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                          )}
                        </div>
                        <button onClick={() => syncAccount(a)} disabled={!!busy || !!syncAll || closed} className={btnGhost} title="Sincronizar agora" aria-label={`Sincronizar ${a.name} agora`}>
                          <RefreshCw size={14} aria-hidden="true" className={busy === `sync-${a.id}` ? 'animate-spin' : ''} />
                        </button>
                        {(() => {
                          const r = reconcileLine(a);
                          return r && !closed ? <p className={`w-full text-[11px] ${r.tone}`}>{r.text}</p> : null;
                        })()}
                        {a.last_sync_error && (
                          <p className={`w-full text-[11px] break-words ${a.last_sync_status === 'erro' ? 'text-neg' : 'text-warn'}`}>{a.last_sync_error}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
