import { NextResponse, after } from 'next/server';
import { openAsBlob } from 'fs';
import { mkdir, readdir, rm, stat, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { supabaseAdmin, getRequestUser, encryptSecret, decryptSecret } from '@/lib/googleAds/server';
import { isOwner } from '@/lib/owner';
import { checkKey, readTranscript, submitTranscript, uploadAudio } from '@/lib/pages/assembly';
import { MAX_AUDIO, PART_SIZE } from '@/lib/pages/audio';
import { askText, aiEnabled } from '@/lib/ai/openrouter';
import { fallbackFor, readJson } from '@/lib/pages/templates';
import { cleanValues, MAX_READ, MIN_TRANSCRIPT, parseReading, READING_PROMPT, type Reading } from '@/lib/pages/reading';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * Transcrição da VSL (aba Páginas, só a conta principal), pela AssemblyAI.
 *
 * O navegador tira o áudio do vídeo (lib/pages/audio.ts) e manda em pedaços de
 * 4 MB. Os pedaços ficam na pasta temporária do servidor até o último chegar,
 * vão juntos para a AssemblyAI e são apagados.
 *
 * GET                    chave ligada? + transcrições guardadas (sem o texto)
 * GET  ?id=…             uma transcrição; se ainda está em andamento, pergunta à AssemblyAI
 * PUT  ?id=…&part=N      um pedaço do áudio (binário)
 * POST { action, ... }   key_save, key_remove, start, finish, url, delete,
 *                        analyze (lê a VSL e guarda na transcrição), analysis_save (correções do dono)
 */

const MIGRATION = 'Rode migration_transcricao.sql no Supabase (SQL Editor) para ligar a transcrição.';
const MIGRATION_READING = 'Rode migration_leitura_vsl.sql no Supabase (SQL Editor) para ligar a leitura da VSL.';
const bad = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status });
const dbError = (e: any) => bad(/relation .* does not exist|schema cache|Could not find the table/i.test(e?.message || '') ? MIGRATION : e.message, 409);
const COLS = 'id, name, status, size_bytes, language, duration_s, cost_usd, error, created_at, updated_at';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const ROOT = join(tmpdir(), 'autometrics-transcricao');
const folder = (id: string) => join(ROOT, id);
const STALE = 30 * 60_000;

async function owner(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return { error: bad('Faça login novamente.', 401) };
  if (!isOwner(user.email)) return { error: bad('A aba Páginas está liberada só para a conta principal.', 403) };
  return { uid: user.id };
}

async function keyOf(db: any, uid: string): Promise<string | null> {
  const { data } = await db.from('page_transcription_key').select('token_enc').eq('user_id', uid).maybeSingle();
  if (!data?.token_enc) return null;
  try { return decryptSecret(data.token_enc); } catch { return null; }
}
const NO_KEY = 'Ligue a AssemblyAI em "Hostinger e custo" antes de transcrever.';

const patchRow = (db: any, id: string, patch: any) => db.from('page_transcripts').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id);

/**
 * A transcrição que será lida. Texto colado ou corrigido à mão também vira uma
 * linha guardada: a leitura precisa de uma VSL para ficar ligada.
 */
async function transcriptFor(db: any, uid: string, id: string, raw: string): Promise<{ id: string; name: string; text: string } | { error: string }> {
  const check = (text: string) => (text.length < MIN_TRANSCRIPT ? 'A transcrição é curta demais para ler a VSL. Cole o texto inteiro.' : text.length > MAX_READ ? 'O texto passa do tamanho de uma VSL. Confira se colou só a transcrição.' : '');
  if (UUID.test(id)) {
    const { data, error } = await db.from('page_transcripts').select('id, name, text').eq('id', id).eq('user_id', uid).maybeSingle();
    if (error) throw new Error(error.message);
    if (data?.text) return check(data.text) ? { error: check(data.text) } : data;
  }
  const text = raw.trim();
  if (check(text)) return { error: check(text) };
  const { data: rows, error } = await db.from('page_transcripts').select('id, name, text').eq('user_id', uid).eq('status', 'pronta').order('created_at', { ascending: false }).limit(30);
  if (error) throw new Error(error.message);
  const same = (rows || []).find((r: any) => r.text?.trim() === text);
  if (same) return same;
  const name = `Texto colado: ${text.replace(/\s+/g, ' ').slice(0, 60)}…`;
  const { data, error: e } = await db.from('page_transcripts').insert({ user_id: uid, name, status: 'pronta', text }).select('id').single();
  if (e) throw new Error(e.message);
  return { id: data.id, name, text };
}

