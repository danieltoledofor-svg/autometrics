-- Aba Páginas — clonador, criador de páginas (bridge, VSL, advertorial) e envio para a Hostinger.
--
-- Rode no SQL Editor do Supabase, sem nada selecionado. Pode rodar de novo sem problema.
--
-- pages           cada página clonada ou criada pela IA, com o HTML e onde foi publicada
-- page_templates  modelos enviados pelo usuário: estrutura HTML e/ou instruções (os modelos
--                 padrão — skills e prompts de bridge, VSL e advertorial — ficam no código)
-- page_hosting    token da API da Hostinger (criptografado), um por usuário
--
-- Tudo é lido e gravado pela API do servidor (service role); o navegador não acessa direto.

CREATE TABLE IF NOT EXISTS public.pages (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind           TEXT NOT NULL,                 -- bridge | vsl | advertorial | clone | ecom
  status         TEXT NOT NULL DEFAULT 'pronta', -- gerando | pronta | erro (a IA escreve em segundo plano)
  name           TEXT NOT NULL,
  html           TEXT NOT NULL,
  notes          TEXT,                           -- cluster, ganchos e avisos devolvidos pela IA
  source_url     TEXT,                           -- página original (clonador)
  template_key   TEXT,                           -- modelo usado na criação
  inputs         JSONB,                          -- o que foi preenchido no formulário
  model          TEXT,                           -- IA que escreveu
  cost_usd       NUMERIC(12,6) NOT NULL DEFAULT 0,
  domain         TEXT,                           -- onde foi publicada
  folder         TEXT,
  published_url  TEXT,
  published_at   TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.pages ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pronta';
CREATE INDEX IF NOT EXISTS idx_pages_user ON public.pages (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.page_templates (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind         TEXT NOT NULL,                   -- bridge | vsl | advertorial | ecom | skill
  name         TEXT NOT NULL,
  description  TEXT,
  instructions TEXT,                            -- prompt/skill em texto (markdown)
  html         TEXT,                            -- estrutura de página para a IA copiar
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_page_templates_user ON public.page_templates (user_id, kind);

CREATE TABLE IF NOT EXISTS public.page_hosting (
  user_id     UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  provider    TEXT NOT NULL DEFAULT 'hostinger',
  token_enc   TEXT NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.pages          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.page_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.page_hosting   ENABLE ROW LEVEL SECURITY;
-- Sem políticas: só a service role (a API) lê e grava.
