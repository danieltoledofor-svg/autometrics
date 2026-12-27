-- Transcrição da VSL pela AssemblyAI, dentro da aba Páginas.
--
-- Rode no SQL Editor do Supabase, sem nada selecionado. Pode rodar de novo sem problema.
--
-- page_transcription_key  chave da API da AssemblyAI (criptografada), uma por usuário
-- page_transcripts        cada vídeo transcrito, com o texto, para usar em outras páginas sem pagar de novo
--
-- Tudo é lido e gravado pela API do servidor (service role); o navegador não acessa direto.

CREATE TABLE IF NOT EXISTS public.page_transcription_key (
  user_id     UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  token_enc   TEXT NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.page_transcripts (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,                      -- nome do arquivo ou endereço do vídeo
  status       TEXT NOT NULL DEFAULT 'enviando',   -- enviando | transcrevendo | pronta | erro
  size_bytes   BIGINT,                             -- tamanho do áudio enviado
  assembly_id  TEXT,                               -- número do pedido na AssemblyAI
  text         TEXT,
  language     TEXT,
  duration_s   INTEGER,
  cost_usd     NUMERIC(12,6),                      -- estimado pela duração e pelo preço da tabela
  error        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_page_transcripts_user ON public.page_transcripts (user_id, created_at DESC);

ALTER TABLE public.page_transcription_key ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.page_transcripts       ENABLE ROW LEVEL SECURITY;
-- Sem políticas: só a service role (a API) lê e grava.
