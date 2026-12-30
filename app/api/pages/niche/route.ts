import { NextResponse, after } from 'next/server';
import { supabaseAdmin, getRequestUser } from '@/lib/googleAds/server';
import { isOwner } from '@/lib/owner';
import { askText, aiEnabled } from '@/lib/ai/openrouter';
import { apify, apifyEnabled } from '@/lib/terms/market';
import { fallbackFor, LANGS, readJson } from '@/lib/pages/templates';
import { toEvidence, toReport, type Evidence } from '@/lib/pages/niche';
import { QUERIES_PROMPT, RESEARCH_PROMPT, researchRequest } from '@/lib/pages/nichePrompt';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * Psicologia do nicho (aba Páginas, só a conta principal).
 *
 * As falas vêm do Reddit (coletor da Apify, o mesmo da aba Termos) e do que o
 * dono colar. A coleta segue na Apify; a tela pergunta por ela, e quem vê que
 * terminou começa a análise.
 *
 * GET              pesquisas guardadas + a Apify está ligada?
 * GET  ?id=…       uma pesquisa; se a coleta terminou, manda para a IA
 * POST { action }  start, analyze (de novo, sem coletar), delete
 */
const MIGRATION = 'Rode migration_pesquisa_nicho.sql no Supabase (SQL Editor) para ligar a pesquisa do nicho.';
const bad = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status });
const dbError = (e: any) => bad(/relation .* does not exist|schema cache|Could not find the table/i.test(e?.message || '') ? MIGRATION : e.message, 409);
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const COLS = 'id, niche, lang, status, queries, items, cost_usd, error, created_at, updated_at';
const MODEL = 'google/gemini-3.8-flash';
const ACTOR = 'automation-lab~reddit-scraper';
/** 4 buscas × 6 conversas × 10 comentários: perto de US$ 0,18. O teto segura o gasto. */
const POSTS = 6, COMMENTS = 10, MAX_USD = 0.25;
const MIN_EVIDENCE = 12;

async function owner(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return { error: bad('Faça login novamente.', 401) };
  if (!isOwner(user.email)) return { error: bad('A aba Páginas está liberada só para a conta principal.', 403) };
  return { uid: user.id };
}
const patch = (db: any, id: string, p: any) => db.from('niche_research').update({ ...p, updated_at: new Date().toISOString() }).eq('id', id);
const age = (iso: string) => Date.now() - new Date(iso).getTime();

/** Pede o mapa à IA e guarda. As falas já estão salvas: se falhar, dá para repetir sem coletar de novo. */
async function analyze(db: any, uid: string, row: any, evidence: Evidence[], audience = '') {
  try {
    const res = await askText({ fn: 'paginas', userId: uid, models: [MODEL, fallbackFor(MODEL)], maxTokens: 24000, temperature: 0.3, system: RESEARCH_PROMPT, user: researchRequest(row.niche, audience, evidence) });
    const cost = Number(row.cost_usd || 0) + res.cost;
    const report = toReport(readJson(res.text), evidence);
    const { error } = await patch(db, row.id, report ? { report, status: 'pronta', error: null, cost_usd: cost }
      : { status: 'erro', cost_usd: cost, error: 'A IA respondeu fora do formato. As falas estão guardadas: use "Analisar de novo".' });
    if (error) throw new Error(error.message);
  } catch (e: any) {
    await patch(db, row.id, { status: 'erro', error: `A análise falhou: ${String(e?.message || e).slice(0, 300)} As falas estão guardadas: use "Analisar de novo".` });
  }
}

