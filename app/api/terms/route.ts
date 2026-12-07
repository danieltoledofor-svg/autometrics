import { NextResponse } from 'next/server';
import { getRequestUser, supabaseAdmin } from '@/lib/googleAds/server';
import { aiEnabled } from '@/lib/ai/openrouter';
import { jevEnabled } from '@/lib/ai/jev';
import { addDays } from '@/lib/analysis/compute';
import { byArea, classify, listRows, loadAreas, loadBase, mapPoints, summary, suggestAreas, type Base, type PeriodDays, type TermRow } from '@/lib/terms/compute';
import { campaignsByNiche, categoryReady, forgetCampaigns, GROUPS, isGroup, loadNiches, scopeReady } from '@/lib/terms/niches';
import { ANUNCIOS_WORDS, apifyEnabled, checkRuns, competitionSummary, COUNTRIES, isCountry, isLang, LANGS, marketSummary, MAX_COUNTRIES, MAX_QUERIES, scopeOf, SOURCES, startCollect, TIKTOK_CATS, type Source } from '@/lib/terms/market';
import { jevTerms, lastReading, marketCross, nicheReading, testedOf, testPlan, translateMissing, translationsFor } from '@/lib/terms/ai';
import { familyKey, hasSymbols, norm, words } from '@/lib/terms/text';
import { detectTrends } from '@/lib/terms/trends';

export const maxDuration = 120;
export const dynamic = 'force-dynamic';

/**
 * Aba Termos (/termos-de-pesquisa). Só as campanhas de quem está logado.
 *
 * GET  ?view=overview&niche=&days=7|30|90&area=&kind=&signal=&q=&families=1&sort=
 *      ?view=term&niche=&days=&term=&family=1
 *      ?view=market&niche=&days=
 *      ?view=plans&niche=
 *      ?view=niches
 * POST { action, … }  leitura da IA, Jev, tradução, áreas, nichos, coleta do mercado, plano de teste
 */

const daysOf = (v: any): PeriodDays => (Number(v) === 7 ? 7 : Number(v) === 90 ? 90 : 30);
const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status });
const MIGRATION = 'Falta rodar a migração migration_termos_pesquisa.sql no Supabase.';
const errorOf = (e: any) => (e?.message === 'MIGRATION' || /term_rollup|term_campaign_top|term_niches|term_areas|term_market|term_readings|term_plans|term_translations/.test(e?.message || '') ? MIGRATION : e?.message || 'Erro.');

/** Primeira vez no nicho: cria as áreas que já se repetem e o que buscar fora do Google. */
async function seed(userId: string, b: Base) {
  const db = supabaseAdmin();
  if (!b.niche.areas_seeded && b.rows.length) {
    // Uma de cada vez: depois de "baking soda" virar área, "lemon" é contado só nos termos que sobraram.
    const created: any[] = [];
    for (let i = 0; i < 8; i++) {
      const s = suggestAreas(b, 1)[0];
      if (!s || s.terms < 5 || s.clicks < 30) break;
      created.push({
        user_id: userId, niche_id: b.niche.id, name: s.name, words: [s.phrase], kind: 'mecanismo', status: 'ativa', source: 'sistema',
        evidence: { terms: s.terms, campaigns: s.campaigns, clicks: s.clicks, sales: s.sales, examples: s.examples },
      });
      b.areas.push({ id: `novo-${i}`, name: s.name, words: [s.phrase], kind: 'mecanismo', status: 'ativa', source: 'sistema' });
      classify(b);
    }
    if (created.length) await db.from('term_areas').insert(created);
    await db.from('term_niches').update({ areas_seeded: true }).eq('id', b.niche.id);
    b.niche.areas_seeded = true;
    b.areas = await loadAreas(userId, b.niche.id);
    classify(b);
  }
  // Buscas de mercado: assuntos amplos do nicho ("weight loss", "belly fat"), para descobrir o que
  // está surgindo; os mecanismos já trabalhados aparecem sozinhos se estiverem em alta.
  if (!b.niche.market_queries?.length) {
    const broad = b.niche.words.filter(w => w.includes(' ')).slice(0, 3);
    const queries = (broad.length ? broad : b.niche.words.slice(0, 3)).filter(Boolean);
    if (queries.length) {
      await db.from('term_niches').update({ market_queries: queries, market_sources: ['trends', 'tiktok_tags', 'tiktok', 'reddit'] }).eq('id', b.niche.id);
      b.niche.market_queries = queries;
      b.niche.market_sources = ['trends', 'tiktok_tags', 'tiktok', 'reddit'];
    }
  }
}

