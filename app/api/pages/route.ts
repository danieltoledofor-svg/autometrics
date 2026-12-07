import { NextResponse, after } from 'next/server';
import { createHash } from 'crypto';
import { supabaseAdmin, getRequestUser, encryptSecret, decryptSecret, appUrl } from '@/lib/googleAds/server';
import { isOwner } from '@/lib/owner';
import { askText, aiEnabled, openRouterBalance } from '@/lib/ai/openrouter';
import {
  fetchPage, absolutize, findVturb, replaceVturb, injectAutometrics, findTrackers, removeTrackers, titleOf, setTitle,
  findLinks, brandOf, applyReplacements, findImages, swapUrls, splitAiPage, producerDigest, hostOf, safeUrl,
} from '@/lib/pages/html';
import { listSites, uploadFiles, safePath } from '@/lib/pages/hostinger';
import { BUILT_IN, PAGE_MODELS, fallbackFor, systemPrompt, AUDIT_FORMAT, type Template } from '@/lib/pages/templates';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * Aba Páginas (só o dono do Autometrics, ver lib/owner.ts).
 *
 * GET  ?view=list            páginas, modelos, IAs e se a Hostinger está ligada
 * GET  ?id=…                 uma página com o HTML
 * GET  ?view=sites           sites da Hostinger
 * GET  ?view=cost            gasto da IA nas páginas + saldo do OpenRouter
 * POST { action, ... }       clone_read, clone_save, generate, audit, save, delete,
 *                            template_save, template_delete, hosting_save, hosting_remove, publish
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

