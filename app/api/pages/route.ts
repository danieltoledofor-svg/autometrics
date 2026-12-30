import { NextResponse, after } from 'next/server';
import { createHash } from 'crypto';
import { supabaseAdmin, getRequestUser, encryptSecret, decryptSecret, appUrl } from '@/lib/googleAds/server';
import { isOwner } from '@/lib/owner';
import { askText, askImage, aiEnabled, openRouterBalance } from '@/lib/ai/openrouter';
import {
  fetchPage, absolutize, findVturb, replaceVturb, injectAutometrics, findTrackers, removeTrackers, titleOf, setTitle,
  flowScript, injectFlow, applyEdits, findLinks, brandOf, applyReplacements, findImages, swapUrls, splitAiPage, producerDigest, hostOf, safeUrl,
} from '@/lib/pages/html';
import { listSites, uploadFiles, safePath, type HostingerSite } from '@/lib/pages/hostinger';
import { VSL_TOKEN, tokenizeVsl, needsVsl, resolveVsl, needsLogo, resolveLogo, LOGO_TOKEN, folderFromLink, folderPath, folderSlug, pageAddress } from '@/lib/pages/funnel';
import { BUILT_IN, pageSkills, PAGE_MODELS, fallbackFor, systemPrompt, fixCopyright, AUDIT_FORMAT, REVISE_FORMAT, fixRequest, LANGS, headlinesPrompt, readJson, type Template } from '@/lib/pages/templates';

import { finishPage, hasPlace, imagePrompt, IMAGE_MODELS, IMAGES_PLAN, isBusy, numberBlocks, placeImages, RATIOS, removePlace, type PageImage, canMake, COMBINE, isCollage, MAX_REFS, MAX_REFS_PER_IMAGE, refsOf, type RefImage } from '@/lib/pages/images';
import { avoidRule, bannedOf, DEFAULT_RULES, findAvoid, hasAvoid, maskAvoid, namesOf, withDecisions, type Decisions, type PageRule, type Rule } from '@/lib/pages/avoid';
import { VSL_EXTRA } from '@/lib/pages/reading';
import { researchForCopy } from '@/lib/pages/niche';
import { trendsForCopy } from '@/lib/pages/trends';
import { collage, downloadImage, refForAi, storeImage } from '@/lib/pages/imageStore';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * Aba Páginas (só o dono do Autometrics, ver lib/owner.ts).
 *
 * GET  ?view=list            páginas, modelos, IAs e se a Hostinger está ligada
 * GET  ?id=…                 uma página com o HTML
 * GET  ?view=sites           sites da Hostinger
 * GET  ?view=cost            gasto da IA nas páginas + saldo do OpenRouter
 * POST { action, ... }       clone_read, clone_save, headlines, translate_headline, generate, revise, rewrite, undo, step, audit, fix, save, delete,
 *                            images_plan, images_generate, image_ref_add, image_ref_remove, image_set, image_save, image_remove,
 *                            template_save, template_delete, hosting_save, hosting_remove, publish,
 *                            rules_save (lista da conta), rules_decide (o que vale numa página),
 *                            link (bridge → VSL), vsl_address, publish_funnel (as duas de uma vez)
 */

async function owner(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return { error: NextResponse.json({ error: 'Faça login novamente.' }, { status: 401 }) };
  if (!isOwner(user.email)) return { error: NextResponse.json({ error: 'A aba Páginas está liberada só para a conta principal.' }, { status: 403 }) };
  return { user };
}

const MIGRATION = 'Rode migration_paginas.sql no Supabase (SQL Editor) para ligar a aba Páginas.';
const bad = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status });
const missingTable = (e: any) => /relation .* does not exist|schema cache|Could not find the table/i.test(e?.message || '');

/** As restrições de copy da conta: uma linha só em page_templates, com a lista em JSON. */
const RULES_KIND = 'restricoes';
async function loadRules(db: any, userId: string): Promise<Rule[]> {
  const { data, error } = await db.from('page_templates').select('instructions').eq('user_id', userId).eq('kind', RULES_KIND).limit(1);
  // Sem ler a lista, seguir com outra poderia citar o que foi proibido.
  if (error && !missingTable(error)) throw new Error('Não foi possível ler as suas restrições de copy. Tente de novo.');
  if (!data?.[0]) return DEFAULT_RULES;
  try { return JSON.parse(data[0].instructions); } catch { throw new Error('A lista de restrições guardada está com problema.'); }
}
const rulesFor = async (db: any, userId: string, inputs: any) => withDecisions(await loadRules(db, userId), inputs?.decisions);
const cleanDecisions = (d: any): Decisions => Object.fromEntries(Object.entries(d && typeof d === 'object' ? d : {}).filter(([, v]) => v === 'fora' || v === 'pode').slice(0, 100)) as Decisions;

/** Psicologia do público ligada à página. Apagada ou ainda em andamento: a página segue sem ela. */
async function researchOf(db: any, userId: string, id: any): Promise<string> {
  if (!id) return '';
  const { data } = await db.from('niche_research').select('report, evidence').eq('id', String(id)).eq('user_id', userId).maybeSingle();
  return data?.report ? `\n${researchForCopy(data.report, data.evidence || [])}` : '';
}

/** Tendências do nicho ligadas à página (term_readings, period 'paginas'). */
async function trendsOf(db: any, userId: string, id: any): Promise<string> {
  if (!id) return '';
  const { data } = await db.from('term_readings').select('content').eq('id', String(id)).eq('user_id', userId).eq('period', 'paginas').maybeSingle();
  return data?.content?.report ? `\n${trendsForCopy(data.content.report, data.content.items || [])}` : '';
}

async function userTemplates(db: any, userId: string): Promise<Template[]> {
  const { data } = await db.from('page_templates').select('*').eq('user_id', userId).order('updated_at', { ascending: false });
  return (data || []).filter((t: any) => t.kind !== RULES_KIND).map((t: any) => ({
    key: `user:${t.id}`, kind: t.kind, name: t.name, description: t.description || '', builtIn: false, instructions: t.instructions || '', html: t.html || null,
  }));
}

async function hostingToken(db: any, userId: string): Promise<string | null> {
  const { data } = await db.from('page_hosting').select('token_enc').eq('user_id', userId).maybeSingle();
  if (!data?.token_enc) return null;
  try { return decryptSecret(data.token_enc); } catch { return null; }
}

let priceCache: { at: number; map: Record<string, { input: number; output: number }> } | null = null;
async function prices() {
  if (priceCache && Date.now() - priceCache.at < 3600_000) return priceCache.map;
  try {
    const body = await fetch('https://openrouter.ai/api/v1/models', { signal: AbortSignal.timeout(15_000) }).then(r => r.json());
    const map: Record<string, { input: number; output: number }> = {};
    for (const m of body.data || []) map[m.id] = { input: Number(m.pricing?.prompt || 0) * 1e6, output: Number(m.pricing?.completion || 0) * 1e6 };
    priceCache = { at: Date.now(), map };
    return map;
  } catch { return priceCache?.map || {}; }
}