async function withTranslations(rows: TermRow[]) {
  const map = await translationsFor(rows.map(r => r.term));
  for (const r of rows) r.translation = map.get(norm(r.term)) || null;
  return rows.filter(r => hasSymbols(r.term) && !r.translation).length;
}

export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return fail('Faça login novamente.', 401);
  const q = new URL(request.url).searchParams;
  const view = q.get('view') || 'overview';
  try {
    if (view === 'niches') {
      const niches = await loadNiches(user.id);
      const campaigns = await campaignsByNiche(user.id, niches);
      return NextResponse.json({
        niches: niches.map(n => ({ ...n, campaigns: campaigns.filter(c => c.niche === n.id).map(c => ({ id: c.id, name: c.name, via: c.via })) })),
        without: campaigns.filter(c => !c.niche).length,
        groups: GROUPS, groups_ready: categoryReady(),
      });
    }
    if (view === 'plans') {
      const { data } = await supabaseAdmin().from('term_plans').select('id, niche_id, input, content, model, cost_usd, created_at').eq('user_id', user.id)
        .eq('niche_id', q.get('niche') || '').order('created_at', { ascending: false }).limit(10);
      return NextResponse.json({ plans: data || [], ai: aiEnabled() });
    }

    const b = await loadBase(user.id, { niche: q.get('niche') || '', days: daysOf(q.get('days')) });
    if ('empty' in b) return NextResponse.json({ empty: true, reason: b.reason, niches: b.niches, niche: b.niche, ai: aiEnabled() });
    await seed(user.id, b);
    const common = {
      niches: b.niches, niche: b.niche, currency: b.currency, other_currency: b.other_currency, campaigns: b.campaigns.length,
      period: b.period, ai: aiEnabled(), jev: jevEnabled(), apify: apifyEnabled(),
    };

    if (view === 'term') {
      const term = norm(q.get('term') || '');
      const family = q.get('family') === '1';
      const members = family ? b.rows.filter(r => r.family === familyKey(term)) : b.rows.filter(r => r.term === term);
      if (!members.length) return fail('Termo não encontrado neste período.', 404);
      const terms = members.map(r => r.term);
      const ids = [...new Set(members.flatMap(r => r.products))];
      const from = addDays(b.period.to, -(Math.max(b.period.days, 30) - 1));
      const { data: detail, error } = ids.length ? await supabaseAdmin().rpc('term_detail', { p_ids: ids, p_terms: terms, p_from: from, p_to: b.period.to }) : { data: [], error: null };
      if (error) throw new Error(error.message);
      const names = new Map(b.campaigns.map(c => [c.id, c.name]));
      const perDay = new Map<string, { cost: number; clicks: number; sales: number }>();
      const perCamp = new Map<string, { id: string; name: string; cost: number; clicks: number; sales: number; checkouts: number; keywords: Map<string, number>; target: number | null }>();
      for (const d of detail || []) {
        const day = perDay.get(d.date) || { cost: 0, clicks: 0, sales: 0 };
        day.cost += Number(d.cost) || 0; day.clicks += Number(d.clicks) || 0; day.sales += Number(d.conversions) || 0;
        perDay.set(d.date, day);
        if (d.date < b.period.from) continue;
        const c = perCamp.get(d.product_id) || { id: d.product_id, name: names.get(d.product_id) || '', cost: 0, clicks: 0, sales: 0, checkouts: 0, keywords: new Map(), target: b.targets.get(d.product_id) || null };
        c.cost += Number(d.cost) || 0; c.clicks += Number(d.clicks) || 0; c.sales += Number(d.conversions) || 0; c.checkouts += Number(d.checkouts) || 0;
        if (d.keyword) { const k = `${d.keyword}|${d.keyword_match_type || ''}`; c.keywords.set(k, (c.keywords.get(k) || 0) + (Number(d.clicks) || 0)); }
        perCamp.set(d.product_id, c);
      }
      const days: { date: string; cost: number; clicks: number; sales: number }[] = [];
      for (let d = from; d <= b.period.to; d = addDays(d, 1)) {
        const x = perDay.get(d) || { cost: 0, clicks: 0, sales: 0 };
        days.push({ date: d, cost: Math.round(x.cost * 100) / 100, clicks: x.clicks, sales: Math.round(x.sales * 100) / 100 });
      }
      const checkoutCamps = b.checkout;
      const row = members.length === 1 ? members[0] : listRows({ ...b, rows: members }, { families: true, limit: 1 }).rows[0];
      await withTranslations(members);
      // Fora do Google: o que a última coleta trouxe com as palavras do termo.
      const ws = words(row.term).filter(w => w.length > 3 && !['weight', 'loss', 'lose', 'best', 'with', 'that', 'what', 'does'].includes(w));
      const market = await marketSummary(b.niche.id, user.id, scopeOf(b.niche));
      const has = (text: string) => { const t = norm(text); return ws.length > 0 && ws.filter(w => t.includes(w)).length >= Math.min(2, ws.length); };
      const area = b.areas.find(a => a.id === row.area) || null;
      const jev = (await jevTerms(user.id, b).catch(() => ({} as Record<string, string>)))[row.term] || null;
      return NextResponse.json({
        ...common, row, area: area ? { id: area.id, name: area.name, kind: area.kind } : null, jev,
        members: members.sort((x, y) => y.clicks - x.clicks).slice(0, 40).map(r => ({ term: r.term, clicks: r.clicks, cost: r.cost, sales: r.sales, translation: r.translation })),
        days,
        campaigns: [...perCamp.values()].sort((x, y) => y.cost - x.cost).map(c => ({
          id: c.id, name: c.name, cost: Math.round(c.cost * 100) / 100, clicks: c.clicks, sales: Math.round(c.sales * 100) / 100,
          cpa: c.sales >= 1 ? Math.round(c.cost / c.sales * 100) / 100 : null, target: c.target ? Math.round(c.target * 100) / 100 : null,
          checkouts: checkoutCamps.has(c.id) ? Math.round(c.checkouts * 100) / 100 : null,
          keywords: [...c.keywords].sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k]) => { const [text, match] = k.split('|'); return { text, match }; }),
        })),
        outside: {
          collected: !!(market.trends.length || market.reddit.posts || market.tiktok.videos || market.amazon.products || market.x.tweets),
          trends: market.trends.filter(t => has(t.query) || t.rising.some((x: any) => has(x.query))).slice(0, 3),
          reddit: market.reddit.top.filter(p => has(`${p.title} ${p.body}`)).slice(0, 4),
          tiktok: market.tiktok.top.filter(v => has(v.title)).slice(0, 4),
          amazon: market.amazon.top.filter(a => has(a.title)).slice(0, 4),
          x: market.x.top.filter(t => has(t.title)).slice(0, 4),
          ads: (await competitionSummary(b.niche.id)).keywords.find(k => norm(k.keyword) === norm(row.term)) || null,
        },
      });
    }

    if (view === 'market') {
      await checkRuns({ nicheId: b.niche.id, deadline: Date.now() + 15000 }).catch(() => null);
      const [market, reading, comp, found] = await Promise.all([marketSummary(b.niche.id, user.id, scopeOf(b.niche)), lastReading(user.id, b.niche.id, 'mercado'), competitionSummary(b.niche.id), detectTrends(user.id, b)]);
      const topics = (reading?.content?.assuntos || []).map((a: any) => ({ ...a, tested: testedOf(b, a.busca || a.assunto) }));
      // Nossos números de cada palavra conferida (termo igual, no período da tela).
      const byTerm = new Map(b.rows.map(r => [norm(r.term), r]));
      const ours = (k: string) => {
        const r = byTerm.get(norm(k));
        return r ? { clicks: r.clicks, cost: Math.round(r.cost * 100) / 100, cpc: r.clicks ? Math.round(r.cost / r.clicks * 100) / 100 : null, sales: r.sales, cpa: r.cpa, signals: r.signals } : null;
      };
      const competition = { ...comp, keywords: comp.keywords.map(k => ({ ...k, ours: ours(k.keyword) })) };
      // Sugestão de palavras para conferir: as de mais clique que venderam, depois as de mais gasto.
      const sold = [...b.rows].filter(r => r.sales >= 1).sort((x, y) => y.clicks - x.clicks).slice(0, 8);
      const spent = [...b.rows].filter(r => !sold.includes(r)).sort((x, y) => y.cost - x.cost).slice(0, 15 - sold.length);
      const adTerms = [...sold, ...spent].map(r => r.term);
      return NextResponse.json({ ...common, market, competition, ad_terms: adTerms, trends: found.trends, trend_sources: found.sources, reading: reading ? { ...reading, content: { ...reading.content, assuntos: topics } } : null, sources: SOURCES,
        options: { countries: COUNTRIES, langs: LANGS, tiktok: TIKTOK_CATS, max_countries: MAX_COUNTRIES }, scope: scopeOf(b.niche) });
    }

    // overview
    const f = {
      area: q.get('area') || '', kind: q.get('kind') || '', signal: q.get('signal') || '', q: q.get('q') || '',
      families: q.get('families') !== '0', sort: q.get('sort') || 'cost', limit: 200,
    };
    const scope = f.area ? { ...b, rows: b.rows.filter(r => (f.area === 'none' ? !r.area : r.area === f.area)) } : b;
    const scoped = f.kind ? { ...scope, rows: scope.rows.filter(r => r.kind === f.kind) } : scope;
    const list = listRows(b, f);
    const untranslated = await withTranslations(list.rows);
    const areaStats = byArea(b);
    const reading = await lastReading(user.id, b.niche.id, 'nicho', f.area && f.area !== 'none' ? f.area : null);
    return NextResponse.json({
      ...common,
      areas: areaStats.areas, none: areaStats.none,
      summary: summary(b, scoped.rows),
      map: mapPoints(b, listRows(scoped, { families: f.families, sort: 'cost', limit: 160 }).rows),
      rows: list.rows, total: list.total, untranslated,
      suggestions: suggestAreas(b, 6),
      reading,
    });
  } catch (e: any) {
    return fail(errorOf(e), errorOf(e) === MIGRATION ? 409 : 500);
  }
}

