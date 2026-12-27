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