export async function GET(request: Request) {
  const own = await owner(request);
  if ('error' in own) return own.error;
  const db = supabaseAdmin();
  const id = new URL(request.url).searchParams.get('id');
  if (!id) {
    const { data, error } = await db.from('niche_research').select(COLS).eq('user_id', own.uid).order('created_at', { ascending: false }).limit(50);
    return error ? dbError(error) : NextResponse.json({ items: data || [], apify: apifyEnabled(), ai: aiEnabled() });
  }
  if (!UUID.test(id)) return bad('Pesquisa não encontrada.', 404);
  const read = () => db.from('niche_research').select('*').eq('id', id).eq('user_id', own.uid).maybeSingle();
  const { data: row, error } = await read();
  if (error) return dbError(error);
  if (!row) return bad('Pesquisa não encontrada.', 404);

  if (row.status === 'analisando' && age(row.updated_at) > 12 * 60_000) await patch(db, id, { status: 'erro', error: 'A análise foi interrompida. Use "Analisar de novo": as falas estão guardadas.' }).eq('status', 'analisando');
  if (row.status === 'coletando') {
    try {
      if (!row.run_id) { if (age(row.created_at) > 3 * 60_000) throw new Error('A coleta não chegou a começar.'); }
      else {
        const run = (await apify(`/actor-runs/${row.run_id}`)).data || {};
        if (['READY', 'RUNNING', 'TIMING-OUT', 'ABORTING'].includes(run.status)) { if (age(row.created_at) > 40 * 60_000) throw new Error('A coleta passou de 40 minutos e foi deixada de lado.'); }
        else {
          // Coleta que parou no meio (tempo ou teto de gasto) ainda serve se trouxe falas suficientes.
          const items = await apify(`/datasets/${run.defaultDatasetId}/items?clean=true&format=json&limit=600`);
          const evidence = toEvidence(Array.isArray(items) ? items : [], row.material || '');
          const cost = Number(run.usageTotalUsd) || 0;
          if (evidence.length < MIN_EVIDENCE) {
            await patch(db, id, { status: 'erro', evidence, items: evidence.length, cost_usd: cost, error: `Só ${evidence.length} falas aproveitáveis. Tente buscas mais amplas ou cole comentários de outros lugares.` }).eq('status', 'coletando');
          } else {
            // Duas abas podem ver o fim ao mesmo tempo: só quem muda o status manda para a IA.
            const { data: mine } = await patch(db, id, { status: 'analisando', evidence, items: evidence.length, cost_usd: cost }).eq('status', 'coletando').select('id');
            if (mine?.length) after(() => analyze(db, own.uid, { ...row, cost_usd: cost }, evidence));
          }
        }
      }
    } catch (e: any) {
      // Falha de rede numa conferência não derruba a coleta: a próxima tenta de novo.
      if (/^A coleta/.test(e?.message || '')) await patch(db, id, { status: 'erro', error: e.message }).eq('status', 'coletando');
    }
  }
  const { data: now } = await read();
  const { user_id: _u, run_id: _r, ...item } = now || row;
  return NextResponse.json({ item });
}

