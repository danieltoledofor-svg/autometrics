/**
 * AssemblyAI: áudio vira texto (https://www.assemblyai.com/docs).
 * A chave fica só no servidor. Arquivo próprio passa por /v2/upload; vídeo com
 * link direto e público é baixado pela própria AssemblyAI (até 5 GB, 10 horas).
 */

const BASE = process.env.ASSEMBLYAI_BASE_URL || 'https://api.assemblyai.com';

/** O 3.7 atende 32 idiomas (inglês, português, espanhol…); o Universal-2 só entra nos outros. */
const MODELS = ['assemblyai-stt-3-7', 'universal-2'];
/** US$ por hora de áudio, da página de modelos da documentação (27/12/2026). */
const PRICE: Record<string, number> = { 'assemblyai-stt-3-7': 0.21, 'universal-2': 0.15 };

async function call(token: string, path: string, init: RequestInit = {}, timeout = 30_000): Promise<any> {
  const res = await fetch(BASE + path, { ...init, headers: { authorization: token, ...(init.headers || {}) }, signal: AbortSignal.timeout(timeout) });
  const raw = await res.text();
  let body: any = null;
  try { body = JSON.parse(raw); } catch { /* alguns erros vêm em texto puro */ }
  if (res.ok) return body;
  if (res.status === 401) throw new Error('A AssemblyAI recusou a chave. Confira se ela foi copiada inteira e se não foi apagada.');
  if (res.status === 429) throw new Error('A AssemblyAI pediu para esperar um pouco. Tente de novo em um minuto.');
  throw new Error(`A AssemblyAI respondeu com erro ${res.status}: ${String(body?.error || raw).slice(0, 300)}`);
}

/** Uma leitura que não gasta nada: serve para conferir a chave antes de guardar. */
export const checkKey = (token: string) => call(token, '/v2/transcript?limit=1');

export async function uploadAudio(token: string, audio: Blob): Promise<string> {
  const out = await call(token, '/v2/upload', { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: audio }, 15 * 60_000);
  if (!out?.upload_url) throw new Error('A AssemblyAI não confirmou o recebimento do áudio.');
  return out.upload_url;
}

export async function submitTranscript(token: string, audioUrl: string): Promise<string> {
  const out = await call(token, '/v2/transcript', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ audio_url: audioUrl, speech_models: MODELS, language_detection: true }),
  });
  if (!out?.id) throw new Error('A AssemblyAI não abriu o pedido de transcrição.');
  return out.id;
}

export type Transcript = { status: 'andamento' } | { status: 'erro'; error: string } | { status: 'pronta'; text: string; language: string | null; duration: number; cost: number };

export async function readTranscript(token: string, id: string): Promise<Transcript> {
  const t = await call(token, `/v2/transcript/${encodeURIComponent(id)}`);
  if (t?.status === 'error') return { status: 'erro', error: String(t.error || 'motivo não informado').slice(0, 400) };
  if (t?.status !== 'completed') return { status: 'andamento' };
  // Em parágrafos fica legível; sem eles, o texto corrido serve igual.
  const p = await call(token, `/v2/transcript/${encodeURIComponent(id)}/paragraphs`).catch(() => null);
  const text = (p?.paragraphs || []).map((x: any) => String(x.text || '').trim()).filter(Boolean).join('\n\n') || String(t.text || '').trim();
  if (!text) return { status: 'erro', error: 'Nenhuma fala foi encontrada no áudio.' };
  const duration = Math.round(Number(t.audio_duration || 0));
  return { status: 'pronta', text, language: t.language_code || null, duration, cost: (duration / 3600) * (PRICE[t.speech_model_used] ?? PRICE[MODELS[0]]) };
}