export async function GET(request: Request) {
  const own = await owner(request);
  if ('error' in own) return own.error;
  const db = supabaseAdmin();
  const url = new URL(request.url);
  const id = url.searchParams.get('id');
  const view = url.searchParams.get('view') || 'list';

  if (id) {
    const { data, error } = await db.from('pages').select('*').eq('id', id).eq('user_id', own.user.id).maybeSingle();
    if (error) return bad(missingTable(error) ? MIGRATION : error.message, 409);
    if (!data) return bad('Página não encontrada.', 404);
    // Se o servidor reiniciou no meio da escrita, a página não fica presa em "escrevendo".
    if (data.status === 'gerando' && Date.now() - new Date(data.updated_at).getTime() > 15 * 60_000) {
      const fix = { status: data.html ? 'pronta' : 'erro', notes: data.html ? 'A última mudança pedida à IA foi interrompida. A página ficou como estava.' : 'A escrita foi interrompida. Use "Escrever outra versão" para tentar de novo.' };
      await db.from('pages').update(fix).eq('id', id);
      Object.assign(data, fix);
    }
    // O outro lado do funil: a VSL desta página e as bridges que levam a ela.
    const cols = 'id, kind, name, status, html, notes, inputs, model, cost_usd, updated_at, domain, folder, published_url';
    const [{ data: vsl }, { data: bridges }] = await Promise.all([
      data.inputs?.vslPageId ? db.from('pages').select(cols).eq('id', data.inputs.vslPageId).eq('user_id', own.user.id).maybeSingle() : Promise.resolve({ data: null }),
      db.from('pages').select('id, name, status, published_url').eq('user_id', own.user.id).eq('inputs->>vslPageId', id).order('updated_at', { ascending: false }),
    ]);
    return NextResponse.json({ page: data, vsl: vsl || null, bridges: bridges || [], vslAddress: data.inputs?.ctaUrl || vsl?.published_url || '' });
  }

  if (view === 'sites') {
    const token = await hostingToken(db, own.user.id);
    if (!token) return NextResponse.json({ connected: false, sites: [] });
    try { return NextResponse.json({ connected: true, sites: await listSites(token) }); }
    catch (e: any) { return NextResponse.json({ connected: true, sites: [], error: e.message }); }
  }

  if (view === 'cost') {
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
    const { data } = await db.from('ai_usage').select('model, input_tokens, output_tokens, cost_usd, ok, error, created_at')
      .eq('user_id', own.user.id).eq('function', 'paginas').gte('created_at', monthStart).order('created_at', { ascending: false }).limit(2000);
    const rows = data || [];
    const byModel = new Map<string, { model: string; calls: number; errors: number; cost: number; tokens: number }>();
    for (const r of rows) {
      const cur = byModel.get(r.model) || { model: r.model, calls: 0, errors: 0, cost: 0, tokens: 0 };
      cur.calls++; if (!r.ok) cur.errors++;
      cur.cost += Number(r.cost_usd || 0); cur.tokens += Number(r.input_tokens || 0) + Number(r.output_tokens || 0);
      byModel.set(r.model, cur);
    }
    const { data: allMonth } = await db.from('ai_usage').select('cost_usd').gte('created_at', monthStart).limit(20000);
    return NextResponse.json({
      month: { cost: rows.reduce((s, r) => s + Number(r.cost_usd || 0), 0), calls: rows.length, errors: rows.filter(r => !r.ok).length },
      allFunctions: (allMonth || []).reduce((s, r) => s + Number(r.cost_usd || 0), 0),
      byModel: [...byModel.values()].sort((a, b) => b.cost - a.cost),
      recent: rows.slice(0, 25),
      balance: await openRouterBalance(),
    });
  }

  const [{ data: pages, error }, mine, { data: host }, price, rules] = await Promise.all([
    db.from('pages').select('id, kind, status, name, source_url, template_key, model, cost_usd, domain, folder, published_url, published_at, created_at, updated_at, vsl_id:inputs->>vslPageId, flow:inputs->>flow, copy_ok:inputs->>copyOk, images_ok:inputs->>imagesOk, data_ok:inputs->>dataOk')
      .eq('user_id', own.user.id).order('updated_at', { ascending: false }).limit(300),
    userTemplates(db, own.user.id),
    db.from('page_hosting').select('updated_at').eq('user_id', own.user.id).maybeSingle(),
    prices(),
    loadRules(db, own.user.id),
  ]);
  if (error) return bad(missingTable(error) ? MIGRATION : error.message, 409);
  return NextResponse.json({
    ai: aiEnabled(),
    pages: pages || [],
    templates: [...BUILT_IN, ...mine].map(t => ({ key: t.key, kind: t.kind, name: t.name, description: t.description, builtIn: t.builtIn, hasHtml: !!t.html, size: (t.instructions || '').length + (t.html || '').length })),
    models: PAGE_MODELS.map(m => ({ ...m, price: price[m.id] || null })),
    imageModels: IMAGE_MODELS.map(({ params: _p, ...m }) => m),
    rules,
    hosting: { connected: !!host, since: host?.updated_at || null },
    trackingTag: `<script src="${appUrl()}/am.js" data-uid="${own.user.id}" async></script>`,
  });
}

