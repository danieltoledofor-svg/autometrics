"use client";

import React, { useEffect, useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { api, cls, ErrorBox, KIND, moneyFn, post, qty, usd, when } from './ui';

/** Tela 4: planejar um teste novo com o que já vendeu (e o que só gastou) no nicho. */

export const CREATOR_HANDOFF = 'autometrics_criador_termos';

export function Plan({ niche, nicheName, currency }: { niche: string; nicheName: string; currency?: string }) {
  const [input, setInput] = useState('');
  const [plans, setPlans] = useState<any[]>([]);
  const [plan, setPlan] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ai, setAi] = useState(true);
  const [sent, setSent] = useState('');

  useEffect(() => {
    setPlan(null); setPlans([]);
    api(`/api/terms?view=plans&niche=${niche}`).then(({ ok, body }) => { if (ok) { setPlans(body.plans || []); setAi(!!body.ai); setPlan(body.plans?.[0] || null); } });
  }, [niche]);

  const make = async () => {
    setBusy(true); setError(''); setSent('');
    const { ok, body } = await post({ action: 'plan', niche, input });
    setBusy(false);
    if (!ok) { setError(body.error || 'A IA não respondeu.'); return; }
    setPlan(body.plan); setPlans(p => [body.plan, ...p].slice(0, 10));
  };

  const toCreator = () => {
    if (!plan) return;
    const c = plan.content;
    const palavras = [
      ...c.comece.map((r: any) => ({ texto: r.term, tipo: 'PHRASE' })),
      ...c.palavras_novas,
    ];
    const negativas = c.evite.map((r: any) => ({ texto: r.term, tipo: 'EXACT' }));
    try { localStorage.setItem(CREATOR_HANDOFF, JSON.stringify({ palavras, negativas, origem: `Termos · ${nicheName}: ${plan.input.slice(0, 80)}` })); } catch { /* sem armazenamento */ }
    setSent(`${palavras.length} palavras-chave e ${negativas.length} negativas vão para o criador de campanhas.`);
    window.location.href = '/criar-campanha';
  };

  const money = moneyFn(plan?.content?.base?.moeda || currency);
  const c = plan?.content;
  return (
    <div className="space-y-4">
      <div className={`${cls.card} p-4`}>
        <label className="grid gap-1.5"><span className={cls.label}>O que você vai testar em {nicheName}?</span>
          <textarea value={input} onChange={e => setInput(e.target.value)} rows={2}
            placeholder="Ex.: produto novo com mecanismo do iogurte bariátrico, mulheres 40+, EUA, página de VSL"
            className="px-3 py-2 rounded-lg bg-surface-1 border border-line-strong text-sm text-ink placeholder:text-ink-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand" />
        </label>
        <div className="flex flex-wrap items-center gap-3 mt-3">
          <button disabled={busy || !ai || input.trim().length < 8} onClick={make} className={`${cls.btn} ${cls.primary}`}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} aria-hidden="true" />} Montar plano
          </button>
          {!ai && <span className="text-[13px] text-warn">A IA não está ligada neste servidor (falta a chave da OpenRouter).</span>}
          <span className={cls.help}>A IA lê os termos dos últimos 90 dias de todas as campanhas do nicho e a última leitura do mercado. Custa cerca de 1 centavo de dólar.</span>
        </div>
        <ErrorBox text={error} />
      </div>

      {plans.length > 1 && (
        <div className="flex flex-wrap gap-1.5 items-center text-[13px]">
          <span className={cls.label}>Planos anteriores:</span>
          {plans.map(p => <button key={p.id} aria-pressed={plan?.id === p.id} onClick={() => setPlan(p)} className={`rounded-md border px-2 py-0.5 max-w-full sm:max-w-[320px] text-left line-clamp-2 ${plan?.id === p.id ? 'bg-surface-3 border-line-strong text-ink' : 'bg-surface-1 border-line text-ink-subtle'}`}>{when(p.created_at)} · {p.input}</button>)}
        </div>
      )}

      {c && (
        <>
          <div className={`${cls.card} p-4`}>
            <div className="flex flex-wrap justify-between gap-2"><h2 className={cls.h2}>{plan.input}</h2><span className={cls.help}>{when(plan.created_at)} · {String(plan.model || '').split('/').pop()} · {usd(plan.cost_usd)} · base: {c.base?.campanhas} campanhas, {c.base?.dias} dias</span></div>
            {c.resumo && <p className="text-[13px] mt-2">{c.resumo}</p>}
          </div>
          <div className="grid gap-3 lg:grid-cols-3">
            <div className={`${cls.card} p-4`}>
              <div className="flex justify-between gap-2"><h3 className={cls.h2}>Comece com</h3><span className={`${cls.tag} bg-pos/10 text-pos`}>venderam no nicho</span></div>
              <TermTable rows={c.comece} money={money} cols={['Vendas', 'Custo/venda']} vals={r => [qty(r.sales), money(r.cpa)]} />
              {c.palavras_novas?.length > 0 && <div className="mt-3"><div className={cls.label}>Palavras novas para testar</div><div className="flex flex-wrap gap-1 mt-1">{c.palavras_novas.map((k: any) => <span key={k.texto} className="rounded border border-line px-1.5 py-0.5 text-[12px] text-ink-muted">{k.tipo === 'EXACT' ? `[${k.texto}]` : `"${k.texto}"`}</span>)}</div></div>}
            </div>
            <div className={`${cls.card} p-4`}>
              <div className="flex justify-between gap-2"><h3 className={cls.h2}>Evite desde o início</h3><span className={`${cls.tag} bg-neg/10 text-neg`}>só gastaram</span></div>
              <TermTable rows={c.evite} money={money} cols={['Campanhas', 'Gasto sem venda']} vals={r => [String(r.campaigns), money(r.cost)]} tone="text-neg" />
              <p className={`${cls.help} mt-2`}>Entram como negativas exatas no criador de campanhas.</p>
            </div>
            <div className={`${cls.card} p-4`}>
              <h3 className={cls.h2}>Ângulos para os anúncios</h3>
              <ul className="mt-2 space-y-2 text-[13px]">{c.angulos.map((a: string) => <li key={a} className="pl-3.5 relative before:absolute before:left-0 before:top-[7px] before:w-1.5 before:h-1.5 before:rounded-sm before:bg-line-strong">{a}</li>)}</ul>
            </div>
          </div>
          <div className={`${cls.card} p-4`}>
            <h3 className={cls.h2}>Estrutura sugerida</h3>
            <div className="grid gap-4 md:grid-cols-3 mt-3 text-[13px]">
              {c.grupos.map((g: any) => <div key={g.nome}><div className={cls.label}>{g.nome}{g.tipo ? ` · ${KIND[g.tipo] || g.tipo}` : ''}</div><div className="text-ink mt-1">{g.o_que_entra}</div><div className={cls.help}>{g.por_que}</div></div>)}
              {c.fora.map((g: any) => <div key={g.nome}><div className={cls.label}>Fora do teste</div><div className="text-ink mt-1">{g.nome}</div><div className={cls.help}>{g.por_que}</div></div>)}
            </div>
            <div className="flex flex-wrap justify-end items-center gap-3 mt-4">
              {sent && <span className={cls.help} aria-live="polite">{sent}</span>}
              <button onClick={toCreator} className={`${cls.btn} ${cls.primary}`}>Levar para o criador de campanhas</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function TermTable({ rows, cols, vals, tone }: { rows: any[]; money: (v: number | null) => string; cols: string[]; vals: (r: any) => string[]; tone?: string }) {
  if (!rows.length) return <p className="text-[13px] text-ink-subtle mt-2">Nenhum termo.</p>;
  return (
    <table className="w-full border-collapse mt-2">
      <thead><tr><th className={cls.th}>Termo</th>{cols.map(c => <th key={c} className={cls.th}>{c}</th>)}</tr></thead>
      <tbody>{rows.map(r => (
        <tr key={r.term}><td className={`${cls.td} !whitespace-normal !h-auto py-2 break-words text-ink`} title={`${r.term} · ${r.area}`}>{r.term}</td>{vals(r).map((v, i) => <td key={i} className={`${cls.td} ${i === 1 ? tone || 'text-pos' : ''}`}>{v}</td>)}</tr>
      ))}</tbody>
    </table>
  );
}
