"use client";

import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { api, cls, DataTable, ErrorBox, int, post, Seg } from './ui';

const GROUP_PT: Record<string, string> = { nutra: 'Nutra', ecom: 'E-com' };

/** Nichos (marcações e palavras) e as áreas de cada um: criar, editar, esconder. */

export function Settings({ niche, group, onChanged }: { niche: string; group: string; onChanged: () => void }) {
  const [data, setData] = useState<any>(null);
  const [areas, setAreas] = useState<any[]>([]);
  const [edit, setEdit] = useState<any>(null);
  const [areaEdit, setAreaEdit] = useState<any>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showCamps, setShowCamps] = useState('');

  const load = useCallback(async () => {
    const [n, o] = await Promise.all([api('/api/terms?view=niches'), niche ? api(`/api/terms?view=overview&niche=${niche}&days=30&families=1`) : Promise.resolve({ ok: true, body: {} } as any)]);
    if (!n.ok) { setError(n.body.error || 'Não foi possível carregar.'); return; }
    setData(n.body); setAreas(o.body?.areas || []);
  }, [niche]);
  useEffect(() => { load(); }, [load]);

  const save = async (body: any, after: () => void) => {
    setBusy(true); setError('');
    const { ok, body: res } = await post(body);
    setBusy(false);
    if (!ok) { setError(res.error || 'Não foi possível salvar.'); return; }
    after(); load(); onChanged();
  };

  if (!data) return error ? <ErrorBox text={error} /> : <div className="flex items-center gap-2 text-sm text-ink-subtle py-10"><Loader2 size={16} className="animate-spin" /> Carregando…</div>;
  const current = data.niches.find((n: any) => n.id === niche);

  return (
    <div className="space-y-6">
      <ErrorBox text={error} />
      <section>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div><h2 className={cls.h2}>Nichos</h2><p className={cls.help}>A campanha entra no nicho pela marcação no nome; sem marcação, pelos termos que mais trazem clique. {data.without > 0 ? `${int(data.without)} campanhas não caíram em nenhum nicho.` : ''}</p></div>
          <button onClick={() => setEdit({ name: '', tags: '', words: '', category: group })} className={`${cls.btn} ${cls.primary}`}>Novo nicho</button>
        </div>
        {!data.groups_ready && <p className="mb-2 rounded-lg border border-warn/30 bg-warn/5 px-3 py-2 text-[13px] text-ink-muted">Para separar os nichos em Nutra e E-com, rode o arquivo <code className="text-ink">migration_termos_grupos.sql</code> no SQL Editor do Supabase. Até lá, todos ficam em Nutra.</p>}
        {edit && <NicheForm edit={edit} setEdit={setEdit} busy={busy} groupsReady={!!data.groups_ready} onSave={() => save({ action: 'niche_save', ...edit }, () => setEdit(null))} />}
        <div className="space-y-4">
          {['nutra', 'ecom'].map(g => {
            const list = data.niches.filter((n: any) => (n.category || 'nutra') === g);
            return (
              <div key={g}>
                <h3 className="text-[13px] font-semibold text-ink mb-1.5">{GROUP_PT[g]} <span className="font-normal text-ink-subtle">· {list.length} {list.length === 1 ? 'nicho' : 'nichos'}</span></h3>
                <div className={`${cls.card} overflow-hidden`}>
                  <DataTable label={`Nichos de ${GROUP_PT[g]}`} rows={list} rowKey={(n: any) => n.id} empty="Nenhum nicho neste grupo. Crie um em “Novo nicho”." cols={[
                    { key: 'name', label: 'Nicho', text: true, main: true, min: '160px', cell: (n: any) => <span className={n.hidden ? 'opacity-50' : ''}><span className="text-ink font-medium">{n.name}</span>{n.hidden ? <span className="text-ink-subtle"> (escondido)</span> : null}</span> },
                    { key: 'tags', label: 'Marcações', text: true, cell: (n: any) => <span className="text-ink-muted">{n.tags.join(' ') || '—'}</span> },
                    { key: 'words', label: 'Palavras dos termos', text: true, wide: true, min: '240px', cell: (n: any) => <span className="text-ink-muted">{n.words.join(', ') || '—'}</span> },
                    { key: 'camps', label: 'Campanhas', text: true, wide: true, min: '120px', cell: (n: any) => (
                      <>
                        <button onClick={() => setShowCamps(showCamps === n.id ? '' : n.id)} className="text-brand-text hover:underline">{n.campaigns.length} {showCamps === n.id ? '▲' : '▼'}</button>
                        {showCamps === n.id && <ul className="mt-1.5 space-y-1 text-[12px] text-ink-muted">{n.campaigns.length ? n.campaigns.map((c: any) => <li key={c.id}>{c.name} <span className="text-ink-subtle">({c.via === 'marcacao' ? 'marcação' : 'pelos termos'})</span></li>) : <li>Nenhuma campanha.</li>}</ul>}
                      </>
                    ) },
                    { key: 'edit', label: 'Ações', text: true, cell: (n: any) => <button onClick={() => setEdit({ id: n.id, name: n.name, tags: n.tags.join(', '), words: n.words.join(', '), hidden: n.hidden, category: n.category || 'nutra' })} className={`${cls.btn} ${cls.secondary} h-7`}>Editar</button> },
                  ]} />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {current && (
        <section>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div><h2 className={cls.h2}>Áreas de {current.name}</h2><p className={cls.help}>O termo cai na área cuja palavra ele contém (a mais longa vence). Áreas “sistema” foram criadas sozinhas a partir do que se repete nos termos.</p></div>
            <button onClick={() => setAreaEdit({ name: '', words: '', kind: 'mecanismo' })} className={`${cls.btn} ${cls.secondary}`}>Nova área</button>
          </div>
          {areaEdit && (
            <div className={`${cls.card} p-4 mb-3 grid gap-3 md:grid-cols-[1fr_2fr_auto_auto] items-end`}>
              <label className="grid gap-1"><span className={cls.label}>Nome</span><input autoFocus className={cls.input} value={areaEdit.name} onChange={e => setAreaEdit({ ...areaEdit, name: e.target.value })} /></label>
              <label className="grid gap-1"><span className={cls.label}>Palavras (separe por vírgula)</span><input className={cls.input} value={areaEdit.words} onChange={e => setAreaEdit({ ...areaEdit, words: e.target.value })} /></label>
              <select aria-label="Tipo da área" value={areaEdit.kind} onChange={e => setAreaEdit({ ...areaEdit, kind: e.target.value })} className={cls.input}><option value="mecanismo">Mecanismo</option><option value="amplo">Amplo</option><option value="produto">Nome de produto</option></select>
              <div className="flex gap-2">
                <button disabled={busy} onClick={() => save({ action: 'area_save', niche, ...areaEdit }, () => setAreaEdit(null))} className={`${cls.btn} ${cls.primary}`}>Salvar</button>
                <button onClick={() => setAreaEdit(null)} className={`${cls.btn} ${cls.quiet}`}>Cancelar</button>
              </div>
            </div>
          )}
          <div className={`${cls.card} overflow-x-auto`}>
            <table className="w-full border-collapse">
              <thead><tr><th className={cls.th}>Área</th><th className={`${cls.th} !text-left`}>Palavras</th><th className={`${cls.th} !text-left`}>Tipo</th><th className={`${cls.th} !text-left`}>Origem</th><th className={cls.th}>Termos (30d)</th><th className={cls.th} /></tr></thead>
              <tbody>{areas.map(a => (
                <tr key={a.id} className="hover:bg-surface-2">
                  <td className={`${cls.td} text-ink`}>{a.name}</td>
                  <td className={`${cls.td} !text-left text-ink-muted max-w-[300px] truncate`}>{a.words.join(', ')}</td>
                  <td className={`${cls.td} !text-left`}>{a.kind === 'amplo' ? 'Amplo' : a.kind === 'produto' ? 'Nome de produto' : 'Mecanismo'}</td>
                  <td className={`${cls.td} !text-left text-ink-subtle`}>{a.source === 'sistema' ? 'sistema' : a.source === 'sugestao' ? 'sugestão aceita' : 'você'}</td>
                  <td className={cls.td}>{int(a.terms)}</td>
                  <td className={cls.td}>
                    <button onClick={() => setAreaEdit({ id: a.id, name: a.name, words: a.words.join(', '), kind: a.kind })} className={`${cls.btn} ${cls.quiet} h-7`}>Editar</button>
                    <button aria-label={`Apagar a área ${a.name}`} onClick={() => { if (confirm(`Apagar a área "${a.name}"? Os termos voltam para "Sem área".`)) save({ action: 'area_delete', id: a.id }, () => null); }} className={`${cls.btn} ${cls.quiet} h-7 hover:text-neg`}><Trash2 size={14} /></button>
                  </td>
                </tr>
              ))}
              {!areas.length && <tr><td colSpan={6} className="px-3 py-5 text-center text-[13px] text-ink-subtle">Nenhuma área ainda.</td></tr>}</tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function NicheForm({ edit, setEdit, busy, onSave, groupsReady }: { edit: any; setEdit: (v: any) => void; busy: boolean; onSave: () => void; groupsReady: boolean }) {
  return (
    <div className={`${cls.card} p-4 mb-3 grid gap-3 md:grid-cols-[1fr_1fr_2fr] items-end`}>
      <div className="md:col-span-3 flex flex-wrap items-center gap-2">
        <span className={cls.label}>Grupo</span>
        <Seg label="Grupo do nicho" value={edit.category || 'nutra'} onChange={v => setEdit({ ...edit, category: v })} options={[{ key: 'nutra', label: 'Nutra' }, { key: 'ecom', label: 'E-com' }]} />
        {!groupsReady && <span className={cls.help}>(vale depois da migração)</span>}
      </div>
      <label className="grid gap-1"><span className={cls.label}>Nome</span><input autoFocus className={cls.input} value={edit.name} onChange={e => setEdit({ ...edit, name: e.target.value })} placeholder="Ex.: Tinnitus" /></label>
      <label className="grid gap-1"><span className={cls.label}>Marcações no nome da campanha</span><input className={cls.input} value={edit.tags} onChange={e => setEdit({ ...edit, tags: e.target.value })} placeholder="[TIN], [TINNITUS]" /></label>
      <label className="grid gap-1"><span className={cls.label}>Palavras dos termos (para campanha sem marcação)</span><input className={cls.input} value={edit.words} onChange={e => setEdit({ ...edit, words: e.target.value })} placeholder="tinnitus, ringing in ears" /></label>
      <div className="md:col-span-3 flex flex-wrap gap-3 items-center justify-end">
        {edit.id && <label className="flex items-center gap-1.5 text-[13px] text-ink-muted mr-auto"><input type="checkbox" checked={!!edit.hidden} onChange={e => setEdit({ ...edit, hidden: e.target.checked })} /> Esconder este nicho</label>}
        <button disabled={busy} onClick={onSave} className={`${cls.btn} ${cls.primary}`}>Salvar</button>
        <button onClick={() => setEdit(null)} className={`${cls.btn} ${cls.quiet}`}>Cancelar</button>
      </div>
    </div>
  );
}
