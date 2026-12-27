import { safeUrl } from './html';

/**
 * Guarda as imagens das páginas no Supabase Storage (pasta pública
 * "page-images", criada na primeira vez). Tudo vira WebP de até 1600 px: a
 * imagem que sai da IA tem de 1 a 2 MB, pesada demais para página de anúncio.
 */
const BUCKET = 'page-images';

export async function storeImage(db: any, uid: string, pageId: string, bytes: Uint8Array): Promise<{ url: string; w: number; h: number }> {
  const sharp = (await import('sharp')).default;
  let out: { data: Buffer; info: { width: number; height: number } };
  try {
    out = await sharp(bytes).rotate().resize({ width: 1600, height: 2000, fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
  } catch { throw new Error('O arquivo não é uma imagem que dá para usar. Envie JPG, PNG ou WebP.'); }
  const path = `${uid}/${pageId}/${crypto.randomUUID()}.webp`;
  const send = () => db.storage.from(BUCKET).upload(path, out.data, { contentType: 'image/webp', cacheControl: '31536000' });
  let { error } = await send();
  if (error && /bucket/i.test(error.message)) {
    const made = await db.storage.createBucket(BUCKET, { public: true });
    if (made.error && !/exist/i.test(made.error.message)) throw new Error(`Não foi possível criar o lugar das imagens no Supabase: ${made.error.message}`);
    ({ error } = await send());
  }
  if (error) throw new Error(`Não foi possível guardar a imagem: ${error.message}`);
  return { url: db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl, w: out.info.width, h: out.info.height };
}

/** Baixa a imagem de um endereço informado pelo usuário. */
export async function downloadImage(raw: string): Promise<Uint8Array> {
  const res = await fetch(safeUrl(raw), { headers: { 'User-Agent': 'Mozilla/5.0 Autometrics' }, signal: AbortSignal.timeout(20_000) }).catch(() => null);
  if (!res?.ok) throw new Error('Não foi possível abrir esse endereço.');
  if (!/^image\//i.test(res.headers.get('content-type') || '')) throw new Error('Esse endereço abre uma página, não uma imagem. Use o endereço da própria imagem ou envie o arquivo.');
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.byteLength > 20_000_000) throw new Error('A imagem passa de 20 MB.');
  return buf;
}

const readStored = async (url: string) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
  if (!res?.ok) throw new Error('Não foi possível abrir uma das imagens de referência. Envie de novo.');
  return new Uint8Array(await res.arrayBuffer());
};

/** Referência no formato que as três IAs aceitam: JPG de até 1280 px dentro do próprio pedido. */
export async function refForAi(url: string): Promise<string> {
  const sharp = (await import('sharp')).default;
  const jpg = await sharp(await readStored(url)).flatten({ background: '#fff' }).resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
  return `data:image/jpeg;base64,${jpg.toString('base64')}`;
}

/** Colagem exata, sem IA: as fotos em fileiras, com uma borda branca fina entre elas. */
export async function collage(urls: string[], ratio: string): Promise<Uint8Array> {
  const sharp = (await import('sharp')).default;
  const [a, b] = ratio.split(':').map(Number);
  const W = 1600, H = Math.round((W * b) / a), GAP = 12;
  const wide = a > b;
  const rows = ({ 2: wide ? [2] : [1, 1], 3: wide ? [3] : [1, 2], 4: [2, 2], 5: [2, 3], 6: [3, 3] } as Record<number, number[]>)[urls.length];
  if (!rows) throw new Error('A colagem usa de 2 a 6 imagens.');
  const files = await Promise.all(urls.map(readStored));
  const parts: { input: Buffer; left: number; top: number }[] = [];
  const cut = (total: number, n: number, k: number) => Math.round((k * (total + GAP)) / n);
  let at = 0;
  for (const [r, n] of rows.entries()) {
    const top = cut(H, rows.length, r), height = cut(H, rows.length, r + 1) - GAP - top;
    for (let c = 0; c < n; c++) {
      const left = cut(W, n, c), width = cut(W, n, c + 1) - GAP - left;
      parts.push({ left, top, input: await sharp(files[at++]).flatten({ background: '#fff' }).resize({ width, height, fit: 'cover', position: 'attention' }).png().toBuffer() });
    }
  }
  return new Uint8Array(await sharp({ create: { width: W, height: H, channels: 3, background: '#fff' } }).composite(parts).png().toBuffer());
}