export async function POST(request: Request) {
  const own = await owner(request);
  if ('error' in own) return own.error;
  const uid = own.user.id;
  const db = supabaseAdmin();
  const body = await request.json().catch(() => ({}));
  const action = String(body.action || '');

  try {
    switch (action) {
      // ── Clonador ───────────────────────────────────────────────────────────────
      case 'clone_read': {
        let html = String(body.html || '');
        let base = String(body.url || '').trim();
        if (base) base = safeUrl(base);
        if (!html) {
          if (!base) return bad('Cole o endereço da página ou o HTML dela.');
          const got = await fetchPage(base);
          html = got.html; base = got.finalUrl;
        }
        if (base) html = absolutize(html, base);
        const vturb = findVturb(html).map(p => p.text.slice(0, 400));
        return NextResponse.json({
          html,
          sourceUrl: base || null,
          title: titleOf(html),
          brand: brandOf(html),
          domain: hostOf(base),
          vturb,
          trackers: findTrackers(html),
          links: findLinks(html),
          images: findImages(html).length,
          size: html.length,
        });
      }
      case 'clone_save': {
        let html = String(body.html || '');
        if (!html) return bad('Leia a página antes de clonar.');
        const pairs = (Array.isArray(body.replacements) ? body.replacements : []).filter((p: any) => p && typeof p.from === 'string');
        const rep = applyReplacements(html, pairs);
        html = rep.html;
        html = removeTrackers(html, Array.isArray(body.removeTrackers) ? body.removeTrackers : []);
        let vturbReplaced = null as boolean | null;
        if (String(body.vturb || '').trim()) { const r = replaceVturb(html, String(body.vturb)); html = r.html; vturbReplaced = r.replaced; }
        if (String(body.title || '').trim()) html = setTitle(html, String(body.title).trim());
        html = injectAutometrics(html, uid, appUrl());
        const row = {
          user_id: uid, kind: body.kind === 'ecom' ? 'ecom' : 'clone', name: String(body.name || body.title || 'Página clonada').slice(0, 200),
          html, source_url: body.sourceUrl || null, inputs: { replacements: pairs, removeTrackers: body.removeTrackers || [], vturb: !!body.vturb },
        };
        const { data, error } = await db.from('pages').insert(row).select('id').single();
        if (error) return bad(missingTable(error) ? MIGRATION : error.message, 409);
        return NextResponse.json({ id: data.id, counts: rep.counts, vturbReplaced });
      }

      // ── Headlines ───────────────────────────────────────────────────────────────
      case 'headlines': {
        if (!aiEnabled()) return bad('A chave do OpenRouter não está configurada no servidor.');
        const inputs = body.inputs || {};
        const kind = ['bridge', 'vsl', 'advertorial'].includes(body.kind) ? String(body.kind) : 'bridge';
        if (!String(inputs.niche || '').trim()) return bad('Informe o nicho antes de criar as headlines.');
        const model = PAGE_MODELS.some(m => m.id === body.model) ? String(body.model) : PAGE_MODELS[0].id;
        const { data: bridge } = kind === 'vsl' && inputs.bridgePageId ? await db.from('pages').select('html').eq('id', inputs.bridgePageId).eq('user_id', uid).maybeSingle() : { data: null };
        const rules = await rulesFor(db, uid, inputs);
        const banned = bannedOf(rules);
        const avoid = (Array.isArray(body.avoid) ? body.avoid : []).slice(0, 30).map((x: any) => `- ${String(x).slice(0, 300)}`);
        const line = (label: string, v: any) => (String(v || '').trim() ? `- ${label}: ${String(v).trim().slice(0, 3000)}` : '');
        const res = await askText({
          fn: 'paginas', userId: uid, models: [model, fallbackFor(model)], maxTokens: 8000, temperature: 0.9,
          system: `${headlinesPrompt(kind, String(inputs.lang || 'en'), BUILT_IN.find(t => t.key === 'skill-master-copywriter')!.instructions)}\n\n${avoidRule(rules, inputs.notes)}`,
          user: maskAvoid([
            line('Nicho / condição', inputs.niche), line('Produto (não cite na headline)', inputs.product), line('País / público', inputs.audience),
            line('Dor', inputs.pain), line('Linha de solução', inputs.solution), line('Palavras-chave da campanha', inputs.keywords), line('Ângulo desejado', inputs.angle),
            ...VSL_EXTRA.map(x => line(`${x.label} (lido da VSL)`, inputs[x.key])),
            line('Pedido do usuário para estas headlines (tem prioridade)', body.request),
            avoid.length ? `\nJá foram criadas e não agradaram. Traga ideias novas:\n${avoid.join('\n')}` : '',
            bridge?.html ? `\nTexto da bridge que leva a esta página:\n${plainText(bridge.html).slice(0, 8000)}` : '',
            await researchOf(db, uid, inputs.researchId), await trendsOf(db, uid, inputs.trendId),
            inputs.transcript ? `\nTranscrição da VSL:\n${String(inputs.transcript).slice(0, 100000)}` : '',
          ].filter(Boolean).join('\n'), banned),
        });
        const text = (v: any) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, 600);
        const options = (readJson(res.text)?.options || []).map((o: any) => ({ angle: text(o.angle) || 'opção', headline: text(o.headline), sub: text(o.sub), headlinePt: text(o.headline_pt), subPt: text(o.sub_pt) })).filter((o: any) => o.headline && o.sub && !hasAvoid(`${o.headline} ${o.sub}`, banned)).slice(0, 5);
        if (!options.length) return bad('A IA respondeu fora do formato. Tente de novo ou escolha outra IA.', 502);
        return NextResponse.json({ options, model: res.model, cost: res.cost });
      }
      case 'translate_headline': {
        if (!aiEnabled()) return bad('A chave do OpenRouter não está configurada no servidor.');
        const headline = String(body.headline || '').trim().slice(0, 600), sub = String(body.sub || '').trim().slice(0, 600);
        if (!headline) return bad('Escreva a headline antes de traduzir.');
        const model = PAGE_MODELS.some(m => m.id === body.model) ? String(body.model) : PAGE_MODELS[0].id;
        const res = await askText({
          fn: 'paginas', userId: uid, models: [model, fallbackFor(model)], maxTokens: 4000, temperature: 0.2,
          system: `Traduza a headline e a subheadline para ${LANGS[String(body.lang)] || LANGS.pt}. Fiel ao sentido, natural para um nativo e com a mesma força. Não acrescente nada. Se a subheadline vier vazia, devolva vazia. Responda SÓ com JSON válido: {"headline":"...","sub":"..."}`,
          user: JSON.stringify({ headline, sub }),
        });
        const out = readJson(res.text);
        if (!out?.headline) return bad('A IA respondeu fora do formato. Tente de novo ou escolha outra IA.', 502);
        return NextResponse.json({ headline: String(out.headline).trim(), sub: sub ? String(out.sub || '').trim() : '', cost: res.cost });
      }

      // ── Criador com IA ─────────────────────────────────────────────────────────
      case 'generate': {
        if (!aiEnabled()) return bad('A chave do OpenRouter não está configurada no servidor.');
        const inputs = body.inputs || {};
        const all = [...BUILT_IN, ...(await userTemplates(db, uid))];
        const t = all.find(x => x.key === body.template);
        if (!t || t.kind === 'skill') return bad('Escolha um modelo de página.');
        const skills = pageSkills(all);
        const lang = String(inputs.lang || 'en');
        inputs.decisions = cleanDecisions(inputs.decisions);
        const model = PAGE_MODELS.some(m => m.id === body.model) ? String(body.model) : PAGE_MODELS[0].id;

        if (String(inputs.flowScript || '').trim() && !flowScript(inputs.flowScript)) return bad('O script da FlowTracking não parece completo. Copie de <script até </script> e cole de novo.');
        const name = String(inputs.name || t.name).slice(0, 200);
        for (const k of ['headline', 'subheadline']) inputs[k] = String(inputs[k] || '').replace(/\s+/g, ' ').trim().slice(0, 600);
        let data = inputs;
        if (t.kind === 'vsl') data = vslInputs(inputs);
        if (t.kind === 'bridge') {
          // Etapa 1 do funil: só a copy. Logo, link e rastreamento entram depois, sem chamar a IA de novo.
          const { data: target } = inputs.vslPageId ? await db.from('pages').select('id').eq('id', inputs.vslPageId).eq('user_id', uid).maybeSingle() : { data: null };
          data = { ...bridgeInputs(inputs), vslPageId: target?.id || '', flow: true, copyOk: false, imagesOk: false, dataOk: false };
        }
        const { data: row, error } = await db.from('pages').insert({
          user_id: uid, kind: t.kind, name, html: '', status: 'gerando', notes: `Escrevendo com ${model}…`, template_key: t.key, model,
          inputs: { ...data, transcript: String(data.transcript || '').slice(0, 100000), comments: String(data.comments || '').slice(0, 15000) },
        }).select('id').single();
        if (error) return bad(missingTable(error) ? MIGRATION : error.message, 409);

        // Bridge ainda sem VSL no ar da ferramenta: a ligação já aparece enquanto a IA escreve.
        const { data: bridge } = t.kind === 'vsl' && data.bridgePageId ? await db.from('pages').select('id, html, inputs').eq('id', data.bridgePageId).eq('user_id', uid).maybeSingle() : { data: null };
        if (bridge && needsVsl(bridge.html)) {
          const { data: old } = bridge.inputs?.vslPageId ? await db.from('pages').select('status').eq('id', bridge.inputs.vslPageId).eq('user_id', uid).maybeSingle() : { data: null };
          if (!old || old.status === 'erro') await db.from('pages').update({ inputs: { ...bridge.inputs, vslPageId: row.id, vslSkip: false } }).eq('id', bridge.id);
        }
        // A IA leva alguns minutos: escreve em segundo plano e a tela acompanha pelo status.
        after(async () => {
          const out = await writeRow({ db, uid, id: row.id, t, skills, lang, model, inputs: data });
          if (out && bridge) {
            const r = await linkPages(db, uid, bridge.id, row.id).catch((e: any) => ({ error: e.message }));
            if (!('ok' in r)) await db.from('pages').update({ notes: `${out.notes}\n\nAviso: a bridge ainda não aponta para esta página. Abra a bridge, vá em Funil e escolha qual link é o botão.` }).eq('id', row.id);
          }
        });
        return NextResponse.json({ id: row.id, status: 'gerando' });
      }

      // ── Revisão da copy ─────────────────────────────────────────────────────────
      // revise: troca só os trechos pedidos. fix: o mesmo, com os pontos marcados na auditoria.
      // rewrite: escreve tudo de novo com os mesmos dados.
      case 'fix':
      case 'revise':
      case 'rewrite': {
        if (!aiEnabled()) return bad('A chave do OpenRouter não está configurada no servidor.');
        const { data: page } = await db.from('pages').select('*').eq('id', body.id).eq('user_id', uid).maybeSingle();
        if (!page) return bad('Página não encontrada.', 404);
        if (page.status === 'gerando') return bad('A IA já está escrevendo esta página.');
        let request = String(body.request || '').trim().slice(0, 4000);
        const points = (Array.isArray(body.points) ? body.points : []).slice(0, 30)
          .map((x: any) => ({ ...(page.inputs?.audit?.pontos || []).find((p: any) => p.id === x.id), correcao: String(x.correcao || '').trim().slice(0, 4000) })).filter((p: any) => p.id && p.correcao);
        if (action === 'fix') {
          if (!points.length && request.length < 4) return bad('Marque pelo menos um ponto ou escreva o que corrigir.');
          request = fixRequest(points, request);
        }
        if (action === 'revise' && request.length < 4) return bad('Diga o que você quer mudar na copy.');
        const model = PAGE_MODELS.some(m => m.id === (body.model || page.model)) ? String(body.model || page.model) : PAGE_MODELS[0].id;
        const all = [...BUILT_IN, ...(await userTemplates(db, uid))];
        const t = all.find(x => x.key === page.template_key);
        if (action === 'rewrite' && !t) return bad('O modelo desta página não existe mais. Crie uma página nova.');

        const rules = await rulesFor(db, uid, page.inputs);
        const { error } = await db.from('pages').update({ status: 'gerando', updated_at: new Date().toISOString() }).eq('id', page.id);
        if (error) return bad(error.message, 500);
        after(async () => {
          try {
            const { points: result, ...out }: any = action !== 'rewrite'
              ? await reviseHtml({ uid, model, html: page.html, request, rules, notes: page.inputs?.notes })
              : await writePage({ db, uid, t: t!, skills: pageSkills(all), lang: String(page.inputs?.lang || 'en'), model, inputs: { ...page.inputs, notes: [page.inputs?.notes, request && `PEDIDO MAIS RECENTE (vale acima dos outros campos, inclusive do título): ${request}`].filter(Boolean).join('\n') } });
            await patchPage(db, uid, page.id, cur => {
              const inputs = { ...cur.inputs, previous: page.html, ...(cur.inputs.flow ? { copyOk: false } : {}) };
              if (action === 'rewrite') { delete inputs.audit; if (inputs.flow) inputs.imagesOk = false; }   // texto novo: a auditoria e os lugares das imagens não valem mais
              if (action === 'fix' && inputs.audit) inputs.audit = {
                ...inputs.audit, last: { text: out.notes, cost: out.cost_usd, model: out.model },
                pontos: inputs.audit.pontos.map((p: any) => {
                  const n = points.findIndex((x: any) => x.id === p.id);
                  if (n < 0) return p;
                  const r = result?.[n + 1];
                  return { ...p, correcao: points[n].correcao, status: !r?.done ? 'nao' : r.missed ? 'parte' : 'feito' };
                }),
              };
              return { ...out, inputs, cost_usd: Number(cur.cost_usd || 0) + out.cost_usd, status: 'pronta' };
            });
          } catch (e: any) {
            const notes = `A mudança não foi feita, e a página ficou como estava: ${e?.message || e}`;
            await patchPage(db, uid, page.id, cur => ({
              status: page.html ? 'pronta' : 'erro', notes,
              ...(action === 'fix' && cur.inputs.audit ? { inputs: { ...cur.inputs, audit: { ...cur.inputs.audit, last: { error: notes } } } } : {}),
            }));
          }
        });
        return NextResponse.json({ ok: true, status: 'gerando' });
      }
      case 'undo': {
        const { data: page } = await db.from('pages').select('html, inputs, status').eq('id', body.id).eq('user_id', uid).maybeSingle();
        if (!page?.inputs?.previous) return bad('Não há versão anterior desta página.');
        if (page.status === 'gerando') return bad('Espere a IA terminar.');
        // O rastreamento pode ter mudado depois da versão guardada.
        const html = injectAutometrics(injectFlow(page.inputs.previous, page.inputs.flowScript), uid, appUrl());
        // A versão anterior não tem as correções: os pontos da auditoria voltam a ficar abertos.
        const audit = page.inputs.audit && { ...page.inputs.audit, last: undefined, pontos: page.inputs.audit.pontos.map(({ status: _s, ...p }: any) => p) };
        const { error } = await db.from('pages').update({ html, inputs: { ...page.inputs, audit, previous: page.html, ...(page.inputs.flow ? { copyOk: false } : {}) }, updated_at: new Date().toISOString() }).eq('id', body.id).eq('user_id', uid);
        if (error) return bad(error.message, 500);
        return NextResponse.json({ ok: true });
      }

      // ── Etapas da bridge ────────────────────────────────────────────────────────
      case 'step': {
        const { data: page } = await db.from('pages').select('html, inputs, status').eq('id', body.id).eq('user_id', uid).maybeSingle();
        if (!page) return bad('Página não encontrada.', 404);
        if (page.status !== 'pronta') return bad('Espere a página ficar pronta.');
        const patch: any = {};
        let html = page.html;
        if (body.step === 'copy') patch.copyOk = true;
        else if (body.step === 'imagens') patch.imagesOk = true;
        else if (body.step === 'vsl') { patch.vslSkip = true; patch.vslPageId = ''; }
        else if (body.step === 'dados') {
          const portal = String(body.portal || '').trim().slice(0, 120);
          if (!portal) return bad('Informe o nome da logo.');
          if (!String(body.ctaUrl || '').trim()) return bad('Informe o link dos botões.');
          const raw = String(body.flowScript || '').trim();
          if (raw && !flowScript(raw)) return bad('O script da FlowTracking não parece completo. Copie de <script até </script> e cole de novo.');
          Object.assign(patch, { domain: String(body.domain || '').trim().slice(0, 200), portal, ctaUrl: safeUrl(String(body.ctaUrl)), flowScript: raw, dataOk: true });
          if (raw) html = injectFlow(html, raw);
          else if (page.inputs?.flowScript) html = removeTrackers(html, ['flowtracking']);
          html = injectAutometrics(html, uid, appUrl());
        } else return bad('Etapa desconhecida.');
        const { error } = await db.from('pages').update({ html, inputs: { ...(page.inputs || {}), ...patch }, updated_at: new Date().toISOString() }).eq('id', body.id).eq('user_id', uid);
        if (error) return bad(error.message, 500);
        return NextResponse.json({ ok: true });
      }
      case 'audit': {
        const { data: page } = await db.from('pages').select('html, notes, inputs').eq('id', body.id).eq('user_id', uid).maybeSingle();
        if (!page) return bad('Página não encontrada.', 404);
        const skill = BUILT_IN.find(t => t.key === 'skill-auditoria-copy')!;
        const copy = BUILT_IN.find(t => t.key === 'skill-master-copywriter')!;
        const model = PAGE_MODELS.some(m => m.id === body.model) ? String(body.model) : 'google/gemini-3.8-flash';
        const text = resolveLogo(page.html, page.inputs?.portal || '').replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 40000);
        const i = page.inputs || {};
        const rules = await rulesFor(db, uid, i);
        const banned = bannedOf(rules);
        const line = (label: string, v: any) => (String(v || '').trim() ? `- ${label}: ${String(v).trim().slice(0, 1500)}` : '');
        const res = await askText({
          fn: 'paginas', userId: uid, models: [model, fallbackFor(model)], maxTokens: 12000, temperature: 0.4,
          system: `${skill.instructions}\n\n---\n\n${copy.instructions}\n\n---\n\n${BUILT_IN.find(t => t.key === 'guia-copy-auditoria')!.instructions}\n\n---\n\nA página já está pronta e vem a seguir; não faça perguntas. ${AUDIT_FORMAT}\n\n${avoidRule(rules, i.notes)}\n\nConfira a página contra essas proibições e observações, uma a uma. Cada nome proibido ou observação não cumprida é um ponto de gravidade alta. Nunca sugira incluir um nome proibido, nem nas correções nem nos ganchos.`,
          user: [
            line('Nicho', i.niche), line('Público', i.audience), line('Cluster: dor', i.pain), line('Cluster: linha de solução', i.solution), line('Palavras-chave', i.keywords),
            ...VSL_EXTRA.map(x => line(`${x.label} (lido da VSL)`, i[x.key])),
            i.transcript ? maskAvoid(`\nTranscrição da VSL (para conferir a congruência):\n${String(i.transcript).slice(0, 40000)}`, banned) : '',
            maskAvoid(await researchOf(db, uid, i.researchId), banned),
            `\nTexto da página:\n\n${text}`,
          ].filter(Boolean).join('\n'),
        });
        const s = (v: any, n = 1500) => (typeof v === 'string' ? v : '').trim().slice(0, n);
        const out = readJson(res.text);
        const rewrite = (names: string) => `Reescreva este trecho sem citar ${names} e sem alusão. A frase tem de continuar natural.`;
        const fromAi = (Array.isArray(out?.pontos) ? out.pontos : []).slice(0, 15).map((p: any, n: number) => ({ titulo: s(p.titulo, 200) || `Ponto ${n + 1}`, gravidade: ['alta', 'media', 'baixa'].includes(s(p.gravidade).normalize('NFD').replace(/[\u0300-\u036f]/g, '')) ? s(p.gravidade).normalize('NFD').replace(/[\u0300-\u036f]/g, '') : 'media',
          secao: s(p.secao, 120), trecho: s(p.trecho), problema: s(p.problema), correcao: s(p.correcao, 4000), correcaoPt: s(p.correcao_pt, 4000),
        })).map((p: any) => (hasAvoid(p.correcao, banned) ? { ...p, correcao: rewrite('os nomes proibidos'), correcaoPt: '' } : p));
        // Os nomes proibidos não dependem da IA: a página é conferida palavra por palavra.
        const same = (v: string) => v.replace(/\s+/g, ' ').toLowerCase();
        const missed = findAvoid(resolveLogo(page.html, i.portal || ''), banned).filter(h => !fromAi.some((p: any) => p.correcao && p.trecho && hasAvoid(p.trecho, banned) && (same(h.trecho).includes(same(p.trecho)) || same(p.trecho).includes(same(h.trecho)))));
        const byText = new Map<string, string[]>();
        for (const h of missed) byText.set(h.trecho, [...(byText.get(h.trecho) || []), h.term]);
        const pontos = [
          ...[...byText].slice(0, 15).map(([trecho, names]) => ({
            titulo: `Cita o que você proibiu: ${names.join(', ')}`, gravidade: 'alta', secao: '', trecho, problema: 'Está marcado como “Não citar” nas restrições desta página.', correcao: rewrite(names.join(', ')), correcaoPt: '',
          })),
          ...fromAi,
        ].map((p, n) => ({ id: `p${n + 1}`, ...p }));
        const audit = {
          nota: Number.isFinite(Number(out?.nota)) ? Number(out.nota) : null, resumo: s(out?.resumo), pontos,
          ganchos: (Array.isArray(out?.ganchos) ? out.ganchos : []).slice(0, 5).map((g: any) => ({ tipo: s(g.tipo, 60), texto: s(g.texto, 600), pt: s(g.pt, 600) })).filter((g: any) => g.texto && !hasAvoid(g.texto, banned)),
          texto: pontos.length ? '' : res.text.trim().slice(0, 12000), model: res.model, cost: res.cost, at: new Date().toISOString(),
        };
        await patchPage(db, uid, String(body.id), cur => ({ inputs: { ...cur.inputs, audit } }));
        return NextResponse.json({ audit });
      }

      // ── Imagens ─────────────────────────────────────────────────────────────────
      case 'images_plan': {
        if (!aiEnabled()) return bad('A chave do OpenRouter não está configurada no servidor.');
        const { data: page } = await db.from('pages').select('html, inputs, status').eq('id', body.id).eq('user_id', uid).maybeSingle();
        if (!page?.html) return bad('Página não encontrada.', 404);
        if (page.status === 'gerando') return bad('Espere a IA terminar de escrever a página.');
        const list: PageImage[] = page.inputs?.images || [];
        if (list.some(isBusy)) return bad('Espere as imagens que estão sendo criadas.');
        // Lugar vazio sai para a IA escolher de novo; imagem que já está na página fica.
        const keep = list.filter(x => x.url && hasPlace(page.html, x));
        const clean = list.filter(x => !keep.includes(x)).reduce((h, x) => removePlace(h, x.id), page.html as string);
        const { text, blocks } = numberBlocks(clean);
        if (text.length > 250_000) return bad('A página é grande demais para a IA escolher os lugares. Troque as imagens uma a uma, na lista de imagens que já estão nela.');
        const model = 'google/gemini-3.8-flash';
        const res = await askText({
          fn: 'paginas', userId: uid, models: [model, fallbackFor(model)], maxTokens: 10000, temperature: 0.6, system: IMAGES_PLAN,
          user: [
            page.inputs?.audience && `Público: ${page.inputs.audience}`,
            keep.length ? `Já têm imagem (não repita): ${keep.map(x => x.label).join('; ')}` : '',
            String(body.request || '').trim() && `Pedido do usuário (tem prioridade): ${String(body.request).trim().slice(0, 1500)}`,
            `\nHTML:\n${text}`,
          ].filter(Boolean).join('\n'),
        });
        const cut = (v: any, n: number) => String(v || '').trim().slice(0, n);
        const wanted = (readJson(res.text)?.images || []).slice(0, 8).map((x: any, n: number) => ({
          n: Number(x.n), where: String(x.where || ''),
          image: { id: `${Date.now().toString(36)}${n}`, label: cut(x.label, 80) || `Imagem ${n + 1}`, mode: 'lugar', ratio: RATIOS.includes(x.ratio) ? x.ratio : '16:9', alt: cut(x.alt, 300), caption: cut(x.caption, 300), prompt: cut(x.prompt, 2000) } as PageImage,
        })).filter((x: any) => x.image.prompt);
        const placed = placeImages(clean, blocks, wanted);
        if (!placed.images.length) return bad(keep.length ? 'A IA não achou outro lugar bom para imagem nesta página.' : 'A IA não indicou lugares que existam na página. Tente de novo.', 502);
        let changed = false;
        await patchPage(db, uid, String(body.id), cur => {
          if (cur.html !== page.html) { changed = true; return {}; }
          return { html: placed.html, inputs: { ...cur.inputs, images: [...keep, ...placed.images] }, cost_usd: Number(cur.cost_usd || 0) + res.cost };
        });
        return changed ? bad('A página mudou enquanto a IA escolhia os lugares. Tente de novo.', 409) : NextResponse.json({ ok: true, added: placed.images.length, cost: res.cost });
      }
      case 'images_generate': {
        if (!aiEnabled()) return bad('A chave do OpenRouter não está configurada no servidor.');
        const m = IMAGE_MODELS.find(x => x.id === body.model) || IMAGE_MODELS[0];
        const ids: string[] = (Array.isArray(body.slots) ? body.slots : []).map(String).slice(0, 10);
        let jobs: PageImage[] = [];
        let library: RefImage[] = [];
        await patchPage(db, uid, String(body.id), cur => {
          const images: PageImage[] = cur.inputs.images || [];
          library = cur.inputs.refs || [];
          jobs = images.filter(x => ids.includes(x.id) && canMake(x, library) && !isBusy(x));
          return { inputs: { ...cur.inputs, images: images.map(x => (jobs.includes(x) ? { ...x, busy: Date.now(), error: undefined } : x)) } };
        });
        if (!jobs.length) return bad('Descreva a imagem antes de criar. Para a colagem, escolha pelo menos duas referências.');
        after(async () => {
          const one = async (job: PageImage) => {
            let cost = 0;
            try {
              const refs = refsOf(job, library);
              const exact = isCollage(job, library);
              const made = exact ? { bytes: await collage(refs.map(r => r.url), job.ratio), cost: 0 }
                : await askImage({ fn: 'paginas', userId: uid, model: m.id, prompt: imagePrompt(job.prompt, refs.length, job.combine), ratio: job.ratio, params: m.params, refs: await Promise.all(refs.map(r => refForAi(r.url))) });
              cost = made.cost;
              const file = await storeImage(db, uid, String(body.id), made.bytes);
              await patchPage(db, uid, String(body.id), cur => ({ inputs: withImage(cur.inputs, job.id, { ...file, model: exact ? 'Colagem' : m.label, cost }), cost_usd: Number(cur.cost_usd || 0) + cost }));
            } catch (e: any) {
              await patchPage(db, uid, String(body.id), cur => ({ inputs: editImage(cur.inputs, job.id, { busy: undefined, error: String(e?.message || e).slice(0, 300) }), cost_usd: Number(cur.cost_usd || 0) + cost })).catch(() => {});
            }
          };
          for (let n = 0; n < jobs.length; n += 3) await Promise.all(jobs.slice(n, n + 3).map(one));
        });
        return NextResponse.json({ ok: true, count: jobs.length });
      }
      // Referências: imagens do usuário que servem de base para as que serão criadas.
      case 'image_ref_add': {
        const { data: page } = await db.from('pages').select('inputs').eq('id', body.id).eq('user_id', uid).maybeSingle();
        if (!page) return bad('Página não encontrada.', 404);
        const full = `Cabem até ${MAX_REFS} referências por página. Apague uma para enviar outra.`;
        if ((page.inputs?.refs || []).length >= MAX_REFS) return bad(full);
        const file = await storeImage(db, uid, String(body.id), body.data
          ? new Uint8Array(Buffer.from(String(body.data).replace(/^data:[^,]*,/, ''), 'base64')) : await downloadImage(String(body.url || '')));
        const ref: RefImage = { id: crypto.randomUUID().slice(0, 8), ...file };
        await patchPage(db, uid, String(body.id), cur => ({ inputs: { ...cur.inputs, refs: [...(cur.inputs.refs || []), ref].slice(0, MAX_REFS) } }));
        return NextResponse.json({ ref });
      }
      case 'image_ref_remove': {
        const ref = String(body.ref);
        await patchPage(db, uid, String(body.id), cur => ({ inputs: {
          ...cur.inputs, refs: (cur.inputs.refs || []).filter((r: RefImage) => r.id !== ref),
          images: (cur.inputs.images || []).map((x: PageImage) => (x.refs?.includes(ref) ? { ...x, refs: x.refs.filter(r => r !== ref) } : x)),
        } }));
        return NextResponse.json({ ok: true });
      }
      // Imagem do usuário: arquivo (base64), endereço, ou uma que já foi usada nesta página.
      case 'image_set': {
        const { data: page } = await db.from('pages').select('inputs').eq('id', body.id).eq('user_id', uid).maybeSingle();
        if (!page) return bad('Página não encontrada.', 404);
        const old = (page.inputs?.gallery || []).find((g: any) => g.url === body.reuse);
        const file = old || (body.data
          ? await storeImage(db, uid, String(body.id), new Uint8Array(Buffer.from(String(body.data).replace(/^data:[^,]*,/, ''), 'base64')))
          : await storeImage(db, uid, String(body.id), await downloadImage(String(body.url || ''))));
        // Imagem que já estava no HTML: a troca ganha um item próprio.
        const from = String(body.from || '');
        const slot = from ? `t${createHash('sha1').update(from).digest('hex').slice(0, 10)}` : String(body.slot);
        await patchPage(db, uid, String(body.id), cur => {
          const images: PageImage[] = cur.inputs.images || [];
          const inputs = from && !images.some(x => x.id === slot)
            ? { ...cur.inputs, images: [...images, { id: slot, label: 'Imagem trocada', mode: 'troca', from, ratio: '16:9', alt: '', caption: '', prompt: '' }] } : cur.inputs;
          return { inputs: withImage(inputs, slot, { url: file.url, w: file.w, h: file.h, model: undefined, cost: undefined }) };
        });
        return NextResponse.json({ ok: true });
      }
      case 'image_save': {
        const patch: Partial<PageImage> = {};
        for (const [k, n] of [['prompt', 2000], ['alt', 300], ['caption', 300]] as const) if (typeof body[k] === 'string') patch[k] = body[k].trim().slice(0, n);
        if (RATIOS.includes(body.ratio)) patch.ratio = body.ratio;
        if (Array.isArray(body.refs)) patch.refs = [...new Set<string>(body.refs.map(String))].slice(0, MAX_REFS_PER_IMAGE);
        if (COMBINE.some(c => c.key === body.combine)) patch.combine = body.combine;
        await patchPage(db, uid, String(body.id), cur => ({ inputs: editImage(cur.inputs, String(body.slot), patch) }));
        return NextResponse.json({ ok: true });
      }
      case 'image_remove': {
        const slot = String(body.slot);
        await patchPage(db, uid, String(body.id), cur => {
          if (body.only === 'imagem') return { inputs: editImage(cur.inputs, slot, { url: undefined, w: undefined, h: undefined, busy: undefined, error: undefined }) };
          return { html: removePlace(cur.html, slot), inputs: { ...cur.inputs, images: (cur.inputs.images || []).filter((x: PageImage) => x.id !== slot) } };
        });
        return NextResponse.json({ ok: true });
      }

      // ── Páginas salvas ─────────────────────────────────────────────────────────
      case 'save': {
        const patch: any = { updated_at: new Date().toISOString() };
        if (typeof body.name === 'string' && body.name.trim()) patch.name = body.name.trim().slice(0, 200);
        if (typeof body.html === 'string' && body.html.trim()) patch.html = injectAutometrics(body.html, uid, appUrl());
        const { error } = await db.from('pages').update(patch).eq('id', body.id).eq('user_id', uid);
        if (error) return bad(error.message, 500);
        return NextResponse.json({ ok: true });
      }
      case 'duplicate': {
        const { data: page } = await db.from('pages').select('*').eq('id', body.id).eq('user_id', uid).maybeSingle();
        if (!page) return bad('Página não encontrada.', 404);
        const { id: _id, created_at: _c, updated_at: _u, domain: _d, folder: _f, published_url: _p, published_at: _pa, ...rest } = page;
        const { data, error } = await db.from('pages').insert({ ...rest, name: `${page.name} (cópia)`, cost_usd: 0 }).select('id').single();
        if (error) return bad(error.message, 500);
        return NextResponse.json({ id: data.id });
      }
      // ── Funil: bridge ligada à página da VSL ────────────────────────────────────
      case 'link': return NextResponse.json(await linkPages(db, uid, String(body.id), String(body.vslId || ''), String(body.from || '')));
      case 'vsl_address': {
        const { data: page } = await db.from('pages').select('inputs').eq('id', body.id).eq('user_id', uid).maybeSingle();
        if (!page) return bad('Página não encontrada.', 404);
        const address = String(body.address || '').trim() ? safeUrl(String(body.address)) : '';
        const { error } = await db.from('pages').update({ inputs: { ...(page.inputs || {}), ctaUrl: address } }).eq('id', body.id).eq('user_id', uid);
        if (error) return bad(error.message, 500);
        return NextResponse.json({ address });
      }
      case 'delete': {
        // Bridges ligadas a esta VSL ficam com o último endereço conhecido, para o botão não quebrar.
        const { data: gone } = await db.from('pages').select('published_url').eq('id', body.id).eq('user_id', uid).maybeSingle();
        for (const b of await bridgesOf(db, uid, String(body.id))) {
          await db.from('pages').update({ inputs: { ...b.inputs, vslPageId: '', ctaUrl: b.inputs.ctaUrl || gone?.published_url || '' } }).eq('id', b.id);
        }
        const { error } = await db.from('pages').delete().eq('id', body.id).eq('user_id', uid);
        if (error) return bad(error.message, 500);
        return NextResponse.json({ ok: true });
      }

      // ── Restrições de copy ──────────────────────────────────────────────────────
      case 'rules_save': {
        const used = new Set<string>();
        const rules: Rule[] = (Array.isArray(body.rules) ? body.rules : []).slice(0, 60)
          .map((r: any, n: number) => ({ id: String(r.id || '').slice(0, 40) || `r${Date.now().toString(36)}${n}`, label: String(r.label || '').trim().slice(0, 200), terms: String(r.terms || '').trim().slice(0, 1500) }))
          .filter((r: Rule) => r.label && !used.has(r.id) && used.add(r.id));
        const row = { user_id: uid, kind: RULES_KIND, name: 'Restrições de copy', instructions: JSON.stringify(rules), updated_at: new Date().toISOString() };
        const { data: old, error: readError } = await db.from('page_templates').select('id').eq('user_id', uid).eq('kind', RULES_KIND).limit(1);
        if (readError) return bad(missingTable(readError) ? MIGRATION : readError.message, 409);
        const { error } = old?.[0] ? await db.from('page_templates').update(row).eq('id', old[0].id).eq('user_id', uid) : await db.from('page_templates').insert(row);
        if (error) return bad(error.message, 500);
        return NextResponse.json({ rules });
      }
      case 'rules_decide': {
        await patchPage(db, uid, String(body.id), cur => ({ inputs: { ...cur.inputs, decisions: { ...cur.inputs.decisions, ...cleanDecisions(body.decisions) } } }));
        return NextResponse.json({ ok: true });
      }

      // ── Modelos enviados pelo usuário ───────────────────────────────────────────
      case 'template_get': {
        const key = String(body.key || '');
        if (!key.startsWith('user:')) {
          const t = BUILT_IN.find(x => x.key === key);
          return t ? NextResponse.json({ template: t }) : bad('Modelo não encontrado.', 404);
        }
        const { data } = await db.from('page_templates').select('*').eq('id', key.slice(5)).eq('user_id', uid).maybeSingle();
        return data ? NextResponse.json({ template: { key, kind: data.kind, name: data.name, description: data.description, instructions: data.instructions, html: data.html, builtIn: false } }) : bad('Modelo não encontrado.', 404);
      }
      case 'template_save': {
        const kind = String(body.kind || '');
        if (!['bridge', 'vsl', 'advertorial', 'ecom', 'skill'].includes(kind)) return bad('Escolha o tipo do modelo.');
        if (!String(body.name || '').trim()) return bad('Dê um nome ao modelo.');
        if (!String(body.instructions || '').trim() && !String(body.html || '').trim()) return bad('Envie o HTML do modelo, as instruções, ou os dois.');
        const row = {
          user_id: uid, kind, name: String(body.name).trim().slice(0, 200), description: String(body.description || '').slice(0, 500),
          instructions: String(body.instructions || '') || null, html: String(body.html || '') || null, updated_at: new Date().toISOString(),
        };
        const id = String(body.key || '').startsWith('user:') ? String(body.key).slice(5) : null;
        const q = id ? db.from('page_templates').update(row).eq('id', id).eq('user_id', uid).select('id').single() : db.from('page_templates').insert(row).select('id').single();
        const { data, error } = await q;
        if (error) return bad(missingTable(error) ? MIGRATION : error.message, 409);
        return NextResponse.json({ key: `user:${data.id}` });
      }
      case 'template_delete': {
        const key = String(body.key || '');
        if (!key.startsWith('user:')) return bad('Os modelos padrão não podem ser apagados.');
        await db.from('page_templates').delete().eq('id', key.slice(5)).eq('user_id', uid);
        return NextResponse.json({ ok: true });
      }

      // ── Hostinger ──────────────────────────────────────────────────────────────
      case 'hosting_save': {
        const token = String(body.token || '').trim();
        if (token.length < 20) return bad('Cole o token da API da Hostinger.');
        const sites = await listSites(token);              // confere o token antes de guardar
        const { error } = await db.from('page_hosting').upsert({ user_id: uid, provider: 'hostinger', token_enc: encryptSecret(token), updated_at: new Date().toISOString() });
        if (error) return bad(missingTable(error) ? MIGRATION : error.message, 409);
        return NextResponse.json({ ok: true, sites });
      }
      case 'hosting_remove': {
        await db.from('page_hosting').delete().eq('user_id', uid);
        return NextResponse.json({ ok: true });
      }
      case 'publish': {
        const token = await hostingToken(db, uid);
        if (!token) return bad('Ligue a Hostinger antes de publicar.');
        const { data: page } = await db.from('pages').select('*').eq('id', body.id).eq('user_id', uid).maybeSingle();
        if (!page) return bad('Página não encontrada.', 404);
        const site = (await listSites(token)).find(s => s.domain === body.domain);
        if (!site) return bad('Esse domínio não está na sua Hostinger.');
        const folder = safePath(folderPath(String(body.folder || '')));

        if (needsLogo(page.html) && !page.inputs?.portal) return bad('Falta o nome da logo. Preencha na etapa Dados da página.');
        let html = finishPage(page.html, page.inputs);
        if (needsVsl(html)) {
          const { data: vsl } = page.inputs?.vslPageId ? await db.from('pages').select('published_url').eq('id', page.inputs.vslPageId).eq('user_id', uid).maybeSingle() : { data: null };
          const address = page.inputs?.ctaUrl || vsl?.published_url;
          if (!address) return bad('A página da VSL desta bridge ainda não tem endereço. Na parte Funil, publique as duas juntas ou informe o endereço da VSL.');
          html = resolveVsl(html, address);
        }
        if (!body.confirm) {
          const q = await takenBy(db, uid, site.domain, folder, [page.id]);
          if (q) return NextResponse.json({ confirm: q });
        }
        const out = await publishPage({ db, uid, token, site, page, folder, html, copyImages: body.copyImages !== false });
        return NextResponse.json({ ...out, staleBridges: await vslMoved(db, uid, page, out.url) });
      }
      case 'publish_funnel': {
        const token = await hostingToken(db, uid);
        if (!token) return bad('Ligue a Hostinger antes de publicar.');
        const { data: bridge } = await db.from('pages').select('*').eq('id', body.id).eq('user_id', uid).maybeSingle();
        const { data: vsl } = bridge?.inputs?.vslPageId ? await db.from('pages').select('*').eq('id', bridge.inputs.vslPageId).eq('user_id', uid).maybeSingle() : { data: null };
        if (!bridge || !vsl) return bad('Ligue uma página da VSL a esta bridge antes de publicar as duas.');
        for (const p of [bridge, vsl]) if (p.status !== 'pronta' || !p.html) return bad(`A página "${p.name}" ainda não está pronta.`);
        for (const p of [bridge, vsl]) if (needsLogo(p.html) && !p.inputs?.portal) return bad(`Falta o nome da logo da página "${p.name}".`);
        if (!needsVsl(bridge.html)) return bad('O botão desta bridge tem um endereço fixo no HTML. Ligue a VSL de novo na parte Funil.');
        const site = (await listSites(token)).find(s => s.domain === body.domain);
        if (!site) return bad('Esse domínio não está na sua Hostinger.');
        const folder = safePath(folderPath(String(body.folder || '')));
        // A VSL fica sempre dentro da pasta da bridge: bkgsoda/ e bkgsoda/vsl/.
        const vslFolder = safePath(`${folder}/${folderSlug(String(body.vslFolder || '')) || 'vsl'}`);
        if (!body.confirm) {
          const q = [await takenBy(db, uid, site.domain, folder, [bridge.id]), await takenBy(db, uid, site.domain, vslFolder, [vsl.id])].filter(Boolean).join('\n\n');
          if (q) return NextResponse.json({ confirm: q });
        }
        // Primeiro a VSL: a bridge nunca entra no ar apontando para um endereço vazio.
        const copyImages = body.copyImages !== false;
        const outVsl = await publishPage({ db, uid, token, site, page: vsl, folder: vslFolder, html: finishPage(vsl.html, vsl.inputs), copyImages });
        const stale = await vslMoved(db, uid, vsl, outVsl.url, bridge.id);
        try {
          const outBridge = await publishPage({ db, uid, token, site, page: bridge, folder, html: resolveVsl(finishPage(bridge.html, bridge.inputs), outVsl.url), copyImages });
          return NextResponse.json({ bridge: outBridge, vsl: outVsl, staleBridges: stale });
        } catch (e: any) { return bad(`A VSL subiu (${outVsl.url}), mas a bridge não: ${e?.message || e}`, 502); }
      }
      default:
        return bad('Ação desconhecida.');
    }
  } catch (e: any) {
    return bad(e?.message || 'Erro inesperado.', 500);
  }
}

