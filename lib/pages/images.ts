import { elementEnd } from './html';
import { resolveLogo } from './funnel';
import { withLegal } from './legal';

/**
 * Imagens da página.
 *
 * O HTML guarda só a marca do lugar (um comentário, ou um atributo quando a
 * imagem é o fundo de um bloco); a imagem fica em inputs.images e entra na
 * saída (prévia, publicar, copiar, baixar), como a logo e o link dos botões.
 * Assim a copy pode ser corrigida sem perder as imagens, e o contrário também.
 */
export interface PageImage {
  id: string;
  label: string;
  /** lugar: figura nova; fundo: capa de um bloco (o do vídeo); troca: no lugar de uma imagem que já está no HTML. */
  mode: 'lugar' | 'fundo' | 'troca';
  ratio: string;
  alt: string;
  caption: string;
  prompt: string;
  from?: string;
  url?: string;
  w?: number;
  h?: number;
  model?: string;
  cost?: number;
  /** Quando a IA começou a criar (ms). Passado o limite, conta como parada. */
  busy?: number;
  error?: string;
  /** Referências usadas nesta imagem, na ordem em que a descrição as chama (imagem 1, imagem 2). */
  refs?: string[];
  combine?: Combine;
}

/** Imagens enviadas pelo usuário para servir de base: ficam em inputs.refs e valem para todas as imagens da página. */
export interface RefImage { id: string; url: string; w: number; h: number }
export type Combine = 'cena' | 'colagem' | 'estilo';
export const COMBINE: { key: Combine; label: string; help: string }[] = [
  { key: 'cena', label: 'Juntar em uma cena', help: 'A IA cria uma imagem nova com o que aparece nas referências, seguindo a descrição. Pode chamar de "imagem 1", "imagem 2" na descrição.' },
  { key: 'colagem', label: 'Colagem', help: 'Põe as fotos lado a lado, sem IA e sem custo. As fotos não são alteradas, só cortadas nas bordas para caber. A descrição não é usada.' },
  { key: 'estilo', label: 'Só o estilo', help: 'A IA segue as cores, a luz e o jeito das referências, sem copiar o que aparece nelas.' },
];
export const MAX_REFS = 20;
export const MAX_REFS_PER_IMAGE = 6;
export const refsOf = (i: PageImage, library: RefImage[]) => (i.refs || []).map(id => library.find(r => r.id === id)).filter((r): r is RefImage => !!r);
export const isCollage = (i: PageImage, library: RefImage[]) => i.combine === 'colagem' && refsOf(i, library).length > 0;
/** Dá para criar? A colagem precisa de duas fotos; o resto, da descrição. */
export const canMake = (i: PageImage, library: RefImage[]) => (isCollage(i, library) ? refsOf(i, library).length > 1 : !!i.prompt.trim());

export const RATIOS = ['16:9', '3:2', '4:3', '1:1', '4:5'];
export const isBusy = (i: PageImage) => !!i.busy && Date.now() - i.busy < 6 * 60_000;

/** IAs de imagem (conferidas no OpenRouter em 27/12/2026). O preço é por imagem, mais refPrice por referência (estimado no GPT); o gasto real vem na resposta. */
export const IMAGE_MODELS: { id: string; label: string; note: string; price: number; refPrice: number; params: Record<string, any> }[] = [
  { id: 'google/gemini-nano-banana-3', label: 'Nano Banana 3 (Google)', note: 'Padrão: foto realista, rápida e barata', price: 0.034, refPrice: 0, params: { resolution: '1K' } },
  { id: 'bytedance-seed/seedream-5-5', label: 'Seedream 5.5', note: 'A mais barata; boa para testar ideias', price: 0.02, refPrice: 0.008, params: { resolution: '1.5K', output_format: 'jpeg' } },
  { id: 'openai/gpt-image-2.6-sunburst', label: 'GPT Image 2.6 (ChatGPT)', note: 'A mais realista e detalhada; mais cara', price: 0.053, refPrice: 0.01, params: { quality: 'high', output_format: 'jpeg' } },
];