export async function POST(request: Request) {
  const own = await owner(request);
  if ('error' in own) return own.error;
  const { uid } = own;
  const db = supabaseAdmin();
  const body = await request.json().catch(() => ({}));
  try {
    switch (String(body.action || '')) {
      case 'start': {
        if (!aiEnabled()) return bad('A chave do OpenRouter não está configurada no servidor.');
        const niche = String(body.niche || '').trim().slice(0, 200);
        if (niche.length < 3) return bad('Informe o nicho antes de pesquisar.');
        const lang = LANGS[String(body.lang)] ? String(body.lang) : 'en';
        const audience = String(body.audience || '').trim().slice(0, 200);
        const material = String(body.material || '').trim().slice(0, 80_000);
        const { error: noTable } = await db.from('niche_research').select('id').limit(1);
        if (noTable) return dbError(noTable);                       // antes de gastar

        if (body.onlyMaterial) {
          const evidence = toEvidence([], material);
          if (evidence.length < MIN_EVIDENCE) return bad(`Cole pelo menos ${MIN_EVIDENCE} comentários, um por linha. Achei ${evidence.length} aproveitáveis.`);
          const { data, error } = await db.from('niche_research').insert({ user_id: uid, niche, lang, material, status: 'analisando', evidence, items: evidence.length }).select('*').single();
          if (error) return dbError(error);
          after(() => analyze(db, uid, data, evidence, audience));
          return NextResponse.json({ id: data.id });
        }

        if (!apifyEnabled()) return bad('A Apify não está ligada no servidor. Cole comentários e use só o material colado.');
        let queries = [...new Set((Array.isArray(body.queries) ? body.queries : []).map((q: any) => String(q).trim().slice(0, 80)).filter(Boolean))].slice(0, 4) as string[];
        let cost = 0;
        if (!queries.length) {
          const res = await askText({ fn: 'paginas', userId: uid, models: [MODEL, fallbackFor(MODEL)], maxTokens: 3000, temperature: 0.4, system: QUERIES_PROMPT,
            user: `Nicho: ${niche}\nIdioma das buscas: ${LANGS[lang]}\n${audience ? `Público: ${audience}\n` : ''}${body.pain ? `Dor principal: ${String(body.pain).slice(0, 300)}\n` : ''}${body.keywords ? `Palavras-chave da campanha: ${String(body.keywords).slice(0, 800)}` : ''}` });
          cost = res.cost;
          queries = (readJson(res.text)?.buscas || []).map((q: any) => String(q).trim().slice(0, 80)).filter(Boolean).slice(0, 4);
          if (!queries.length) return bad('A IA não sugeriu buscas. Escreva as suas no campo de buscas.', 502);
        }
        const { data, error } = await db.from('niche_research').insert({ user_id: uid, niche, lang, queries, material: material || null, cost_usd: cost }).select('id').single();
        if (error) return dbError(error);
        try {
          const params = new URLSearchParams({ maxTotalChargeUsd: String(MAX_USD), timeout: '900' });
          const run = await apify(`/actors/${ACTOR}/runs?${params}`, { method: 'POST', body: JSON.stringify({
            searchQuery: queries[0], searchQueries: queries.slice(1), sort: 'relevance', timeFilter: 'year', maxPostsPerSource: POSTS,
            includeComments: true, maxCommentsPerPost: COMMENTS, commentDepth: 1, commentSort: 'top', includeNsfw: false, deduplicatePosts: true,
          }) });
          const { error: e } = await patch(db, data.id, { run_id: run?.data?.id || null });
          if (e) throw new Error(e.message);
        } catch (e: any) {
          await patch(db, data.id, { status: 'erro', error: e.message });
          return bad(`${e.message} Tente de novo em alguns minutos.`, 502);
        }
        return NextResponse.json({ id: data.id, queries });
      }
      case 'analyze': {
        if (!UUID.test(String(body.id))) return bad('Pesquisa não encontrada.', 404);
        const { data: row, error } = await db.from('niche_research').select('*').eq('id', body.id).eq('user_id', uid).maybeSingle();
        if (error) return dbError(error);
        if (!row?.evidence?.length || row.evidence.length < MIN_EVIDENCE) return bad('Esta pesquisa não tem falas suficientes. Faça uma nova.');
        const { data: mine } = await patch(db, row.id, { status: 'analisando', error: null }).in('status', ['erro', 'pronta']).select('id');
        if (!mine?.length) return bad('Esta pesquisa já está em andamento.');
        after(() => analyze(db, uid, row, row.evidence, String(body.audience || '').slice(0, 200)));
        return NextResponse.json({ ok: true });
      }
      case 'delete': {
        if (!UUID.test(String(body.id))) return bad('Pesquisa não encontrada.', 404);
        const { error } = await db.from('niche_research').delete().eq('id', body.id).eq('user_id', uid);
        return error ? dbError(error) : NextResponse.json({ ok: true });
      }
    }
    return bad('Ação desconhecida.');
  } catch (e: any) {
    return bad(e?.name === 'TimeoutError' ? 'A pesquisa demorou a responder. Tente de novo.' : e?.message || 'Não foi possível concluir.', 502);
  }
}