/**
 * Lê a página e grava a mudança, uma por vez para cada página: as imagens
 * ficam prontas quase juntas e uma gravação não pode apagar a outra.
 */
const queue = new Map<string, Promise<unknown>>();
function patchPage(db: any, uid: string, id: string, change: (cur: any) => any): Promise<void> {
  const run = async () => {
    const { data } = await db.from('pages').select('html, inputs, cost_usd').eq('id', id).eq('user_id', uid).maybeSingle();
    if (!data) throw new Error('Página não encontrada.');
    const { error } = await db.from('pages').update({ ...change({ ...data, inputs: data.inputs || {} }), updated_at: new Date().toISOString() }).eq('id', id).eq('user_id', uid);
    if (error) throw new Error(error.message);
  };
  const next = (queue.get(id) || Promise.resolve()).catch(() => {}).then(run);
  queue.set(id, next);
  next.catch(() => {}).finally(() => { if (queue.get(id) === next) queue.delete(id); });
  return next;
}
const editImage = (inputs: any, slot: string, patch: Partial<PageImage>) => ({ ...inputs, images: (inputs.images || []).map((x: PageImage) => (x.id === slot ? { ...x, ...patch } : x)) });
/** Imagem nova no lugar; todas ficam na galeria da página, para voltar a uma anterior sem pagar de novo. */
const withImage = (inputs: any, slot: string, file: Partial<PageImage>) => ({
  ...editImage(inputs, slot, { ...file, busy: undefined, error: undefined }),
  gallery: [{ url: file.url, w: file.w, h: file.h }, ...(inputs.gallery || []).filter((g: any) => g.url !== file.url)].slice(0, 40),
});

