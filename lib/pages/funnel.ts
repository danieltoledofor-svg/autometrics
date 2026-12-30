import { VSL_EXTRA } from './reading';

/**
 * Funil bridge → página da VSL.
 *
 * A bridge guarda em inputs.vslPageId a página da VSL dela, e os botões ficam
 * com a marca VSL_TOKEN no lugar do endereço. A marca só vira endereço na
 * saída (publicar, copiar, baixar): a VSL pode ainda não ter endereço quando a
 * bridge é escrita, e pode mudar de endereço depois.
 */
export const VSL_TOKEN = '{{URL_DA_VSL}}';
/** O nome da logo também: a copy é aprovada antes de o domínio ser escolhido. */
export const LOGO_TOKEN = '{{NOME_DA_LOGO}}';
export const needsLogo = (html?: string | null) => !!html && html.includes(LOGO_TOKEN);
export const resolveLogo = (html: string, name: string) => html.split(LOGO_TOKEN).join((name || '[Nome da logo]').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'));

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Troca um endereço fixo pela marca. Só o endereço inteiro: /vsl não pega /vsl-2 nem /vsl/termos. */
export function tokenizeVsl(html: string, from: string): { html: string; count: number } {
  const base = from.trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^/]+/i.test(base)) return { html, count: 0 };
  let count = 0;
  let out = html;
  for (const u of new Set([base, base.replace(/&(?!amp;)/g, '&amp;')])) {
    out = out.replace(new RegExp(`${esc(u)}/?(?=["'\`?#\\s<])`, 'g'), () => { count++; return VSL_TOKEN; });
  }
  return { html: out, count };
}

export const needsVsl = (html?: string | null) => !!html && html.includes(VSL_TOKEN);
export const resolveVsl = (html: string, address: string) => html.split(VSL_TOKEN).join(address);

/** Mesma limpeza na tela e no servidor: o endereço mostrado tem de ser o publicado. */
export const folderSlug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
/** Caminho com subpastas: bkgsoda/vsl. Cada parte passa pela mesma limpeza. */
export const folderPath = (s: string) => s.split('/').map(folderSlug).filter(Boolean).join('/');
export const cleanDomain = (s: string) => s.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
/** Nome do domínio sem a terminação, com as maiúsculas de quem digitou: WholeSlimKitchen.sbs → WholeSlimKitchen. */
export function domainName(raw: string): string {
  const parts = raw.trim().replace(/^https?:\/\//i, '').replace(/[/?#].*$/, '').replace(/^www\./i, '').split('.').filter(Boolean);
  if (parts.length < 2) return '';
  const composed = parts.length > 2 && parts[parts.length - 1].length === 2 && /^(com|co|net|org)$/i.test(parts[parts.length - 2]);
  return parts[parts.length - (composed ? 3 : 2)];
}
/** Link padrão dos botões: a pasta vsl dentro da pasta da bridge. */
export const defaultVslLink = (raw: string, folder = '') => (domainName(raw) ? pageAddress(cleanDomain(raw), folder ? `${folder}/vsl` : 'vsl') : '');
/** O domínio preenche a logo e o link dos botões, sem mexer no que foi digitado à mão. */
export const withDomain = <T extends { domain: string; portal: string; ctaUrl: string }>(cur: T, v: string, folder = ''): T => ({
  ...cur, domain: v,
  portal: !cur.portal || cur.portal === domainName(cur.domain) ? domainName(v) : cur.portal,
  ctaUrl: !cur.ctaUrl || cur.ctaUrl === defaultVslLink(cur.domain, folder) ? defaultVslLink(v, folder) : cur.ctaUrl,
});
/** Pasta que o link dos botões aponta: /vsl/ ou /bkgsoda/vsl/. Vazio quando não é uma pasta que a tela publica. */
export function folderFromLink(link?: string | null): string {
  try { const p = new URL(link || '').pathname.split('/').filter(Boolean); return p.length <= 2 && !p.some(x => x.includes('.')) ? folderPath(p.join('/')) : ''; } catch { return ''; }
}
/**
 * Pastas do funil: a VSL fica sempre dentro da pasta da bridge (bkgsoda/ e
 * bkgsoda/vsl/). Vale o que já foi publicado assim, depois o link dos botões.
 */
export function funnelFolders(page: any, vsl: any): { folder: string; sub: string } {
  const link = folderFromLink(page.inputs?.ctaUrl).split('/').filter(Boolean);
  const folder = page.folder || (link.length === 2 ? link[0] : '') || folderSlug(page.name);
  const inside = vsl?.folder?.startsWith(`${folder}/`) ? vsl.folder.slice(folder.length + 1) : '';
  return { folder, sub: inside || (link.join('/') !== vsl?.folder && link.pop()) || 'vsl' };
}
export const linkDomain = (link?: string | null) => { try { return new URL(link || '').hostname; } catch { return ''; } };
export const sameDomain = (a: string, b: string) => cleanDomain(a).replace(/^www\./, '') === cleanDomain(b).replace(/^www\./, '');
export const pageAddress = (domain: string, folder: string) => `https://${domain}/${folder}/`;

/** Campos que valem para o funil inteiro: uma página ligada herda da outra. */
export const SHARED_FIELDS = ['lang', 'domain', 'niche', 'product', 'portal', 'audience', 'pain', 'solution', 'keywords', 'angle', 'expert', 'flowScript', 'transcriptId', 'researchId', 'trendId', ...VSL_EXTRA.map(f => f.key)] as const;
/** Páginas antigas guardaram só o começo da transcrição e "(enviados)" nos comentários. */
export const fullTranscript = (v?: string | null) => (v && !(v.length <= 201 && v.endsWith('…')) ? v : '');
export const fullComments = (v?: string | null) => (v && v !== '(enviados)' ? v : '');

let table: Uint32Array | null = null;
function crc32(bytes: Uint8Array) {
  if (!table) {
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0; }
  }
  let c = 0xffffffff;
  for (const b of bytes) c = table[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Zip sem compressão, para poucos arquivos de texto. */
export function makeZip(files: { path: string; text: string }[]): Uint8Array {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = new TextEncoder().encode(f.path);
    const data = new TextEncoder().encode(f.text);
    // Do campo "versão" até "extra": igual no cabeçalho local e no índice. 0x0800 = nome em UTF-8; data fixa de 01/01/2026.
    const common = new DataView(new ArrayBuffer(26));
    [[0, 20], [2, 0x0800], [4, 0], [6, 0], [8, (46 << 9) | (1 << 5) | 1]].forEach(([o, v]) => common.setUint16(o, v, true));
    common.setUint32(10, crc32(data), true);
    common.setUint32(14, data.length, true);
    common.setUint32(18, data.length, true);
    common.setUint16(22, name.length, true);
    const shared = new Uint8Array(common.buffer);
    const local = new Uint8Array(30 + name.length);
    local.set([0x50, 0x4b, 3, 4]); local.set(shared, 4); local.set(name, 30);
    const entry = new Uint8Array(46 + name.length);
    entry.set([0x50, 0x4b, 1, 2, 20, 0]); entry.set(shared, 6); entry.set(name, 46);
    new DataView(entry.buffer).setUint32(42, offset, true);
    parts.push(local, data); central.push(entry);
    offset += local.length + data.length;
  }
  const size = central.reduce((s, c) => s + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, size, true); end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(offset + size + 22);
  let at = 0;
  for (const p of all) { out.set(p, at); at += p.length; }
  return out;
}
