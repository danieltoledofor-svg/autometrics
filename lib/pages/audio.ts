/**
 * Tira só o áudio de um vídeo, no navegador de quem envia.
 *
 * Uma VSL de 1 GB ou mais é quase toda imagem: o áudio de 1 hora tem perto de
 * 60 MB. A biblioteca lê o arquivo do disco aos pedaços (não carrega o vídeo na
 * memória) e copia a faixa de áudio como está, sem perder qualidade. Só áudio
 * sem compressão (comum em .mov de edição) é comprimido antes de subir.
 */

/** Maior áudio aceito no envio. Dá umas 5 horas de áudio de vídeo comum. */
export const MAX_AUDIO = 400 * 1024 * 1024;
/** Tamanho de cada pedaço: o Next corta corpo acima de 10 MB nas rotas que passam pelo middleware. */
export const PART_SIZE = 4 * 1024 * 1024;

export async function extractAudio(file: File, onProgress: (ratio: number) => void, signal?: AbortSignal): Promise<Blob> {
  // Áudio comum já é pequeno: vai como está.
  if (/^audio\//.test(file.type) && !/wav|aiff|x-pn/.test(file.type) && file.size <= MAX_AUDIO) return file;

  const mb = await import('mediabunny');
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
  try {
    let track;
    try { track = await input.getPrimaryAudioTrack(); }
    catch { throw new Error('Não deu para ler este arquivo. Use MP4, MOV, WEBM ou MKV, ou envie só o áudio em MP3.'); }
    if (!track) throw new Error('Este vídeo não tem faixa de áudio.');

    const raw = /^pcm|^ulaw|^alaw|^flac/.test(String(await track.getCodec() || ''));
    const target = new mb.BufferTarget();
    const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: false }), target });
    const conversion = await mb.Conversion.init({
      input, output, tracks: 'primary', video: { discard: true },
      audio: raw ? { numberOfChannels: 1, bitrate: 64_000 } : {},
    });
    if (!conversion.isValid) throw new Error('O navegador não conseguiu separar o áudio deste vídeo. Tente no Chrome ou envie só o áudio em MP3.');
    conversion.onProgress = onProgress;
    const stop = () => { conversion.cancel().catch(() => { /* já terminou */ }); };
    signal?.addEventListener('abort', stop);
    try { signal?.throwIfAborted(); await conversion.execute(); }
    finally { signal?.removeEventListener('abort', stop); }

    const blob = new Blob([target.buffer!], { type: 'audio/mp4' });
    if (blob.size > MAX_AUDIO) throw new Error('O áudio deste vídeo passa de 400 MB. Divida o vídeo em partes.');
    return blob;
  } finally { input.dispose(); }
}