/** Na bridge, o formulário não leva os campos da VSL (o player iria parar dentro da bridge). */
const bridgeInputs = ({ vturb, ctaMode, pitchTime, advertorialUrl, producerUrl, checkout2, checkout3, checkout6, bridgePageId, otoUrl, ...rest }: any) => rest;
const vslInputs = ({ ctaUrl, otoUrl, vslPageId, ...rest }: any) => rest;

async function bridgesOf(db: any, uid: string, vslId: string): Promise<any[]> {
  const { data } = await db.from('pages').select('id, name, inputs, published_url').eq('user_id', uid).eq('inputs->>vslPageId', vslId);
  return data || [];
}

/** Liga a bridge à VSL: o endereço fixo do botão vira a marca. Sem achar o botão, devolve os links para o usuário escolher. */
async function linkPages(db: any, uid: string, bridgeId: string, vslId: string, from = ''): Promise<{ ok: true } | { links: { url: string; text: string; count: number }[] }> {
  const { data } = await db.from('pages').select('id, html, status, inputs, published_url').eq('user_id', uid).in('id', [bridgeId, vslId]);
  const bridge = data?.find((p: any) => p.id === bridgeId);
  if (!bridge || bridgeId === vslId || !data.some((p: any) => p.id === vslId)) throw new Error('Página não encontrada.');
  const vsl = data.find((p: any) => p.id === vslId);
  if (bridge.status !== 'pronta') throw new Error('Espere a bridge ficar pronta para ligar a página da VSL.');
  let html = bridge.html;
  if (!needsVsl(html)) {
    const r = tokenizeVsl(html, from || bridge.inputs?.ctaUrl || '');
    if (!r.count) return { links: findLinks(html) };
    html = r.html;
  }
  // O link informado continua valendo, a não ser que a VSL já tenha endereço ou a bridge apontasse para outra VSL.
  const swapped = !bridge.inputs?.flow && bridge.inputs?.vslPageId && bridge.inputs.vslPageId !== vslId;
  const ctaUrl = vsl.published_url || swapped ? '' : from || bridge.inputs?.ctaUrl || '';
  const { error } = await db.from('pages').update({ html, inputs: { ...(bridge.inputs || {}), vslPageId: vslId, vslSkip: false, ctaUrl }, updated_at: new Date().toISOString() }).eq('id', bridgeId);
  if (error) throw new Error(error.message);
  return { ok: true };
}

