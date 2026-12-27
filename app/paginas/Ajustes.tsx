"use client";

import React, { useEffect, useState } from 'react';
import { ExternalLink, Loader2, Plug, RefreshCw } from 'lucide-react';
import { api, cls, ErrorBox, post, usd, when, Field, Text, Notice } from './shared';
import { ChaveAssembly } from './Transcricao';
import { Kpi } from '@/app/termos-de-pesquisa/ui';

/** Hostinger (token da API) e o gasto da IA nas páginas, com o saldo do OpenRouter. */
export function Ajustes({ hosting, trackingTag, onChanged }: { hosting: any; trackingTag: string; onChanged: () => void }) {
  const [token, setToken] = useState('');
  const [sites, setSites] = useState<any[] | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [cost, setCost] = useState<any>(null);

  const loadCost = () => api('/api/pages?view=cost').then(({ ok, body }) => { if (ok) setCost(body); });
  const loadSites = () => api('/api/pages?view=sites').then(({ body }) => { setSites(body.sites || []); if (body.error) setError(body.error); });
  useEffect(() => { loadCost(); if (hosting?.connected) loadSites(); }, [hosting?.connected]);

  const connect = async () => {
    setBusy('save'); setError('');
    const { ok, body } = await post({ action: 'hosting_save', token });
    setBusy('');
    if (!ok) { setError(body.error || 'Não foi possível ligar a Hostinger.'); return; }
    setToken(''); setSites(body.sites || []); onChanged();
  };
  const disconnect = async () => {
    if (!confirm('Desligar a Hostinger do Autometrics? As páginas já publicadas continuam no ar.')) return;
    await post({ action: 'hosting_remove' });
    setSites(null); onChanged();
  };

  const b = cost?.balance;
  return (
    <div className="grid gap-4">
      <div className={`${cls.card} p-4 grid gap-4`}>
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className={cls.h2}>Hostinger</h2>
            <p className={cls.help}>Com a Hostinger ligada, cada página sobe direto para uma pasta do domínio que você escolher.</p>
          </div>
          {hosting?.connected && <span className={`${cls.tag} bg-pos/10 text-pos`}>Ligada desde {when(hosting.since)}</span>}
        </div>
        {!hosting?.connected ? (
          <div className="grid gap-3">
            <ol className="list-decimal pl-5 text-[13px] text-ink-muted grid gap-1">
              <li>Abra <a href="https://hpanel.hostinger.com/profile/api" target="_blank" rel="noopener noreferrer" className="text-brand-text underline">hPanel → Perfil → API</a> e crie um token (sem data para vencer, ou com uma data longa).</li>
              <li>Cole o token abaixo. O Autometrics confere se ele abre a sua lista de sites e guarda criptografado.</li>
            </ol>
            <Field label="Token da API da Hostinger"><Text type="password" value={token} onChange={setToken} placeholder="Cole o token aqui" /></Field>
            <button onClick={connect} disabled={busy !== '' || token.trim().length < 20} className={`${cls.btn} ${cls.primary} h-9 w-fit`}>{busy ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Plug size={15} aria-hidden="true" />} Ligar Hostinger</button>
          </div>
        ) : (
          <div className="grid gap-2">
            <div className="flex items-center gap-2">
              <span className="text-[13px] text-ink-muted">{sites === null ? 'Lendo seus sites…' : `${sites.length} ${sites.length === 1 ? 'site' : 'sites'} na hospedagem`}</span>
              <button onClick={loadSites} aria-label="Ler os sites de novo" className={`${cls.btn} ${cls.quiet} w-8 px-0 justify-center`}><RefreshCw size={14} aria-hidden="true" /></button>
              <button onClick={disconnect} className={`${cls.btn} ${cls.quiet} ml-auto hover:text-neg`}>Desligar</button>
            </div>
            {sites && sites.length > 0 && <div className="flex flex-wrap gap-1.5">{sites.map(s => <span key={s.domain} className={`${cls.tag} bg-surface-3 text-ink-muted`}>{s.domain}</span>)}</div>}
          </div>
        )}
        <ErrorBox text={error} />
      </div>

      <ChaveAssembly />

      <div className={`${cls.card} p-4 grid gap-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className={cls.h2}>Custo da IA</h2>
            <p className={cls.help}>Cada página criada ou auditada fica registrada com o custo que o próprio OpenRouter informa.</p>
          </div>
          <div className="flex gap-2">
            <button onClick={loadCost} className={`${cls.btn} ${cls.secondary}`}><RefreshCw size={14} aria-hidden="true" /> Atualizar</button>
            <a href="https://openrouter.ai/settings/credits" target="_blank" rel="noopener noreferrer" className={`${cls.btn} ${cls.secondary}`}>Créditos no OpenRouter <ExternalLink size={13} aria-hidden="true" /></a>
          </div>
        </div>
        {!cost ? <Loader2 size={18} className="animate-spin text-ink-subtle" aria-label="Carregando" /> : <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Kpi label="Páginas: gasto no mês" value={usd(cost.month.cost, 2)} sub={`${cost.month.calls} chamadas${cost.month.errors ? ` · ${cost.month.errors} com erro` : ''}`} />
            <Kpi label="Toda a IA do Autometrics no mês" value={usd(cost.allFunctions, 2)} sub="todas as funções e usuários" />
            <Kpi label="Saldo no OpenRouter" value={b?.credits !== null && b?.credits !== undefined && b?.used !== null ? usd(b.credits - b.used, 2) : '—'} sub={b?.credits !== null && b?.credits !== undefined ? `${usd(b.used, 2)} usados de ${usd(b.credits, 2)} comprados` : 'a chave não mostra o saldo da conta'} />
            <Kpi label="Gasto da chave" value={b?.month !== null && b?.month !== undefined ? usd(b.month, 2) : '—'} sub={b ? `hoje ${usd(b.day, 2)} · 7 dias ${usd(b.week, 2)}${b.keyLimit ? ` · limite ${usd(b.keyLimit, 2)}` : ''}` : ''} />
          </div>
          {b?.keyRemaining !== null && b?.keyRemaining !== undefined && b.keyRemaining < 5 && <Notice tone="warn">Faltam {usd(b.keyRemaining, 2)} no limite da chave do OpenRouter.</Notice>}
          {cost.byModel.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead><tr><th className={cls.th}>IA</th><th className={cls.th}>Chamadas</th><th className={cls.th}>Tokens</th><th className={cls.th}>Custo no mês</th><th className={cls.th}>Média por chamada</th></tr></thead>
                <tbody>
                  {cost.byModel.map((m: any) => (
                    <tr key={m.model}><td className={cls.td}>{m.model}</td><td className={cls.td}>{m.calls}{m.errors ? ` (${m.errors} erro)` : ''}</td><td className={cls.td}>{Math.round(m.tokens).toLocaleString('pt-BR')}</td><td className={cls.td}>{usd(m.cost)}</td><td className={cls.td}>{usd(m.calls ? m.cost / m.calls : 0)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {cost.recent.length > 0 && (
            <details>
              <summary className="text-[13px] text-brand-text cursor-pointer">Últimas chamadas</summary>
              <div className="grid gap-1 mt-2">
                {cost.recent.map((r: any, i: number) => (
                  <div key={i} className="text-xs text-ink-subtle flex flex-wrap gap-x-3">
                    <span>{when(r.created_at)}</span><span className="text-ink-muted">{r.model}</span><span>{usd(r.cost_usd)}</span>
                    {!r.ok && <span className="text-neg truncate max-w-[480px]" title={r.error}>{r.error}</span>}
                  </div>
                ))}
              </div>
            </details>
          )}
        </>}
      </div>

      <div className={`${cls.card} p-4 grid gap-2`}>
        <h2 className={cls.h2}>Script do Autometrics</h2>
        <p className={cls.help}>Entra sozinho em toda página clonada, criada ou salva aqui. Para referência:</p>
        <code className="text-[12px] text-ink-muted bg-surface-2 rounded-lg p-2 break-all">{trackingTag}</code>
      </div>
    </div>
  );
}
