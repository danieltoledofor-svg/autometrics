import { NextResponse, after } from 'next/server';
import { supabaseAdmin, getRequestUser } from '@/lib/googleAds/server';
import { isOwner } from '@/lib/owner';
import { askText, aiEnabled } from '@/lib/ai/openrouter';
import { apifyEnabled, checkRuns, inScope, latestRuns, scopeOf, startCollect, type Source } from '@/lib/terms/market';
import { loadNiches } from '@/lib/terms/niches';
import { fallbackFor, LANGS, readJson } from '@/lib/pages/templates';
import { EXTRA_SOURCES, toItems, toTrendReport, TREND_SOURCES, type TrendItem } from '@/lib/pages/trends';
import { TRENDS_PROMPT, trendsRequest } from '@/lib/pages/trendsPrompt';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * Tendências do nicho para a aba Páginas (só a conta principal).
 *
 * Usa os nichos e as coletas da aba Termos: o que já foi coletado lá não é
 * pago de novo. A análise fica em term_readings com period 'paginas'.
 *
 * GET               nichos + a Apify está ligada?
 * GET  ?niche=…     situação das coletas e análises guardadas do nicho
 * GET  ?id=…        uma análise
 * POST { action }   collect, analyze, delete
 */
const KIND = 'paginas';
const MODEL = 'google/gemini-3.8-flash';
const MIN_ITEMS = 15;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const OPEN = ['rodando', 'fila', 'iniciando', 'salvando'];
const bad = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status });
const errorText = (e: any) => (e?.message === 'MIGRATION' || /relation .* does not exist|schema cache|Could not find the table/i.test(e?.message || '') ? 'Rode migration_termos_pesquisa.sql no Supabase (SQL Editor) para ligar os nichos.' : e?.message || 'Não foi possível concluir.');
const ALL = [...TREND_SOURCES.map(s => s.key), ...EXTRA_SOURCES] as Source[];

async function owner(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return { error: bad('Faça login novamente.', 401) };
  if (!isOwner(user.email)) return { error: bad('A aba Páginas está liberada só para a conta principal.', 403) };
  return { uid: user.id };
}

async function stateOf(uid: string, niche: any) {
  const sc = scopeOf(niche);
  const { runs, latest } = await latestRuns(niche.id, uid, sc, ALL);
  const mine = runs.filter((r: any) => inScope(r, sc));
  const sources = [...TREND_SOURCES.map(s => s.key), ...EXTRA_SOURCES].map(key => {
    const done = latest.filter((r: any) => r.source === key);
    const last = mine.find((r: any) => r.source === key);
    // Mais de um país: a data que vale é a da coleta mais velha.
    const at = done.map((r: any) => r.finished_at || r.started_at).sort()[0] || null;
    return { key, at, items: done.reduce((s: number, r: any) => s + Number(r.items || 0), 0), open: mine.some((r: any) => r.source === key && OPEN.includes(r.status)), error: last?.status === 'erro' ? last.error : null };
  });
  return { sc, latest, sources };
}

async function itemsOf(latest: any[]): Promise<TrendItem[]> {
  if (!latest.length) return [];
  const { data, error } = await supabaseAdmin().from('term_market_items').select('source, title, url, metrics, posted_at').in('run_id', latest.map(r => r.id)).limit(3000);
  if (error) throw new Error(error.message);
  return toItems(data || []);
}

const queriesOf = (n: any): string[] => (n.market_queries?.length ? n.market_queries : (n.words || []).filter((w: string) => w.includes(' ')).concat(n.words || []).slice(0, 3)).filter(Boolean);