async function userTemplates(db: any, userId: string): Promise<Template[]> {
  const { data } = await db.from('page_templates').select('*').eq('user_id', userId).order('updated_at', { ascending: false });
  return (data || []).map((t: any) => ({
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
    return NextResponse.json({ page: data });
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

  const [{ data: pages, error }, mine, { data: host }, price] = await Promise.all([
    db.from('pages').select('id, kind, status, name, source_url, template_key, model, cost_usd, domain, folder, published_url, published_at, created_at, updated_at')
      .eq('user_id', own.user.id).order('updated_at', { ascending: false }).limit(300),
    userTemplates(db, own.user.id),
    db.from('page_hosting').select('updated_at').eq('user_id', own.user.id).maybeSingle(),
    prices(),
  ]);
  if (error) return bad(missingTable(error) ? MIGRATION : error.message, 409);
  return NextResponse.json({
    ai: aiEnabled(),
    pages: pages || [],
    templates: [...BUILT_IN, ...mine].map(t => ({ key: t.key, kind: t.kind, name: t.name, description: t.description, builtIn: t.builtIn, hasHtml: !!t.html, size: (t.instructions || '').length + (t.html || '').length })),
    models: PAGE_MODELS.map(m => ({ ...m, price: price[m.id] || null })),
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

      // ── Criador com IA ─────────────────────────────────────────────────────────
      case 'generate': {
        if (!aiEnabled()) return bad('A chave do OpenRouter não está configurada no servidor.');
        const inputs = body.inputs || {};
        const all = [...BUILT_IN, ...(await userTemplates(db, uid))];
        const t = all.find(x => x.key === body.template);
        if (!t || t.kind === 'skill') return bad('Escolha um modelo de página.');
        const skills = all.filter(x => x.kind === 'skill' && x.key !== 'skill-auditoria-copy');
        const lang = String(inputs.lang || 'en');
        const model = PAGE_MODELS.some(m => m.id === body.model) ? String(body.model) : PAGE_MODELS[0].id;

        const name = String(inputs.name || t.name).slice(0, 200);
        const { data: row, error: insertError } = await db.from('pages').insert({
          user_id: uid, kind: t.kind, name, html: '', status: 'gerando', notes: `Escrevendo com ${model}…`, template_key: t.key, model,
          inputs: { ...inputs, transcript: inputs.transcript ? `${String(inputs.transcript).slice(0, 200)}…` : '', comments: inputs.comments ? '(enviados)' : '' },
        }).select('id').single();
        if (insertError) return bad(missingTable(insertError) ? MIGRATION : insertError.message, 409);

        // A IA leva alguns minutos: escreve em segundo plano e a tela acompanha pelo status.
        after(async () => {
          try {
            const out = await writePage({ db, uid, t, skills, lang, model, inputs });
            await db.from('pages').update({ ...out, status: 'pronta', updated_at: new Date().toISOString() }).eq('id', row.id);
          } catch (e: any) {
            await db.from('pages').update({ status: 'erro', notes: `A IA não conseguiu escrever a página: ${e?.message || e}`, updated_at: new Date().toISOString() }).eq('id', row.id);
          }
        });
        return NextResponse.json({ id: row.id, status: 'gerando' });
      }
      case 'audit': {
        const { data: page } = await db.from('pages').select('html, notes').eq('id', body.id).eq('user_id', uid).maybeSingle();
        if (!page) return bad('Página não encontrada.', 404);
        const audit = BUILT_IN.find(t => t.key === 'skill-auditoria-copy')!;
        const copy = BUILT_IN.find(t => t.key === 'skill-master-copywriter')!;
        const model = PAGE_MODELS.some(m => m.id === body.model) ? String(body.model) : 'google/gemini-3.8-flash';
        const text = page.html.replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 40000);
        const res = await askText({
          fn: 'paginas', userId: uid, models: [model, fallbackFor(model)], maxTokens: 5000, temperature: 0.4,
          system: `${audit.instructions}\n\n---\n\n${copy.instructions}\n\n---\n\nA página já está pronta e vem a seguir; não faça perguntas. ${AUDIT_FORMAT}`,
          user: `Texto da página:\n\n${text}`,
        });
        return NextResponse.json({ audit: res.text.trim(), model: res.model, cost: res.cost });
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
      case 'delete': {
        const { error } = await db.from('pages').delete().eq('id', body.id).eq('user_id', uid);
        if (error) return bad(error.message, 500);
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
        const { data: page } = await db.from('pages').select('id, html, domain, folder').eq('id', body.id).eq('user_id', uid).maybeSingle();
        if (!page) return bad('Página não encontrada.', 404);
        const sites = await listSites(token);
        const site = sites.find(s => s.domain === body.domain);
        if (!site) return bad('Esse domínio não está na sua Hostinger.');
        const folder = safePath(String(body.folder || '').toLowerCase().replace(/[^a-z0-9\-_/]/g, '-').replace(/-+/g, '-').replace(/^[-/]+|[-/]+$/g, ''));

        // Outra página já publicada nesse endereço: só segue com confirmação.
        if (!body.confirm) {
          const { data: taken } = await db.from('pages').select('id, name').eq('user_id', uid).eq('domain', site.domain).eq('folder', folder).neq('id', page.id).limit(1);
          if (taken?.length) return NextResponse.json({ confirm: `A página "${taken[0].name}" já está publicada em ${site.domain}/${folder}/. Publicar esta no lugar dela?` });
        }

        let html = injectAutometrics(page.html, uid, appUrl());
        const files: { path: string; bytes: Uint8Array }[] = [];
        const skipped: string[] = [];
        if (body.copyImages !== false) {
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

        const published = `https://${site.domain}/${folder}/`;
        await db.from('pages').update({ domain: site.domain, folder, published_url: published, published_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', page.id);
        return NextResponse.json({ url: published, images: files.length - 1, skipped: skipped.length });
      }
      default:
        return bad('Ação desconhecida.');
    }
  } catch (e: any) {
    return bad(e?.message || 'Erro inesperado.', 500);
  }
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
      if (data) bridge = `\n\n### Bridge page que leva a esta página (${data.name}) — continue o gancho e use a mesma paleta\n\`\`\`html\n${data.html.slice(0, 30000)}\n\`\`\``;
    }

    const field = (label: string, v: any) => (v && String(v).trim() ? `- ${label}: ${String(v).trim()}` : '');
    const user = [
      `Crie a página "${String(inputs.name || t.name)}" (${t.kind}).`,
      '',
      '### Dados do formulário',
      field('Nicho / condição', inputs.niche),
      field('Produto', inputs.product),
      field('Nome do portal / site', inputs.portal),
      field('País / público', inputs.audience),
      field('Cluster semântico — DOR (sintoma, medo)', inputs.pain),
      field('Cluster semântico — LINHA DE SOLUÇÃO (clínica, natural, caseira…)', inputs.solution),
      field('Palavras-chave da campanha', inputs.keywords),
      field('Ângulo / gancho desejado', inputs.angle),
      field('Link do botão (CTA) — página da VSL', inputs.ctaUrl),
      field('Modo do CTA da VSL', inputs.ctaMode === 'B' ? 'B — potes na página, revelados no pitch' : inputs.ctaMode === 'A' ? 'A — botão dentro do player da VTurb' : ''),
      field('Tempo do pitch (mm:ss)', inputs.pitchTime),
      field('URL do advertorial (back-redirect e exit-intent)', inputs.advertorialUrl),
      field('URL da OTO (destino do advertorial)', inputs.otoUrl),
      field('Checkout 2 potes', inputs.checkout2),
      field('Checkout 3 potes', inputs.checkout3),
      field('Checkout 6 potes', inputs.checkout6),
      field('Especialista / autoridade', inputs.expert),
      field('Player da VTurb', inputs.vturb ? 'o usuário enviou o código — use {{VTURB_EMBED}}' : ''),
      field('Observações', inputs.notes),
      inputs.transcript ? `\n### Transcrição da VSL\n${String(inputs.transcript).slice(0, 60000)}` : '\n(Sem transcrição da VSL: use o nicho, o cluster e o ângulo.)',
      inputs.comments ? `\n### Comentários reais do público\n${String(inputs.comments).slice(0, 15000)}` : '',
      producer,
      bridge,
    ].filter(Boolean).join('\n');

    const res = await askText({ fn: 'paginas', userId: uid, system: systemPrompt(t, skills, lang), user, models: [model, fallbackFor(model)], maxTokens: 20000, temperature: 0.75 });
    const parts = splitAiPage(res.text);
    if (!/<html|<body|<!DOCTYPE/i.test(parts.html)) throw new Error('A IA não devolveu uma página HTML. Tente de novo ou escolha outra IA.');
    let html = parts.html;
    let vturbNote = '';
    if (String(inputs.vturb || '').trim()) {
      const r = replaceVturb(html, String(inputs.vturb));
      html = r.html;
      if (!r.replaced) vturbNote = '\n\nAviso: a IA não marcou o lugar do player; o código da VTurb foi colocado logo abaixo do título. Confira.';
    } else if (html.includes('{{VTURB_EMBED}}')) {
      html = html.split('{{VTURB_EMBED}}').join('<!-- cole aqui o código do player da VTurb -->');
      vturbNote = '\n\nAviso: falta o código da VTurb. O lugar do player está marcado no HTML.';
    }
    html = injectAutometrics(html, uid, appUrl());
    const cut = res.finish === 'length' ? '\n\nAviso: a resposta bateu no limite de tamanho e pode ter vindo cortada no fim. Confira o rodapé ou gere de novo.' : '';
    const fellBack = res.model !== model ? `\n\nA IA escolhida (${model}) falhou; a página foi escrita pela reserva (${res.model}).` : '';
    const notes = `${parts.notes}${vturbNote}${cut}${fellBack}`.trim();
    return { html, notes, model: res.model, cost_usd: res.cost };
}
