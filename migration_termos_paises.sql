-- Aba Termos: países e língua do mercado de cada nicho (ex.: espanhol nos EUA,
-- ou EUA + Canadá + Reino Unido) e o país/língua de cada coleta da Apify.
-- Rode no SQL Editor do Supabase. Seguro para reexecutar.

ALTER TABLE public.term_niches
  ADD COLUMN IF NOT EXISTS market_countries TEXT[] NOT NULL DEFAULT '{US}',  -- códigos de país (US, CA, GB, MX…)
  ADD COLUMN IF NOT EXISTS market_lang      TEXT   NOT NULL DEFAULT 'en',    -- língua das buscas (en, es, pt, de, fr, it)
  ADD COLUMN IF NOT EXISTS market_tiktok    TEXT   NOT NULL DEFAULT '29000000000'; -- categoria do TikTok em alta (Saúde; vazio = todas)

ALTER TABLE public.term_market_runs
  ADD COLUMN IF NOT EXISTS country TEXT,                 -- país da coleta (vazio: fonte sem país, como Reddit)
  ADD COLUMN IF NOT EXISTS lang    TEXT DEFAULT 'en';    -- língua das buscas da coleta
