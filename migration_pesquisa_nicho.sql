-- Pesquisa de psicologia do nicho, dentro da aba Páginas.
--
-- Rode no SQL Editor do Supabase, sem nada selecionado. Pode rodar de novo sem problema.
--
-- niche_research  cada pesquisa: as buscas feitas, as falas reais do público (sem o nome de
--                 quem escreveu) com o link de cada uma, e o mapa feito pela IA em cima delas
--
-- Tudo é lido e gravado pela API do servidor (service role); o navegador não acessa direto.

CREATE TABLE IF NOT EXISTS public.niche_research (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  niche        TEXT NOT NULL,
  lang         TEXT NOT NULL DEFAULT 'en',
  status       TEXT NOT NULL DEFAULT 'coletando',  -- coletando | analisando | pronta | erro
  queries      JSONB NOT NULL DEFAULT '[]',
  material     TEXT,                               -- comentários colados pelo dono
  run_id       TEXT,                               -- número da coleta na Apify
  evidence     JSONB,                              -- falas reais, numeradas
  report       JSONB,                              -- o mapa; cada ponto cita os números das falas
  items        INTEGER NOT NULL DEFAULT 0,
  cost_usd     NUMERIC(12,6) NOT NULL DEFAULT 0,
  error        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_niche_research_user ON public.niche_research (user_id, created_at DESC);
ALTER TABLE public.niche_research ENABLE ROW LEVEL SECURITY;
-- Sem políticas: só a service role (a API) lê e grava.

NOTIFY pgrst, 'reload schema';
