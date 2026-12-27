/**
 * Mexidas no HTML das páginas (clonador e criador). Tudo por texto, sem montar
 * o DOM: a página tem de sair igual à original, byte a byte, fora o que foi trocado.
 */

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

/** Baixa a página como um navegador comum. Recusa endereços internos. */
export async function fetchPage(url: string): Promise<{ html: string; finalUrl: string }> {
  const u = safeUrl(url);
  const res = await fetch(u, {
    headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'en-US,en;q=0.9' },
    redirect: 'follow',
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`O site respondeu ${res.status} ao abrir a página.`);
  const type = res.headers.get('content-type') || '';
  if (type && !/html|text\/plain/i.test(type)) throw new Error('O endereço não é uma página HTML.');
  const html = await res.text();
  if (html.length > 6_000_000) throw new Error('A página é grande demais para clonar (mais de 6 MB).');
  return { html, finalUrl: res.url || u };
}

/** Aceita só http(s) para fora: nada de localhost nem rede interna. */
export function safeUrl(raw: string): string {
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`); } catch { throw new Error('Endereço inválido.'); }
  if (!/^https?:$/.test(u.protocol)) throw new Error('Use um endereço http ou https.');
  const h = u.hostname.toLowerCase();
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') || /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/.test(h) || h === '[::1]') {
    throw new Error('Endereço interno não é permitido.');
  }
  return u.toString();
}

export const hostOf = (url?: string | null) => { try { return new URL(url || '').hostname.replace(/^www\./, ''); } catch { return ''; } };

/** Troca endereços relativos por absolutos (a página vai morar em outro domínio). */
export function absolutize(html: string, base: string): string {
  let b: URL;
  try { b = new URL(base); } catch { return html; }
  const abs = (v: string) => {
    const t = v.trim();
    if (!t || /^(#|data:|mailto:|tel:|javascript:|about:|blob:|\{|\$)/i.test(t)) return v;
    try { return new URL(t.replace(/&amp;/g, '&'), b).toString(); } catch { return v; }
  };
  let out = html.replace(/<base\b[^>]*>/gi, '');
  out = out.replace(/(\s(?:src|href|poster|action|data-src|data-lazy-src|data-original|data-bg)\s*=\s*)(["'])(.*?)\2/gi,
    (_m, a, q, v) => `${a}${q}${abs(v)}${q}`);
  out = out.replace(/(\s(?:srcset|data-srcset)\s*=\s*)(["'])(.*?)\2/gi, (_m, a, q, v) =>
    `${a}${q}${v.split(',').map((part: string) => { const [u, ...rest] = part.trim().split(/\s+/); return [abs(u), ...rest].join(' '); }).join(', ')}${q}`);
  out = out.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/gi, (_m, q, v) => `url(${q}${abs(v)}${q})`);
  return out;
}

// ── VTurb ────────────────────────────────────────────────────────────────────

// Só o que carrega o player: o script de revelar a oferta no pitch (que cita
// "vturb-smartplayer" para achar o player) fica na página.
const VTURB_SRC = /converteai\.net|vturb\.com|cdn\.vturb/i;

/** Fim do elemento que abre em `start` (conta as tags de mesmo nome aninhadas). */
export function elementEnd(html: string, start: number, tag: string): number {
  const re = new RegExp(`<${tag}\\b|</${tag}\\s*>`, 'gi');
  re.lastIndex = start + 1;
  let depth = 1, m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    depth += m[0][1] === '/' ? -1 : 1;
    if (depth === 0) return m.index + m[0].length;
  }
  return -1;
}

/** Trechos do player da VTurb na página (player, scripts e preloads). */
export function findVturb(html: string): { start: number; end: number; text: string }[] {
  const parts: { start: number; end: number; text: string }[] = [];
  const push = (start: number, end: number) => { if (end > start && !parts.some(p => start < p.end && end > p.start)) parts.push({ start, end, text: html.slice(start, end) }); };
  let m: RegExpExecArray | null;
  const player = /<vturb-smartplayer\b[\s\S]*?<\/vturb-smartplayer\s*>/gi;
  while ((m = player.exec(html))) push(m.index, m.index + m[0].length);
  const old = /<div\b[^>]*\bid\s*=\s*["'](?:vid_|vid-)[^"']*["'][^>]*>/gi;               // embed antigo: <div id="vid_...">
  while ((m = old.exec(html))) { const end = elementEnd(html, m.index, 'div'); if (end > 0) push(m.index, end); }
  const script = /<script\b[^>]*>[\s\S]*?<\/script\s*>/gi;
  while ((m = script.exec(html))) if (VTURB_SRC.test(m[0])) push(m.index, m.index + m[0].length);
  const link = /<link\b[^>]*>/gi;
  while ((m = link.exec(html))) if (/converteai\.net/i.test(m[0])) push(m.index, m.index + m[0].length);
  return parts.sort((a, b) => a.start - b.start);
}

/**
 * Tira o player antigo e põe o código novo no lugar do primeiro trecho do
 * corpo (o player). Sem player na página, o código entra depois do primeiro <h1>.
 */
export function replaceVturb(html: string, embed: string): { html: string; replaced: boolean } {
  const code = embed.trim();
  if (!code) return { html, replaced: false };
  if (html.includes('{{VTURB_EMBED}}')) return { html: html.split('{{VTURB_EMBED}}').join(code), replaced: true };
  const parts = findVturb(html);
  const bodyStart = html.search(/<body\b/i);
  const anchor = parts.find(p => p.start > bodyStart && !/^<(script|link)\b/i.test(p.text)) || parts.find(p => p.start > bodyStart);
  let out = html;
  for (const p of [...parts].reverse()) out = out.slice(0, p.start) + (p === anchor ? code : '') + out.slice(p.end);
  if (anchor) return { html: out, replaced: true };
  const h1 = /<\/h1\s*>/i.exec(out);
  if (h1) return { html: out.slice(0, h1.index + h1[0].length) + '\n' + code + out.slice(h1.index + h1[0].length), replaced: false };
  return { html: out.replace(/<body\b[^>]*>/i, b => `${b}\n${code}`), replaced: false };
}

// ── Script do Autometrics ─────────────────────────────────────────────────────

export function autometricsTag(uid: string, base: string) {
  return `<script src="${base}/am.js" data-uid="${uid}" async></script>`;
}

/** Sempre um só script do Autometrics, com o código deste usuário, no fim do <head>. */
export function injectAutometrics(html: string, uid: string, base: string): string {
  const tag = autometricsTag(uid, base);
  const out = html.replace(/<script\b[^>]*\/am\.js[^>]*>\s*<\/script\s*>\s*/gi, '');
  if (/<\/head\s*>/i.test(out)) return out.replace(/<\/head\s*>/i, `${tag}\n</head>`);
  if (/<body\b[^>]*>/i.test(out)) return out.replace(/<body\b[^>]*>/i, b => `${tag}\n${b}`);
  return `${tag}\n${out}`;
}

// ── Rastreios do dono original ──────────────────────────────────────────────────

export const TRACKERS: { id: string; label: string; re: RegExp }[] = [
  { id: 'google', label: 'Google (gtag / Tag Manager / Analytics)', re: /googletagmanager\.com|google-analytics\.com|gtag\(|dataLayer\.push|GTM-[A-Z0-9]+/i },
  { id: 'facebook', label: 'Pixel do Facebook', re: /connect\.facebook\.net|fbq\(|facebook\.com\/tr\?/i },
  { id: 'tiktok', label: 'Pixel do TikTok', re: /analytics\.tiktok\.com|ttq\./i },
  { id: 'flowtracking', label: 'FlowTracking', re: /flowtracking|flow-tracking|ftsession/i },
  { id: 'clarity', label: 'Microsoft Clarity', re: /clarity\.ms/i },
  { id: 'hotjar', label: 'Hotjar', re: /hotjar/i },
  { id: 'utmify', label: 'Utmify', re: /utmify/i },
  { id: 'redtrack', label: 'RedTrack / Voluum / outros rastreadores', re: /redtrack|voluum|binom|keitaro|clickflare|everflow/i },
];

const BLOCKS = /<script\b[^>]*>[\s\S]*?<\/script\s*>|<noscript\b[^>]*>[\s\S]*?<\/noscript\s*>|<img\b[^>]*facebook\.com\/tr[^>]*>|<iframe\b[^>]*googletagmanager[^>]*>[\s\S]*?<\/iframe\s*>/gi;

export function findTrackers(html: string): { id: string; label: string; count: number }[] {
  const found = new Map<string, number>();
  for (const b of html.match(BLOCKS) || []) {
    if (/\/am\.js/.test(b)) continue;
    const t = TRACKERS.find(t => t.re.test(b));
    if (t) found.set(t.id, (found.get(t.id) || 0) + 1);
  }
  return TRACKERS.filter(t => found.has(t.id)).map(t => ({ id: t.id, label: t.label, count: found.get(t.id)! }));
}

export function removeTrackers(html: string, ids: string[]): string {
  if (!ids.length) return html;
  const list = TRACKERS.filter(t => ids.includes(t.id));
  return html.replace(BLOCKS, b => (/\/am\.js/.test(b) || !list.some(t => t.re.test(b)) ? b : ''));
}

/** Script da FlowTracking colado pelo usuário: só o comentário com o nome e as tags <script>. Vazio se não for dela. */
export function flowScript(raw?: string | null): string {
  const parts = String(raw || '').match(/<!--(?:(?!-->)[\s\S])*flow(?:(?!-->)[\s\S])*-->|<script\b[^>]*>[\s\S]*?<\/script\s*>/gi) || [];
  const flow = TRACKERS.find(t => t.id === 'flowtracking')!.re;
  return parts.some(p => /^<script/i.test(p) && flow.test(p)) ? parts.join('\n') : '';
}

/** Põe o script da FlowTracking no fim do <head>, no lugar de qualquer outro dela. */
export function injectFlow(html: string, raw?: string | null): string {
  const code = flowScript(raw);
  if (!code) return html;
  const out = removeTrackers(html, ['flowtracking']);
  if (/<\/head\s*>/i.test(out)) return out.replace(/<\/head\s*>/i, () => `${code}\n</head>`);
  if (/<body\b[^>]*>/i.test(out)) return out.replace(/<body\b[^>]*>/i, b => `<head>\n${code}\n</head>\n${b}`);
  return `${code}\n${out}`;
}

/**
 * Aplica as trocas pedidas à IA. Trecho que não existe, que se repete ou que mexe em script/player fica de fora.
 * O número em ===TROCAR 3=== diz a qual ponto do pedido a troca responde (points).
 */
export function applyEdits(html: string, answer: string): { html: string; done: number; missed: number; notes: string; points: Record<string, { done: number; missed: number }> } {
  const text = answer.replace(/\r/g, '');
  const re = /===TROCAR(?:[ \t]+(\d+))?[ \t]*===\n?([\s\S]*?)\n?===POR===\n?([\s\S]*?)\n?===FIM===/g;
  const notes = text.split('===TROCAR')[0].trim().slice(0, 1500);
  const guarded = /<\/?script\b|vturb|data-am-bg/i;
  const points: Record<string, { done: number; missed: number }> = {};
  const count = (n: string | undefined, k: 'done' | 'missed') => { if (n) (points[n] ||= { done: 0, missed: 0 })[k]++; };
  let out = html, done = 0, missed = 0, m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const from = m[2].trim();
    let to = m[3].trim();
    if (!from || guarded.test(from) || guarded.test(to)) { missed++; count(m[1], 'missed'); continue; }
    // Lugar de imagem dentro do trecho trocado: a marca continua na página.
    for (const place of from.match(/<!--am-img:[\w-]+-->/g) || []) if (!to.includes(place)) to += place;
    // Espaços e quebras de linha podem vir diferentes; o resto tem de ser idêntico.
    const loose = new RegExp(from.split(/\s+/).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'), 'g');
    const hits = [...out.matchAll(loose)];
    if (hits.length !== 1) { missed++; count(m[1], 'missed'); continue; }
    out = out.slice(0, hits[0].index!) + to + out.slice(hits[0].index! + hits[0][0].length);
    done++; count(m[1], 'done');
  }
  return { html: out, done, missed, notes, points };
}

// ── Leitura para o formulário ────────────────────────────────────────────────

const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');
const clean = (s: string) => decode(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

export function titleOf(html: string) {
  return clean((/<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [])[1] || '');
}

export function setTitle(html: string, title: string) {
  const t = title.replace(/</g, '&lt;');
  if (/<title\b[^>]*>[\s\S]*?<\/title>/i.test(html)) return html.replace(/<title\b[^>]*>[\s\S]*?<\/title>/i, `<title>${t}</title>`);
  if (/<head\b[^>]*>/i.test(html)) return html.replace(/<head\b[^>]*>/i, h => `${h}\n<title>${t}</title>`);
  return html;
}

/** Links clicáveis da página (CTAs, checkout, outras páginas), sem repetir. */
export function findLinks(html: string): { url: string; text: string; count: number }[] {
  const map = new Map<string, { url: string; text: string; count: number }>();
  const re = /<a\b[^>]*\bhref\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a\s*>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const url = m[2].trim();
    if (!/^https?:\/\//i.test(url)) continue;
    const cur = map.get(url);
    if (cur) { cur.count++; continue; }
    map.set(url, { url, text: clean(m[3]).slice(0, 80), count: 1 });
  }
  return [...map.values()].sort((a, b) => b.count - a.count).slice(0, 60);
}

/** Nome da marca/produto mais provável (para sugerir a troca). */
export function brandOf(html: string): string {
  const og = /<meta\b[^>]*property\s*=\s*["']og:site_name["'][^>]*content\s*=\s*["']([^"']+)["']/i.exec(html)
    || /<meta\b[^>]*content\s*=\s*["']([^"']+)["'][^>]*property\s*=\s*["']og:site_name["']/i.exec(html);
  if (og) return decode(og[1]).trim();
  return titleOf(html).split(/\s[|\-–—:]\s/)[0].trim().slice(0, 60);
}

/**
 * Troca textos na página inteira, menos nos endereços de imagens, CSS, fontes
 * e scripts: trocar o domínio antigo pelo novo não pode apontar a imagem para
 * um lugar onde ela não existe (ela é copiada na publicação).
 */
export function applyReplacements(html: string, pairs: { from: string; to: string }[]): { html: string; counts: number[] } {
  const kept: string[] = [];
  const keep = (u: string) => { kept.push(u); return `\u0000AM${kept.length - 1}\u0000`; };
  let out = html
    .replace(/<(?:img|source|video|audio|script|iframe)\b[^>]*>/gi, tag => tag.replace(/(\s(?:src|srcset|data-src|data-srcset|poster)\s*=\s*)(["'])(.*?)\2/gi, (_m, a, q, v) => `${a}${q}${keep(v)}${q}`))
    // <link> de arquivo (estilo, ícone, fonte) fica no site de origem; canonical, shortlink e feed recebem o domínio novo.
    .replace(/<link\b[^>]*>/gi, tag => /\srel\s*=\s*["']?(?:canonical|shortlink|alternate|amphtml)\b/i.test(tag)
      ? tag
      : tag.replace(/(\shref\s*=\s*)(["'])(.*?)\2/i, (_m, a, q, v) => `${a}${q}${keep(v)}${q}`))
    .replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/gi, (_m, q, v) => `url(${q}${keep(v)}${q})`);
  const counts = pairs.map(p => {
    const from = (p.from || '').trim();
    if (!from || from === p.to) return 0;
    const n = out.split(from).length - 1;
    out = out.split(from).join(p.to ?? '');
    return n;
  });
  out = out.replace(/\u0000AM(\d+)\u0000/g, (_m, i) => kept[Number(i)]);
  return { html: out, counts };
}

// ── Imagens (para copiar para a hospedagem) ─────────────────────────────────────

const IMG_EXT = /\.(png|jpe?g|gif|webp|avif|svg|ico)(\?|#|$)/i;

export function findImages(html: string): string[] {
  const set = new Set<string>();
  const add = (u: string) => { const t = decode(u.trim()); if (/^https?:\/\//i.test(t) && t.length < 1000 && !/facebook\.com\/tr|google-analytics|doubleclick|googletagmanager/i.test(t)) set.add(t); };
  let m: RegExpExecArray | null;
  const attr = /\s(?:src|data-src|data-lazy-src|data-original|poster|data-bg)\s*=\s*(["'])(.*?)\1/gi;
  while ((m = attr.exec(html))) {
    const tagStart = html.lastIndexOf('<', m.index);
    const tag = html.slice(tagStart, tagStart + 10).toLowerCase();
    if (tag.startsWith('<img') || tag.startsWith('<source') || tag.startsWith('<video') || IMG_EXT.test(m[2])) add(m[2]);
  }
  const srcset = /\s(?:srcset|data-srcset)\s*=\s*(["'])(.*?)\1/gi;
  while ((m = srcset.exec(html))) m[2].split(',').forEach(p => add(p.trim().split(/\s+/)[0]));
  const css = /url\(\s*(["']?)(https?:[^"')]+)\1\s*\)/gi;
  while ((m = css.exec(html))) if (IMG_EXT.test(m[2])) add(m[2]);
  const meta = /<(?:meta|link)\b[^>]*(?:og:image|twitter:image|rel\s*=\s*["'](?:icon|shortcut icon|apple-touch-icon)["'])[^>]*>/gi;
  while ((m = meta.exec(html))) { const v = /(?:content|href)\s*=\s*["']([^"']+)["']/i.exec(m[0]); if (v) add(v[1]); }
  return [...set];
}

/** Troca cada endereço de imagem pelo arquivo copiado (nas duas grafias: & e &amp;). */
export function swapUrls(html: string, map: Record<string, string>): string {
  let out = html;
  for (const [from, to] of Object.entries(map).sort((a, b) => b[0].length - a[0].length)) {
    out = out.split(from).join(to);
    const amp = from.replace(/&/g, '&amp;');
    if (amp !== from) out = out.split(amp).join(to);
  }
  return out;
}

/** Parte a resposta da IA: notas antes de ===HTML===, a página depois. */
export function splitAiPage(text: string): { notes: string; html: string } {
  let raw = text.replace(/\r/g, '');
  let notes = '';
  const mark = raw.indexOf('===HTML===');
  if (mark >= 0) { notes = raw.slice(0, mark); raw = raw.slice(mark + 10); }
  const start = raw.search(/<!DOCTYPE html|<html\b/i);
  if (start > 0) { if (!notes) notes = raw.slice(0, start); raw = raw.slice(start); }
  const end = raw.search(/<\/html\s*>/i);
  if (end >= 0) raw = raw.slice(0, end + 7);
  else raw = raw.replace(/```\s*$/, '');
  notes = notes.replace(/```[a-z]*\s*/gi, '').replace(/===NOTAS===/g, '').trim();
  return { notes, html: raw.trim() };
}

/** Texto e imagens da página do produtor, para a IA usar fotos e preços reais. */
export function producerDigest(html: string, base: string) {
  const abs = absolutize(html, base);
  const text = clean(abs.replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>/gi, ' ')).slice(0, 6000);
  const imgs = /<img\b[^>]*>/gi;
  const list: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = imgs.exec(abs)) && list.length < 40) {
    const src = /\ssrc\s*=\s*["']([^"']+)["']/i.exec(m[0])?.[1];
    const alt = /\salt\s*=\s*["']([^"']*)["']/i.exec(m[0])?.[1] || '';
    if (src && /^https?:/i.test(src)) list.push(`${src}${alt ? `  (alt: ${decode(alt).slice(0, 60)})` : ''}`);
  }
  return { text, images: list };
}