/** Envio abandonado no meio (aba fechada) não fica ocupando o disco. */
async function cleanOld() {
  for (const name of await readdir(ROOT).catch(() => [] as string[])) {
    const s = await stat(folder(name)).catch(() => null);
    if (s && Date.now() - s.mtimeMs > 6 * 3600_000) await rm(folder(name), { recursive: true, force: true }).catch(() => { /* fica para a próxima */ });
  }
}

export async function GET(request: Request) {
  const own = await owner(request);
  if ('error' in own) return own.error;
  const db = supabaseAdmin();
  const id = new URL(request.url).searchParams.get('id');

  if (!id) {
    const [{ data: key, error }, { data: items, error: e2 }] = await Promise.all([
      db.from('page_transcription_key').select('updated_at').eq('user_id', own.uid).maybeSingle(),
      db.from('page_transcripts').select(COLS).eq('user_id', own.uid).order('created_at', { ascending: false }).limit(30),
    ]);
    if (error || e2) return dbError(error || e2);
    // Consulta à parte: sem a coluna da leitura, a transcrição continua funcionando.
    const { data: read } = await db.from('page_transcripts').select('id').eq('user_id', own.uid).not('analysis', 'is', null).limit(1000);
    const done = new Set((read || []).map((r: any) => r.id));
    return NextResponse.json({ connected: !!key, since: key?.updated_at || null, items: (items || []).map((i: any) => ({ ...i, analyzed: done.has(i.id) })) });
  }

  if (!UUID.test(id)) return bad('Transcrição não encontrada.', 404);
  const { data: row, error } = await db.from('page_transcripts').select('*').eq('id', id).eq('user_id', own.uid).maybeSingle();
  if (error) return dbError(error);
  if (!row) return bad('Transcrição não encontrada.', 404);

  let patch: any = null;
  if (row.status === 'transcrevendo' && row.assembly_id) {
    const token = await keyOf(db, own.uid);
    if (!token) return bad(NO_KEY);
    let t;
    try { t = await readTranscript(token, row.assembly_id); }
    catch (e: any) { return bad(e?.name === 'TimeoutError' ? 'A AssemblyAI demorou a responder.' : e.message, 502); }
    if (t.status === 'pronta') patch = { status: 'pronta', text: t.text, language: t.language, duration_s: t.duration, cost_usd: t.cost, error: null };
    if (t.status === 'erro') patch = { status: 'erro', error: `A AssemblyAI não conseguiu transcrever: ${t.error}` };
  } else if (row.status === 'enviando' && Date.now() - new Date(row.updated_at).getTime() > STALE) {
    patch = { status: 'erro', error: 'O envio foi interrompido antes do fim. Envie o vídeo de novo.' };
  }
  if (patch) {
    const { error: e } = await patchRow(db, id, patch);
    if (e) return dbError(e);
  }
  const { assembly_id: _hidden, user_id: _owner, ...item } = { ...row, ...patch };
  return NextResponse.json({ item });
}

export async function PUT(request: Request) {
  const own = await owner(request);
  if ('error' in own) return own.error;
  const q = new URL(request.url).searchParams;
  const id = q.get('id') || '', part = Number(q.get('part') ?? NaN);
  if (!UUID.test(id) || !Number.isInteger(part) || part < 0 || part >= Math.ceil(MAX_AUDIO / PART_SIZE)) return bad('Pedaço inválido.');
  const { data: row, error } = await supabaseAdmin().from('page_transcripts').select('status').eq('id', id).eq('user_id', own.uid).maybeSingle();
  if (error) return dbError(error);
  if (row?.status !== 'enviando') return bad('Este envio já foi encerrado. Comece de novo.', 409);
  const data = Buffer.from(await request.arrayBuffer());
  if (!data.length || data.length > PART_SIZE) return bad('Pedaço inválido.');
  await mkdir(folder(id), { recursive: true });
  await writeFile(join(folder(id), String(part)), data);
  return NextResponse.json({ ok: true });
}