export async function GET(request: Request) {
  const own = await owner(request);
  if ('error' in own) return own.error;
  const q = new URL(request.url).searchParams;
  const db = supabaseAdmin();
  try {
    const id = q.get('id');
    if (id) {
      if (!UUID.test(id)) return bad('Análise não encontrada.', 404);
      const { data, error } = await db.from('term_readings').select('id, niche_id, content, cost_usd, created_at').eq('id', id).eq('user_id', own.uid).eq('period', KIND).maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return bad('Análise não encontrada.', 404);
      if (data.content?.status === 'analisando' && Date.now() - new Date(data.created_at).getTime() > 12 * 60_000) {
        data.content = { ...data.content, status: 'erro', error: 'A análise foi interrompida. Peça de novo: as coletas estão guardadas.' };
        await db.from('term_readings').update({ content: data.content }).eq('id', id);
      }
      return NextResponse.json({ item: data });
    }
    const niches = (await loadNiches(own.uid)).filter((n: any) => !n.hidden);
    const nicheId = q.get('niche');
    if (!nicheId) return NextResponse.json({ niches: niches.map((n: any) => ({ id: n.id, name: n.name, countries: scopeOf(n).countries.length, queries: queriesOf(n) })), apify: apifyEnabled(), ai: aiEnabled() });
    const niche = niches.find((n: any) => n.id === nicheId);
    if (!niche) return bad('Nicho não encontrado.', 404);
    await checkRuns({ nicheId, deadline: Date.now() + 15_000 }).catch(() => null);
    const [{ sources }, { data: readings }] = await Promise.all([
      stateOf(own.uid, niche),
      db.from('term_readings').select('id, created_at, status:content->>status').eq('user_id', own.uid).eq('niche_id', nicheId).eq('period', KIND).order('created_at', { ascending: false }).limit(10),
    ]);
    return NextResponse.json({ sources, readings: readings || [] });
  } catch (e: any) { return bad(errorText(e), 409); }
}

export async function POST(request: Request) {
  const own = await owner(request);
  if ('error' in own) return own.error;
  const { uid } = own;
  const db = supabaseAdmin();
  const body = await request.json().catch(() => ({}));
  try {
    if (body.action === 'delete') {
      if (!UUID.test(String(body.id))) return bad('Análise não encontrada.', 404);
      const { error } = await db.from('term_readings').delete().eq('id', body.id).eq('user_id', uid).eq('period', KIND);
      if (error) throw new Error(error.message);
      return NextResponse.json({ ok: true });
    }
    const niche: any = (await loadNiches(uid)).find((n: any) => n.id === body.niche);
    if (!niche) return bad('Escolha um nicho.', 404);
    const { sc, latest, sources } = await stateOf(uid, niche);

    if (body.action === 'collect') {
      if (!apifyEnabled()) return bad('A Apify não está ligada no servidor.');
      const queries = queriesOf(niche);
      if (!queries.length) return bad('Este nicho ainda não tem buscas. Preencha as buscas dele na aba Termos, em Mercado.');
      // Fonte que já está sendo coletada não é pedida (nem paga) duas vezes.
      const wanted = TREND_SOURCES.map(s => s.key).filter(k => (body.sources || []).includes(k) && !sources.find(s => s.key === k)?.open) as Source[];
      if (!wanted.length) return bad('Escolha pelo menos uma fonte que não esteja em coleta.');
      const r = await startCollect(uid, niche.id, wanted, queries, sc);
      return r.started.length ? NextResponse.json(r) : bad(r.errors[0] || 'A coleta não começou.');
    }
    if (body.action === 'analyze') {
      if (!aiEnabled()) return bad('A chave do OpenRouter não está configurada no servidor.');
      const items = await itemsOf(latest);
      if (items.length < MIN_ITEMS) return bad(`Só ${items.length} itens coletados neste nicho. Colete mais fontes antes de analisar.`);
      const content = { status: 'analisando', niche: niche.name, items };
      const { data: row, error } = await db.from('term_readings').insert({ user_id: uid, niche_id: niche.id, period: KIND, content, model: MODEL }).select('id').single();
      if (error) throw new Error(error.message);
      after(async () => {
        const save = (p: any, more: any = {}) => db.from('term_readings').update({ content: { ...content, ...p }, ...more }).eq('id', row.id);
        try {
          const res = await askText({ fn: 'paginas', userId: uid, models: [MODEL, fallbackFor(MODEL)], maxTokens: 24000, temperature: 0.4, system: TRENDS_PROMPT, user: trendsRequest(niche.name, LANGS[sc.lang] || sc.lang, items, new Date().toISOString().slice(0, 10)) });
          const report = toTrendReport(readJson(res.text), items);
          await save(report ? { status: 'pronta', report } : { status: 'erro', error: 'A IA respondeu fora do formato. Peça a análise de novo: as coletas estão guardadas.' }, { model: res.model, cost_usd: res.cost });
        } catch (e: any) { await save({ status: 'erro', error: `A análise falhou: ${String(e?.message || e).slice(0, 300)}` }); }
      });
      return NextResponse.json({ id: row.id });
    }
    return bad('Ação desconhecida.');
  } catch (e: any) { return bad(errorText(e), 502); }
}