/** Vale para toda imagem, seja qual for a descrição. */
export const imagePrompt = (text: string, refs = 0, combine: Combine = 'cena') => `${text.trim()}
${!refs ? '' : combine === 'estilo' ? `
${refs === 1 ? 'A imagem enviada é' : `As ${refs} imagens enviadas são`} só referência de estilo: siga as cores, a luz, o enquadramento e o acabamento. Não copie pessoas, objetos nem lugares.
` : `
${refs === 1 ? 'A imagem enviada é a referência (imagem 1). Ponha o que aparece nela na cena descrita,' : `As imagens enviadas são as referências, na ordem: ${Array.from({ length: refs }, (_, n) => `imagem ${n + 1}`).join(', ')}. Junte o que aparece nelas em uma única cena,`} com a mesma luz, perspectiva e escala, sem emendas nem quadros separados. Produtos, objetos, alimentos e lugares ficam iguais aos das referências. Pessoa que aparece em uma referência mantém o rosto, o corpo e a idade.
`}
Regras: imagem de matéria de site, natural e crível, sem cara de banco de imagens e sem pele de plástico. ${refs && combine !== 'estilo' ? 'Sem texto, logotipo ou marca além do que já está no produto das referências.' : 'Sem nenhum texto, letra, número, logotipo, marca ou rótulo legível.'} Sem antes e depois, sem ferida, sangue, agulha ou nudez.`;

const mark = (id: string) => `<!--am-img:${id}-->`;
const MARKS = /<!--am-img:([\w-]+)-->/g;
const esc = (s: string) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const bgTag = (id: string) => new RegExp(`<[a-z][^>]*\\sdata-am-bg="${id}"[^>]*>`, 'i');

/** O lugar desta imagem ainda existe na página? (Some quando a IA escreve outra versão.) */
export function hasPlace(html: string, i: PageImage): boolean {
  if (i.mode === 'troca') return !!i.from && (html.includes(i.from) || html.includes(i.from.replace(/&/g, '&amp;')));
  return i.mode === 'fundo' ? html.includes(`data-am-bg="${i.id}"`) : html.includes(mark(i.id));
}

export const removePlace = (html: string, id: string) => html.split(mark(id)).join('').split(` data-am-bg="${id}"`).join('');