/** A VSL ganhou endereço pelo Autometrics: ele passa a valer nas bridges ligadas. Devolve as que estão no ar com o endereço antigo. */
async function vslMoved(db: any, uid: string, vsl: any, url: string, except = ''): Promise<string[]> {
  const stale: string[] = [];
  const bare = (u?: string) => String(u || '').replace(/\/+$/, '');
  for (const b of await bridgesOf(db, uid, vsl.id)) {
    const before = b.inputs.ctaUrl || vsl.published_url;
    // Publicada dentro da pasta de uma bridge: as outras ligadas guardam o link da própria pasta.
    if (except && b.id !== except && folderFromLink(b.inputs.ctaUrl).includes('/')) continue;
    if (b.inputs.ctaUrl) await db.from('pages').update({ inputs: { ...b.inputs, ctaUrl: '' } }).eq('id', b.id);
    if (b.id !== except && b.published_url && bare(before) !== bare(url)) stale.push(b.name);
  }
  return stale;
}

/** Outra página já publicada nesse endereço: só segue com confirmação. */
async function takenBy(db: any, uid: string, domain: string, folder: string, ids: string[]): Promise<string> {
  const { data } = await db.from('pages').select('id, name').eq('user_id', uid).eq('domain', domain).eq('folder', folder);
  const other = (data || []).find((p: any) => !ids.includes(p.id));
  if (other) return `A página "${other.name}" já está publicada em ${domain}/${folder}/. Publicar esta no lugar dela?`;
  if (data?.length) return '';
  // Pode haver uma página subida por fora do Autometrics nessa pasta (comum em /vsl/).
  const live = await fetch(pageAddress(domain, folder), { headers: { 'User-Agent': 'Mozilla/5.0 Autometrics' }, signal: AbortSignal.timeout(10_000) }).catch(() => null);
  return live?.ok ? `Já existe uma página no ar em ${domain}/${folder}/ que não foi publicada pelo Autometrics. Substituir por esta?` : '';
}

