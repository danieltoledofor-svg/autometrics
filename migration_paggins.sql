-- Rode no SQL Editor do Supabase, sem nada selecionado. Pode rodar de novo sem problema.
--
-- Webhook da Paggins: cada envio fica guardado como chegou (corpo e cabeçalhos).
-- Primeiro serve para conhecer o formato que a Paggins manda; depois, para conferir
-- e repetir um envio que não virou venda.
CREATE TABLE IF NOT EXISTS public.webhook_inbox (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      TEXT NOT NULL,
  source       TEXT NOT NULL,                     -- 'paggins'
  event        TEXT,                              -- o nome do evento, quando dá para achar no corpo
  body         JSONB,                             -- o corpo em JSON
  raw          TEXT,                              -- o corpo como veio, quando não é JSON
  headers      JSONB,                             -- cabeçalhos (assinatura, tipo do evento...)
  query        TEXT,                              -- o que veio depois do "?" no endereço
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_webhook_inbox_user ON public.webhook_inbox (user_id, source, created_at DESC);

-- Só o servidor lê e grava.
ALTER TABLE public.webhook_inbox ENABLE ROW LEVEL SECURITY;