export async function POST(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return fail('Faça login novamente.', 401);
  const body = await request.json().catch(() => ({}));
  const db = supabaseAdmin();
  const own = async (table: string, id: string) => {
    const { data } = await db.from(table).select('id').eq('id', id).eq('user_id', user.id).maybeSingle();
    return !!data;
  };
  const cleanList = (v: any, max = 30) => [...new Set((Array.isArray(v) ? v : String(v || '').split(/[,\n]/)).map((x: any) => String(x).trim()).filter(Boolean))].slice(0, max) as string[];
  const base = async () => {
    const b = await loadBase(user.id, { niche: String(body.niche || ''), days: daysOf(body.days) });
    if ('empty' in b) throw new Error(b.reason);
    return b;
  };
  try {
    switch (body.action) {
      case 'reading': {
        const b = await base();
        const area = body.area && body.area !== 'none' ? String(body.area) : null;
        return NextResponse.json({ reading: await nicheReading(user.id, b, area) });
      }
      case 'jev': {
        const b = await base();
        return NextResponse.json({ jev: await jevTerms(user.id, b) });
      }
      case 'translate': {
        const terms = cleanList(body.terms, 120);
        const map = await translateMissing(user.id, terms);
        return NextResponse.json({ translations: Object.fromEntries(map) });
      }
      case 'area_save': {
        const name = String(body.name || '').trim().slice(0, 60);
        const ws = cleanList(body.words, 20).map(w => w.toLowerCase());
        if (!name || !ws.length) return fail('Dê um nome e pelo menos uma palavra para a área.');
        const kind = body.kind === 'amplo' ? 'amplo' : body.kind === 'produto' ? 'produto' : 'mecanismo';
        if (body.id) {
          if (!await own('term_areas', body.id)) return fail('Área não encontrada.', 404);
          await db.from('term_areas').update({ name, words: ws, kind, status: 'ativa' }).eq('id', body.id);
        } else {
          if (!await own('term_niches', String(body.niche || ''))) return fail('Nicho não encontrado.', 404);
          await db.from('term_areas').insert({ user_id: user.id, niche_id: body.niche, name, words: ws, kind, status: 'ativa', source: body.from_suggestion ? 'sugestao' : 'usuario', evidence: body.evidence || null });
        }
        return NextResponse.json({ ok: true });
      }
      case 'area_refuse': {
        if (!await own('term_niches', String(body.niche || ''))) return fail('Nicho não encontrado.', 404);
        const phrase = String(body.phrase || '').trim().toLowerCase();
        if (!phrase) return fail('Faltou o trecho.');
        await db.from('term_areas').insert({ user_id: user.id, niche_id: body.niche, name: phrase, words: [phrase], status: 'recusada', source: 'sugestao' });
        return NextResponse.json({ ok: true });
      }
      case 'area_delete': {
        if (!await own('term_areas', String(body.id || ''))) return fail('Área não encontrada.', 404);
        await db.from('term_areas').delete().eq('id', body.id);
        return NextResponse.json({ ok: true });
      }
      case 'niche_save': {
        const name = String(body.name || '').trim().slice(0, 40);
        if (!name) return fail('Dê um nome ao nicho.');
        const tags = cleanList(body.tags, 10).map(t => (t.startsWith('[') ? t : `[${t}]`).toUpperCase());
        const ws = cleanList(body.words, 40).map(w => w.toLowerCase());
        if (!tags.length && !ws.length) return fail('Diga a marcação das campanhas ou as palavras dos termos deste nicho.');
        const niches = await loadNiches(user.id);
        const group = categoryReady() && isGroup(body.category) ? { category: body.category } : {};
        if (body.id) {
          if (!await own('term_niches', body.id)) return fail('Nicho não encontrado.', 404);
          await db.from('term_niches').update({ name, tags, words: ws, hidden: !!body.hidden, ...group }).eq('id', body.id);
        } else {
          // E-com começa com o TikTok em alta de todas as categorias (Saúde é de Nutra).
          const tiktok = (group as any).category === 'ecom' && scopeReady() ? { market_tiktok: '' } : {};
          await db.from('term_niches').insert({ user_id: user.id, name, tags, words: ws, position: niches.length, ...group, ...tiktok });
        }
        forgetCampaigns(user.id);
        return NextResponse.json({ ok: true });
      }
      case 'market_settings': {
        if (!await own('term_niches', String(body.niche || ''))) return fail('Nicho não encontrado.', 404);
        const sources = cleanList(body.sources, SOURCES.length).filter(s => SOURCES.includes(s as Source));
        const basic = { market_queries: cleanList(body.queries, 6), market_sources: sources, market_auto: !!body.auto };
        const countries = (Array.isArray(body.countries) ? body.countries : []).map((c: any) => String(c).toUpperCase()).filter(isCountry).slice(0, MAX_COUNTRIES);
        const scope: any = {};
        if (countries.length) scope.market_countries = countries;
        if (isLang(body.lang)) scope.market_lang = body.lang;
        if (typeof body.tiktok === 'string' && TIKTOK_CATS.some(c => c.id === body.tiktok)) scope.market_tiktok = body.tiktok;
        const { error } = await db.from('term_niches').update({ ...basic, ...scope }).eq('id', body.niche);
        if (error) {
          if (!/market_countries|market_lang|market_tiktok/.test(error.message)) return fail(error.message);
          await db.from('term_niches').update(basic).eq('id', body.niche);
          if (Object.keys(scope).length) return fail('Países e língua ainda não podem ser salvos: rode migration_termos_paises.sql no SQL Editor do Supabase.');
        }
        return NextResponse.json({ ok: true });
      }
      case 'market_collect': {
        const niches = await loadNiches(user.id);
        const n = niches.find(x => x.id === body.niche);
        if (!n) return fail('Nicho não encontrado.', 404);
        // Concorrência no Google: palavras (anúncios) ou um site (Ads Transparency), uma coleta só.
        const sc = scopeOf(n);
        if (body.source === 'anuncios' || body.source === 'transparencia') {
          const src = body.source as Source;
          const r = await startCollect(user.id, n.id, [src], cleanList(body.queries, src === 'anuncios' ? ANUNCIOS_WORDS : MAX_QUERIES[src]), sc);
          if (!r.started.length) return fail(r.errors[0] || 'A coleta não começou.');
          return NextResponse.json(r);
        }
        const sources = cleanList(body.sources, SOURCES.length).filter(s => SOURCES.includes(s as Source)) as Source[];
        const r = await startCollect(user.id, n.id, sources.length ? sources : (n.market_sources as Source[]), n.market_queries, sc);
        if (!r.started.length) return fail(r.errors[0] || 'Nenhuma fonte escolhida.');
        return NextResponse.json(r);
      }
      case 'market_cross': {
        const b = await base();
        return NextResponse.json({ reading: await marketCross(user.id, b) });
      }
      case 'plan': {
        const input = String(body.input || '').trim();
        if (input.length < 8) return fail('Descreva o que vai ser testado (produto, mecanismo, público).');
        const b = await loadBase(user.id, { niche: String(body.niche || ''), days: 90 });
        if ('empty' in b) return fail(b.reason);
        return NextResponse.json({ plan: await testPlan(user.id, b, input) });
      }
      default:
        return fail('Ação desconhecida.');
    }
  } catch (e: any) {
    return fail(errorOf(e), errorOf(e) === MIGRATION ? 409 : 500);
  }
}