/** Troca o endereço de uma imagem e tira as outras versões dela (srcset), que o navegador usaria no lugar. */
function swapImage(html: string, from: string, i: PageImage): string {
  let out = html;
  for (const u of new Set([from, from.replace(/&/g, '&amp;')])) {
    if (!out.includes(u)) continue;
    out = out.replace(/<picture\b[^>]*>[\s\S]*?<\/picture\s*>/gi, p => (p.includes(u) ? p.replace(/<source\b[^>]*>/gi, '') : p));
    out = out.replace(/<img\b[^>]*>/gi, t => (t.includes(u) ? t.replace(/\s(?:data-)?(?:srcset|sizes)\s*=\s*(["']).*?\1/gi, '') : t));
    out = out.split(u).join(esc(i.url!));
  }
  return out;
}

/** Junta CSS ao style de uma tag de abertura. */
const addStyle = (tag: string, css: string) => {
  const old = /(\sstyle\s*=\s*)(["'])([\s\S]*?)\2/i;
  return old.test(tag) ? tag.replace(old, (_m, a, q, v) => `${a}${q}${v.trim() ? v.replace(/;?\s*$/, ';') : ''}${css}${q}`) : tag.replace(/\s*\/?>$/, ` style="${css}">`);
};
const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i;
const textOf = (m: string) => m.replace(/<[^>]*>/g, '').replace(/\s+/g, '');
/**
 * O bloco da capa costuma ter outro dentro, com fundo próprio (preto), que
 * cobriria a imagem. Tira o fundo de cada bloco interno que embrulha todo o
 * texto da capa; etiqueta, título e botão de play ficam como estão.
 */
function clearInside(html: string, at: number): string {
  const m = masked(html);
  const found: { start: number; open: number }[] = [];
  let start = at;
  for (;;) {
    const tag = /^<([a-z][\w-]*)/i.exec(m.slice(start, start + 40))?.[1];
    const end = tag ? elementEnd(m, start, tag) : -1;
    if (end < 0) break;
    let pos = m.indexOf('>', start) + 1;
    const all = textOf(m.slice(pos, end));
    const kids: { start: number; open: number; end: number }[] = [];
    while (pos < end) {
      const k = /<([a-z][\w-]*)\b[^>]*>/i.exec(m.slice(pos, end));
      if (!k) break;
      const s = pos + k.index, open = s + k[0].length;
      const e = VOID.test(k[1]) || k[0].endsWith('/>') ? open : elementEnd(m, s, k[1]);
      if (e < 0) break;
      kids.push({ start: s, open, end: e });
      pos = e;
    }
    const wrap = kids.find(k => all && textOf(m.slice(k.start, k.end)) === all && /<[a-z]/i.test(m.slice(k.open, k.end)));
    if (!wrap) break;
    found.push(wrap);
    start = wrap.start;
  }
  return found.reverse().reduce((out, k) => out.slice(0, k.start) + addStyle(out.slice(k.start, k.open), 'background:transparent!important') + out.slice(k.open), html);
}

/** Põe as imagens na página. `guide` desenha os lugares vazios, só para a prévia da etapa de imagens. */
export function resolveImages(html: string, images?: PageImage[] | null, guide = false): string {
  let out = html;
  (images || []).forEach((i, n) => {
    if (i.mode === 'troca') { if (i.url && i.from) out = swapImage(out, i.from, i); return; }
    if (i.mode === 'fundo') {
      if (!i.url && !guide) return;
      const css = i.url ? `background:linear-gradient(rgba(0,0,0,.3),rgba(0,0,0,.3)),url(${encodeURI(decodeURI(i.url))}) center/cover no-repeat` : 'outline:3px dashed #5e6ad2;outline-offset:-3px';
      const at = out.search(bgTag(i.id));
      if (at < 0) return;
      if (i.url) out = clearInside(out, at);
      out = out.replace(bgTag(i.id), t => addStyle(t, css));
      return;
    }
    const box = !i.url && guide ? `<div style="margin:24px 0;aspect-ratio:${i.ratio.replace(':', '/')};border:2px dashed #5e6ad2;border-radius:8px;display:grid;place-items:center;font:600 15px sans-serif;color:#5e6ad2;background:#f3f4fd;text-align:center;padding:12px">Imagem ${n + 1}: ${esc(i.label)}</div>` : '';
    const figure = i.url ? `<figure style="margin:24px 0;padding:0;max-width:100%"><img src="${esc(i.url)}" alt="${esc(i.alt)}"${i.w && i.h ? ` width="${i.w}" height="${i.h}"` : ''}${n ? ' loading="lazy"' : ''} style="display:block;width:100%;height:auto;border-radius:6px">${i.caption ? `<figcaption style="margin-top:8px;font-size:13px;line-height:1.4;color:#6b7280">${esc(i.caption)}</figcaption>` : ''}</figure>` : box;
    if (figure) out = out.split(mark(i.id)).join(figure);
  });
  return out.replace(MARKS, '').replace(/ data-am-bg="[\w-]+"/g, '');
}

/** A página como ela sai: com o nome da logo, as imagens e os textos legais em pop-up. O link dos botões entra depois. */
export const finishPage = (html: string, inputs?: any) => withLegal(resolveImages(resolveLogo(html, inputs?.portal || ''), inputs?.images), inputs);

// ── Escolha dos lugares pela IA ───────────────────────────────────────────────

const BLOCK = /<(h1|h2|h3|p|div|section|figure|blockquote|ul|ol|a|article|header)\b[^>]*>/gi;
const blank = (s: string) => ' '.repeat(s.length);
/** Mesmo tamanho do original, sem o miolo de scripts, estilos e comentários: as posições continuam valendo. */
const masked = (html: string) => html.replace(/<script\b[\s\S]*?<\/script\s*>|<style\b[\s\S]*?<\/style\s*>|<svg\b[\s\S]*?<\/svg\s*>|<!--[\s\S]*?-->/gi, blank);

/** Numera os blocos do corpo para a IA dizer onde cada imagem entra sem copiar trechos. */
export function numberBlocks(html: string): { text: string; blocks: { start: number; tag: string }[] } {
  const m = masked(html);
  const body = Math.max(0, m.search(/<body\b/i));
  const blocks = [...m.matchAll(BLOCK)].filter(x => x.index! >= body).map(x => ({ start: x.index!, tag: x[1] }));
  let text = '', at = 0;
  blocks.forEach((b, n) => { const cut = b.start + 1 + b.tag.length; text += `${html.slice(at, cut)} data-n="${n}"`; at = cut; });
  text += html.slice(at);
  return { text: text.replace(/<script\b[\s\S]*?<\/script\s*>/gi, '').replace(/<svg\b[\s\S]*?<\/svg\s*>/gi, '<svg></svg>'), blocks };
}

/** Marca no HTML os lugares escolhidos. Lugar que não existe fica de fora. */
export function placeImages(html: string, blocks: { start: number; tag: string }[], wanted: { image: PageImage; n: number; where: string }[]): { html: string; images: PageImage[] } {
  const m = masked(html);
  const cuts: { at: number; text: string }[] = [];
  const images: PageImage[] = [];
  const taken = new Set<string>();
  for (const w of wanted) {
    const b = blocks[w.n];
    if (!b) continue;
    const open = m.slice(b.start, m.indexOf('>', b.start) + 1);
    let mode: PageImage['mode'] = 'lugar', at = b.start, text = mark(w.image.id);
    if (w.where === 'fundo') {
      if (/data-am-bg=/.test(open)) continue;
      mode = 'fundo'; at = b.start + 1 + b.tag.length; text = ` data-am-bg="${w.image.id}"`;
    } else if (w.where !== 'antes') { at = elementEnd(m, b.start, b.tag); if (at < 0) continue; }
    // Já existe uma imagem encostada neste ponto.
    if (mode === 'lugar' && (/^\s*<!--am-img:/.test(html.slice(at, at + 60)) || /<!--am-img:[\w-]+-->\s*$/.test(html.slice(Math.max(0, at - 60), at)))) continue;
    if (taken.has(`${mode}${at}`)) continue;
    taken.add(`${mode}${at}`);
    cuts.push({ at, text });
    images.push({ ...w.image, mode });
  }
  let out = html;
  for (const c of cuts.sort((a, b) => b.at - a.at)) out = out.slice(0, c.at) + c.text + out.slice(c.at);
  return { html: out, images };
}

export const IMAGES_PLAN = [
  'Você é editor de arte de um portal. A página abaixo está pronta, mas sem imagens. Escolha de 3 a 7 lugares onde uma imagem ajuda a leitura e a vontade de clicar, e descreva cada imagem.',
  '',
  '## Onde',
  '- Cada bloco do HTML tem um número em data-n. Diga o número e a posição: "antes" ou "depois" do bloco, ou "fundo" (a imagem vira a capa do próprio bloco).',
  '- Use "fundo" só na capa do vídeo (o bloco escuro com o botão de play), quando ela existir. É a imagem mais importante: um momento da história que dá vontade de ver o vídeo.',
  '- A primeira imagem fica perto do título, sem empurrar a abertura para longe. As outras, uma por parte, espaçadas. Nunca duas seguidas.',
  '- Coloque entre parágrafos ou depois de intertítulos, na coluna do texto. Nunca dentro de botão, de cabeçalho com a logo, de rodapé, de lista, nem no meio de colunas lado a lado (confira o CSS).',
  '- Não escolha lugar perto de uma imagem que já existe.',
  '',
  '## O quê',
  '- "prompt": em português, de 2 a 4 frases, com a cena, quem aparece (idade e jeito do público), o lugar, a luz e o enquadramento. Cena real do dia a dia, ligada ao texto daquele ponto.',
  '- Para a causa do problema, prefira uma ilustração editorial simples do corpo, sem texto.',
  '- Mostre a cena, o objeto, o alimento, as mãos ou o ambiente.',
  '- Sem famoso, marca, logotipo, emissora, rótulo de produto, texto escrito, antes e depois, ferida ou agulha.',
  '- "alt" e "caption" no idioma da página. "caption" é curta e só descreve a cena, sem afirmar fato, resultado ou nome; deixe vazia se não ajudar.',
  '- "label": nome curto em português, como "Capa do vídeo". "ratio": 16:9, 3:2, 4:3, 1:1 ou 4:5.',
  '',
  'Responda SÓ com JSON válido: {"images":[{"n":12,"where":"depois","label":"...","ratio":"16:9","alt":"...","caption":"...","prompt":"..."}]}',
].join('\n');