/** Sobe uma página (e as imagens dela) para a pasta do domínio e guarda o endereço. */
async function publishPage({ db, uid, token, site, page, folder, html: source, copyImages }: { db: any; uid: string; token: string; site: HostingerSite; page: any; folder: string; html: string; copyImages: boolean }) {
  let html = injectAutometrics(source, uid, appUrl());
  const files: { path: string; bytes: Uint8Array }[] = [];
  const skipped: string[] = [];
  if (copyImages) {
    const urls = findImages(html).filter(u => hostOf(u) !== site.domain.replace(/^www\./, '')).slice(0, 150);
    const map: Record<string, string> = {};
    let total = 0;
    const take = async (u: string) => {
      try {
        const res = await fetch(safeUrl(u), { headers: { 'User-Agent': 'Mozilla/5.0 Autometrics' }, signal: AbortSignal.timeout(20_000) });
        const type = res.headers.get('content-type') || '';
        if (!res.ok || !/^image\//i.test(type)) { skipped.push(u); return; }
        const buf = new Uint8Array(await res.arrayBuffer());
        if (buf.byteLength > 8_000_000 || total + buf.byteLength > 80_000_000) { skipped.push(u); return; }
        total += buf.byteLength;
        const ext = (/image\/(png|jpe?g|gif|webp|avif|svg|x-icon|vnd\.microsoft\.icon)/i.exec(type)?.[1] || 'img').replace('jpeg', 'jpg').replace(/svg.*/, 'svg').replace(/x-icon|vnd\.microsoft\.icon/, 'ico');
        const name = `assets/${createHash('sha1').update(u).digest('hex').slice(0, 14)}.${ext}`;
        map[u] = name;
        files.push({ path: `${folder}/${name}`, bytes: buf });
      } catch { skipped.push(u); }
    };
    for (let i = 0; i < urls.length; i += 6) await Promise.all(urls.slice(i, i + 6).map(take));
    html = swapUrls(html, map);
  }
  files.push({ path: `${folder}/index.html`, bytes: new TextEncoder().encode(html) });
  await uploadFiles(token, site, files);

  const url = pageAddress(site.domain, folder);
  const now = new Date().toISOString();
  await db.from('pages').update({ domain: site.domain, folder, published_url: url, published_at: now, updated_at: now }).eq('id', page.id);
  return { url, images: files.length - 1, skipped: skipped.length };
}

/** Só o texto que o leitor vê. */
const plainText = (html: string) => html.replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

/** Escreve a página e guarda o resultado na linha dela. */
async function writeRow({ id, ...job }: { db: any; uid: string; id: string; t: Template; skills: Template[]; lang: string; model: string; inputs: any }) {
  try {
    const out = await writePage(job);
    await job.db.from('pages').update({ ...out, status: 'pronta', updated_at: new Date().toISOString() }).eq('id', id);
    return out;
  } catch (e: any) {
    await job.db.from('pages').update({ status: 'erro', notes: `A IA não conseguiu escrever a página: ${e?.message || e}`, updated_at: new Date().toISOString() }).eq('id', id);
    return null;
  }
}

/** Ajuste pontual: a IA devolve só os trechos trocados, então scripts, player e layout ficam intactos. */
async function reviseHtml({ uid, model, html, request, rules, notes }: { uid: string; model: string; html: string; request: string; rules: PageRule[]; notes?: string }) {
  const banned = bannedOf(rules);
  const visible = html.replace(/<script\b[\s\S]*?<\/script\s*>/gi, '<!-- script -->');
  if (visible.length > 250_000) throw new Error('a página é grande demais para a IA. Mude o texto na parte HTML.');
  const res = await askText({
    fn: 'paginas', userId: uid, models: [model, fallbackFor(model)], maxTokens: 16000, temperature: 0.6,
    system: `${BUILT_IN.find(t => t.key === 'skill-master-copywriter')!.instructions.slice(0, 20000)}\n\n---\n\n${REVISE_FORMAT}\n\n${avoidRule(rules, notes)}`,
    user: `Pedido do usuário: ${request}\n\nHTML da página:\n\n${visible}`,
  });
  const r = applyEdits(html, res.text);
  if (!r.done) throw new Error('a IA não indicou trechos que existam na página. Escreva o pedido de outro jeito ou use "Escrever outra versão".');
  for (const mark of [VSL_TOKEN, LOGO_TOKEN]) if (html.includes(mark) && !r.html.includes(mark)) throw new Error('a mudança tiraria o link dos botões ou o nome da logo.');
  const missed = r.missed ? ` ${r.missed} não foram encontrados na página e ficaram de fora.` : '';
  const left = findAvoid(r.html, banned);
  const warn = left.length ? `\n\nAviso: a página ainda cita o que você não quer: ${namesOf(left)}. Use Auditar e corrigir.` : '';
  return { html: r.html, notes: `${r.notes}\n\nTrechos trocados: ${r.done}.${missed}${warn}`.trim(), model: res.model, cost_usd: res.cost, points: r.points };
}

/** Monta o pedido, chama a IA e devolve a página pronta (com VTurb e Autometrics). */
async function writePage({ db, uid, t, skills, lang, model, inputs }: { db: any; uid: string; t: Template; skills: Template[]; lang: string; model: string; inputs: any }) {
    // Página do produtor: texto e fotos reais para a IA (potes, preços).
    let producer = '';
    if (inputs.producerUrl) {
      try {
        const got = await fetchPage(String(inputs.producerUrl));
        const d = producerDigest(got.html, got.finalUrl);
        producer = `\n\n### Página do produtor (${got.finalUrl})\nTexto:\n${d.text}\n\nImagens (use só estas URLs para potes e produto):\n${d.images.join('\n')}`;
      } catch (e: any) { producer = `\n\n(Não foi possível abrir a página do produtor: ${e.message})`; }
    }
    // Bridge que já existe (para a VSL continuar o gancho e as cores).
    let bridge = '';
    if (inputs.bridgePageId) {
      const { data } = await db.from('pages').select('name, html').eq('id', inputs.bridgePageId).eq('user_id', uid).maybeSingle();
      if (data?.html) bridge = `\n\n### Bridge page que leva a esta página (${data.name}), com a copy já aprovada pelo usuário — continue o gancho e use a mesma paleta\n\`\`\`html\n${resolveLogo(resolveVsl(removeTrackers(data.html, ['flowtracking']), '#'), inputs.portal || '').slice(0, 30000)}\n\`\`\``;
    }
    // VSL que já existe (para a bridge falar do mesmo assunto, com as mesmas cores).
    if (inputs.vslPageId) {
      const { data } = await db.from('pages').select('name, html').eq('id', inputs.vslPageId).eq('user_id', uid).maybeSingle();
      if (data?.html) {
        const css = (data.html.match(/<style\b[\s\S]*?<\/style>/gi) || []).join('\n').slice(0, 4000);
        const text = data.html.replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 8000);
        bridge = `\n\n### Página da VSL que esta bridge abre (${data.name}) — prepare o leitor para ela: mesmo mecanismo, mesma promessa e mesma paleta, sem repetir o título nem entregar a resposta do vídeo\nTexto: ${text}\n\nCSS:\n${css}`;
      }
    }
    const token = t.kind === 'bridge';

    const rules = await rulesFor(db, uid, inputs);
    const banned = bannedOf(rules);
    const field = (label: string, v: any) => (v && String(v).trim() ? `- ${label}: ${String(v).trim()}` : '');
    const user = maskAvoid([
      `Crie a página "${String(inputs.name || t.name)}" (${t.kind}).`,
      '',
      '### Dados do formulário',
      field('Nicho / condição', inputs.niche),
      field('Produto', inputs.product),
      field('Nome da logo (nome do site: escreva exatamente assim no cabeçalho, no rodapé e onde citar o site)', token ? `${LOGO_TOKEN} (escreva exatamente assim, inteiro e num elemento só; o sistema troca pelo nome)` : inputs.portal),
      field('Título principal da página (h1): use EXATAMENTE este texto, sem mudar nada', inputs.headline),
      field('Subtítulo logo abaixo do título: use EXATAMENTE este texto, sem mudar nada', inputs.subheadline),
      field('Domínio do site (só referência; não invente links com ele)', inputs.domain),
      field('País / público', inputs.audience),
      field('Cluster semântico — DOR (sintoma, medo)', inputs.pain),
      field('Cluster semântico — LINHA DE SOLUÇÃO (clínica, natural, caseira…)', inputs.solution),
      field('Palavras-chave da campanha', inputs.keywords),
      field('Ângulo / gancho desejado', inputs.angle),
      ...VSL_EXTRA.map(x => field(`${x.label} (lido da VSL e conferido pelo usuário)`, inputs[x.key])),
      field('Link do botão (CTA) — página da VSL', token ? `${VSL_TOKEN} (escreva exatamente assim no href de TODOS os botões; o sistema troca pelo endereço)` : inputs.ctaUrl),
      field('Modo do CTA da VSL', inputs.ctaMode === 'B' ? 'B — potes na página, revelados no pitch' : inputs.ctaMode === 'A' ? 'A — botão dentro do player da VTurb' : ''),
      field('Tempo do pitch (mm:ss)', inputs.pitchTime),
      field('URL do advertorial (back-redirect e exit-intent)', inputs.advertorialUrl),
      field('URL da OTO (destino do advertorial)', inputs.otoUrl),
      field('Checkout 2 potes', inputs.checkout2),
      field('Checkout 3 potes', inputs.checkout3),
      field('Checkout 6 potes', inputs.checkout6),
      field('Especialista / autoridade', inputs.expert),
      field('Player da VTurb', inputs.vturb ? 'o usuário enviou o código — use {{VTURB_EMBED}}' : ''),
      inputs.transcript ? `\n### Transcrição da VSL\n${String(inputs.transcript).slice(0, 100000)}` : '\n(Sem transcrição da VSL: use o nicho, o cluster e o ângulo.)',
      await researchOf(db, uid, inputs.researchId),
      await trendsOf(db, uid, inputs.trendId),
      inputs.comments ? `\n### Comentários reais do público\n${String(inputs.comments).slice(0, 15000)}` : '',
      producer,
      bridge,
    ].filter(Boolean).join('\n'), banned);

    const res = await askText({ fn: 'paginas', userId: uid, system: systemPrompt(t, skills, lang, avoidRule(rules, inputs.notes)), user, models: [model, fallbackFor(model)], maxTokens: 20000, temperature: 0.75 });
    const parts = splitAiPage(res.text);
    if (!/<html|<body|<!DOCTYPE/i.test(parts.html)) throw new Error('A IA não devolveu uma página HTML. Tente de novo ou escolha outra IA.');
    let html = fixCopyright(parts.html);
    let vturbNote = '';
    if (String(inputs.vturb || '').trim()) {
      const r = replaceVturb(html, String(inputs.vturb));
      html = r.html;
      if (!r.replaced) vturbNote = '\n\nAviso: a IA não marcou o lugar do player; o código da VTurb foi colocado logo abaixo do título. Confira.';
    } else if (html.includes('{{VTURB_EMBED}}')) {
      html = html.split('{{VTURB_EMBED}}').join('<!-- cole aqui o código do player da VTurb -->');
      vturbNote = '\n\nAviso: falta o código da VTurb. O lugar do player está marcado no HTML.';
    }
    // Conferência palavra por palavra: se um nome proibido passou, a própria IA troca o trecho antes de entregar.
    let extraCost = 0;
    const hits = findAvoid(html, banned);
    if (hits.length) {
      const fixed = await reviseHtml({ uid, model, html, rules, notes: inputs.notes, request: `Tire da página todos os nomes proibidos: ${namesOf(hits)}. Reescreva cada trecho para a frase continuar natural, sem o nome e sem alusão a ele:\n${hits.slice(0, 25).map(h => `- ${h.trecho}`).join('\n')}` }).catch(() => null);
      if (fixed) { html = fixed.html; extraCost = fixed.cost_usd; }
      const left = findAvoid(html, banned);
      vturbNote += left.length ? `\n\nAviso: a página ainda cita o que você não quer: ${namesOf(left)}. Use Auditar e corrigir.` : `\n\nA IA tinha citado ${namesOf(hits)}; os trechos foram reescritos sem isso.`;
    }
    if (token && !needsVsl(html)) vturbNote += '\n\nAviso: a IA não deixou os botões prontos para o link. Peça "Escrever outra versão" ou coloque {{URL_DA_VSL}} no href dos botões, na parte HTML.';
    if (token && !needsLogo(html)) vturbNote += '\n\nAviso: a IA não marcou o lugar da logo. Peça "Escrever outra versão" ou coloque {{NOME_DA_LOGO}} no cabeçalho, na parte HTML.';
    const plain = (x: string) => plainText(x).replace(/&amp;/g, '&').replace(/&(?:#39|rsquo|lsquo);|[’‘]/g, "'").replace(/&(?:quot|ldquo|rdquo);|[“”]/g, '"').replace(/\s+/g, '').toLowerCase();   // sem espaços: o destaque em <em> não conta como mudança
    for (const [label, v] of [['headline', inputs.headline], ['subheadline', inputs.subheadline]]) if (v && !plain(html).includes(plain(v).trim())) vturbNote += `\n\nAviso: a IA mudou a ${label} que você escolheu. Confira o topo da página.`;
    html = injectAutometrics(injectFlow(html, inputs.flowScript), uid, appUrl());
    const cut = res.finish === 'length' ? '\n\nAviso: a resposta bateu no limite de tamanho e pode ter vindo cortada no fim. Confira o rodapé ou gere de novo.' : '';
    const fellBack = res.model !== model ? `\n\nA IA escolhida (${model}) falhou; a página foi escrita pela reserva (${res.model}).` : '';
    const notes = `${parts.notes}${vturbNote}${cut}${fellBack}`.trim();
    return { html, notes, model: res.model, cost_usd: res.cost + extraCost };
}