export async function POST(request: Request) {
  const own = await owner(request);
  if ('error' in own) return own.error;
  const { uid } = own;
  const db = supabaseAdmin();
  const body = await request.json().catch(() => ({}));

  try {
    switch (String(body.action || '')) {
      case 'key_save': {
        const token = String(body.token || '').trim();
        if (!/^[\w-]{20,200}$/.test(token)) return bad('Cole a chave da AssemblyAI inteira, sem espaços.');
        await checkKey(token);                              // confere antes de guardar
        const { error } = await db.from('page_transcription_key').upsert({ user_id: uid, token_enc: encryptSecret(token), updated_at: new Date().toISOString() });
        return error ? dbError(error) : NextResponse.json({ ok: true });
      }
      case 'key_remove': {
        const { error } = await db.from('page_transcription_key').delete().eq('user_id', uid);
        return error ? dbError(error) : NextResponse.json({ ok: true });
      }

      case 'start': {
        const size = Number(body.size);
        if (!Number.isInteger(size) || size <= 0 || size > MAX_AUDIO) return bad('O áudio passa do tamanho aceito.');
        if (!(await keyOf(db, uid))) return bad(NO_KEY);
        await cleanOld();
        const { data, error } = await db.from('page_transcripts').insert({ user_id: uid, name: String(body.name || 'Vídeo').slice(0, 200), size_bytes: size }).select('id').single();
        return error ? dbError(error) : NextResponse.json({ id: data.id });
      }
      case 'finish': {
        const id = String(body.id || '');
        if (!UUID.test(id)) return bad('Envio não encontrado.', 404);
        const { data: row } = await db.from('page_transcripts').select('status, size_bytes').eq('id', id).eq('user_id', uid).maybeSingle();
        if (row?.status !== 'enviando') return bad('Este envio já foi encerrado. Comece de novo.', 409);
        const token = await keyOf(db, uid);
        if (!token) return bad(NO_KEY);
        const total = Math.ceil(Number(row.size_bytes) / PART_SIZE);
        const parts = await Promise.all(Array.from({ length: total }, (_, i) => openAsBlob(join(folder(id), String(i))).catch(() => null)));
        const audio = new Blob(parts.filter((p): p is Blob => !!p));   // lido do disco só na hora de enviar
        if (audio.size !== Number(row.size_bytes)) return bad('O áudio chegou incompleto. Envie o vídeo de novo.', 409);
        // O envio para a AssemblyAI pode passar do tempo do navegador: segue em segundo plano.
        after(async () => {
          try {
            const assembly_id = await submitTranscript(token, await uploadAudio(token, audio));
            const { error } = await patchRow(db, id, { status: 'transcrevendo', assembly_id });
            if (error) throw new Error(error.message);
          } catch (e: any) {
            await patchRow(db, id, { status: 'erro', error: String(e?.message || e).slice(0, 400) });
          } finally { await rm(folder(id), { recursive: true, force: true }).catch(() => { /* cleanOld apaga depois */ }); }
        });
        return NextResponse.json({ ok: true });
      }

      case 'url': {
        let url: URL;
        try { url = new URL(String(body.url || '').trim()); } catch { return bad('Cole o link completo do vídeo, começando com https://.'); }
        if (!/^https?:$/.test(url.protocol)) return bad('Cole o link completo do vídeo, começando com https://.');
        if (/\.m3u8$/i.test(url.pathname)) return bad('Este link é de player (m3u8), e a AssemblyAI precisa do arquivo do vídeo. Baixe o vídeo e envie o arquivo.');
        if (/(^|\.)(youtube\.com|youtu\.be|vimeo\.com|drive\.google\.com)$/i.test(url.hostname)) return bad('Este link abre uma página, não o arquivo do vídeo. Baixe o vídeo e envie o arquivo.');
        const token = await keyOf(db, uid);
        if (!token) return bad(NO_KEY);
        const name = (decodeURIComponent(url.pathname.split('/').pop() || '') || url.hostname).slice(0, 200);
        // A linha nasce antes do pedido: se o banco falhar, nada é cobrado sem ficar registrado.
        const { data, error } = await db.from('page_transcripts').insert({ user_id: uid, name }).select('id').single();
        if (error) return dbError(error);
        try {
          const { error: e } = await patchRow(db, data.id, { status: 'transcrevendo', assembly_id: await submitTranscript(token, url.href) });
          if (e) throw new Error(e.message);
        } catch (e: any) {
          await patchRow(db, data.id, { status: 'erro', error: String(e?.message || e).slice(0, 400) });
          throw e;
        }
        return NextResponse.json({ id: data.id });
      }

      // ── Leitura da VSL ────────────────────────────────────────────────────────
      case 'analyze': {
        if (!aiEnabled()) return bad('A chave do OpenRouter não está configurada no servidor.');
        // A coluna é conferida antes da IA: leitura paga que não dá para guardar se perderia.
        const { error: noColumn } = await db.from('page_transcripts').select('analysis').limit(1);
        if (noColumn) return bad(/analysis/.test(noColumn.message) ? MIGRATION_READING : noColumn.message, 409);
        const row = await transcriptFor(db, uid, String(body.id || ''), String(body.text || ''));
        if ('error' in row) return bad(row.error);
        const keywords = String(body.keywords || '').trim().slice(0, 3000);
        const model = 'google/gemini-3.8-flash';
        const res = await askText({
          fn: 'paginas', userId: uid, models: [model, fallbackFor(model)], maxTokens: 12000, temperature: 0.2, system: READING_PROMPT,
          user: `${keywords ? `Palavras-chave da campanha:\n${keywords}\n\n` : ''}Transcrição da VSL:\n${row.text}`,
        });
        const parsed = parseReading(readJson(res.text));
        if (!parsed) return bad('A IA não conseguiu tirar os dados desta transcrição. Confira se o texto é mesmo da VSL e tente de novo.', 502);
        const analysis: Reading = { ...parsed, keywords, model: res.model, cost: res.cost, at: new Date().toISOString() };
        const { data: saved, error } = await patchRow(db, row.id, { analysis }).eq('user_id', uid).select('id');
        if (error) return dbError(error);
        if (!saved?.length) return bad('Esta transcrição foi apagada durante a leitura.', 409);
        return NextResponse.json({ id: row.id, name: row.name, analysis });
      }
      case 'analysis_save': {
        const id = String(body.id || '');
        if (!UUID.test(id)) return bad('Transcrição não encontrada.', 404);
        const { data: row, error } = await db.from('page_transcripts').select('analysis').eq('id', id).eq('user_id', uid).maybeSingle();
        if (error) return dbError(error);
        if (!row?.analysis) return bad('Leia a VSL antes de guardar correções.', 404);
        const fields = cleanValues(body.fields);
        const analysis: Reading = { ...row.analysis, fields, guessed: (row.analysis.guessed || []).filter((k: keyof typeof fields) => fields[k] && fields[k] === row.analysis.fields?.[k]), edited: true };
        const { error: e } = await patchRow(db, id, { analysis }).eq('user_id', uid);
        return e ? dbError(e) : NextResponse.json({ analysis });
      }

      case 'delete': {
        const id = String(body.id || '');
        if (!UUID.test(id)) return bad('Transcrição não encontrada.', 404);
        const { data, error } = await db.from('page_transcripts').delete().eq('id', id).eq('user_id', uid).select('id');
        if (error) return dbError(error);
        if (data?.length) await rm(folder(id), { recursive: true, force: true }).catch(() => { /* cleanOld apaga depois */ });
        return NextResponse.json({ ok: true });
      }
    }
    return bad('Ação desconhecida.');
  } catch (e: any) {
    return bad(e?.name === 'TimeoutError' ? `${body.action === 'analyze' ? 'A IA' : 'A AssemblyAI'} demorou a responder. Tente de novo.` : e?.message || 'Não foi possível concluir.', 502);
  }
}
