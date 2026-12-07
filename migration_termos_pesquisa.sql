-- Aba "Termos": estudo dos termos de pesquisa por nicho e por área (mecanismo).
--
-- term_niches          nichos de cada usuário (Emagrecimento, Pressão…), com as
--                      marcações do nome da campanha e as palavras dos termos que
--                      levam uma campanha para o nicho.
-- term_areas           áreas dentro do nicho (Baking soda, Gelatina…): palavras que
--                      levam um termo para a área. Criadas pelo usuário, pelo
--                      sistema ou sugeridas quando um mecanismo novo aparece.
-- term_translations    tradução dos termos em escrita de símbolos (japonês, coreano…).
--                      Vale para todos: é só a tradução do texto.
-- term_readings        leitura da IA de cada nicho.
-- term_plans           planos de teste montados na tela "Planejar teste".
-- term_market_runs     coletas na Apify (Google Trends, Reddit, TikTok, Amazon).
-- term_market_items    o que cada coleta trouxe, já resumido.
--
-- term_rollup / term_campaign_top: contas feitas no banco, para não trazer
-- centenas de milhares de linhas de search_terms para o servidor.
--
-- Rode no SQL Editor do Supabase. Seguro para reexecutar.

CREATE TABLE IF NOT EXISTS public.term_niches (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL,
  name        TEXT NOT NULL,
  tags        TEXT[] NOT NULL DEFAULT '{}',   -- "[WL]", "[BP]"… no nome da campanha
  words       TEXT[] NOT NULL DEFAULT '{}',   -- palavras dos termos: "weight", "belly fat"…
  position    INT NOT NULL DEFAULT 0,
  hidden      BOOLEAN NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.term_niches
  ADD COLUMN IF NOT EXISTS areas_seeded   BOOLEAN NOT NULL DEFAULT false,  -- áreas iniciais já criadas pelo sistema
  ADD COLUMN IF NOT EXISTS market_queries TEXT[]  NOT NULL DEFAULT '{}',   -- o que buscar fora do Google
  ADD COLUMN IF NOT EXISTS market_sources TEXT[]  NOT NULL DEFAULT '{trends,reddit}',
  ADD COLUMN IF NOT EXISTS market_auto    BOOLEAN NOT NULL DEFAULT false,  -- coleta sozinha 1 vez por semana
  ADD COLUMN IF NOT EXISTS category       TEXT    NOT NULL DEFAULT 'nutra'; -- grupo: 'nutra' | 'ecom'
CREATE INDEX IF NOT EXISTS term_niches_user ON public.term_niches (user_id);

CREATE TABLE IF NOT EXISTS public.term_areas (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL,
  niche_id    UUID NOT NULL REFERENCES public.term_niches(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  words       TEXT[] NOT NULL DEFAULT '{}',   -- trechos que o termo contém: "baking soda", "bicarbonato"
  kind        TEXT NOT NULL DEFAULT 'mecanismo', -- mecanismo | amplo
  status      TEXT NOT NULL DEFAULT 'ativa',  -- ativa | sugerida | recusada
  source      TEXT NOT NULL DEFAULT 'usuario',-- usuario | sistema | sugestao
  evidence    JSONB,                          -- por que foi sugerida: termos, campanhas, cliques
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS term_areas_niche ON public.term_areas (niche_id);
CREATE INDEX IF NOT EXISTS term_areas_user ON public.term_areas (user_id);

CREATE TABLE IF NOT EXISTS public.term_translations (
  term        TEXT PRIMARY KEY,
  language    TEXT,
  translation TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.term_readings (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL,
  niche_id    UUID NOT NULL REFERENCES public.term_niches(id) ON DELETE CASCADE,
  area_id     UUID,
  period      TEXT NOT NULL,
  content     JSONB NOT NULL,
  model       TEXT,
  cost_usd    NUMERIC,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS term_readings_niche ON public.term_readings (niche_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.term_plans (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL,
  niche_id    UUID REFERENCES public.term_niches(id) ON DELETE SET NULL,
  input       TEXT NOT NULL,
  content     JSONB NOT NULL,
  model       TEXT,
  cost_usd    NUMERIC,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS term_plans_user ON public.term_plans (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.term_market_runs (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL,
  niche_id      UUID NOT NULL REFERENCES public.term_niches(id) ON DELETE CASCADE,
  source        TEXT NOT NULL,               -- trends | reddit | x | tiktok | amazon | anuncios | transparencia
  queries       TEXT[] NOT NULL DEFAULT '{}',
  apify_run_id  TEXT,
  status        TEXT NOT NULL DEFAULT 'rodando', -- rodando | pronta | erro
  error         TEXT,
  items         INT,
  cost_usd      NUMERIC,
  started_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at   TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS term_market_runs_niche ON public.term_market_runs (niche_id, started_at DESC);
CREATE INDEX IF NOT EXISTS term_market_runs_open ON public.term_market_runs (status) WHERE status = 'rodando';

CREATE TABLE IF NOT EXISTS public.term_market_items (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id      UUID NOT NULL REFERENCES public.term_market_runs(id) ON DELETE CASCADE,
  niche_id    UUID NOT NULL,
  source      TEXT NOT NULL,
  query       TEXT,
  title       TEXT,
  url         TEXT,
  metrics     JSONB,          -- views, curtidas, comentários, nota, preço, série do Trends…
  posted_at   TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS term_market_items_niche ON public.term_market_items (niche_id, source, created_at DESC);

-- Só o servidor (chave de serviço) lê e grava estas tabelas.
ALTER TABLE public.term_niches        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.term_areas         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.term_translations  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.term_readings      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.term_plans         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.term_market_runs   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.term_market_items  ENABLE ROW LEVEL SECURITY;

-- Ação de conversão de checkout pelo nome: "checkout…", "topo check", "TOPOCR-CK", "CK Gringa", "ckfd01".
CREATE OR REPLACE FUNCTION public.term_is_checkout(name TEXT) RETURNS BOOLEAN
LANGUAGE sql IMMUTABLE AS $$ SELECT name ~* '(check|(^|[^a-z])ck)' $$;

-- Termos de um conjunto de campanhas, somados no banco.
--   p_from..p_to         período da tela
--   p_prev_from          começo do período anterior (de mesmo tamanho), que vai até p_from - 1
--   p_recent             começo dos últimos 7 dias; os 7 anteriores vão até p_recent - 1
--   p_seen_from          até onde olhar para saber quando o termo apareceu pela primeira vez
-- Só voltam termos com clique ou conversão no período da tela.
CREATE OR REPLACE FUNCTION public.term_rollup(p_ids UUID[], p_from DATE, p_to DATE, p_prev_from DATE, p_recent DATE, p_seen_from DATE)
RETURNS TABLE (
  term TEXT, cost NUMERIC, clicks BIGINT, impressions BIGINT, conversions NUMERIC, conv_value NUMERIC, checkouts NUMERIC,
  products UUID[], cost_prev NUMERIC, clicks_prev BIGINT, conv_prev NUMERIC,
  clicks_7 BIGINT, clicks_p7 BIGINT, cost_7 NUMERIC, conv_7 NUMERIC, first_seen DATE
)
LANGUAGE sql STABLE AS $$
  WITH base AS (
    SELECT lower(btrim(regexp_replace(s.search_term, '\s+', ' ', 'g'))) AS term,
           s.product_id, s.date, coalesce(s.cost, 0) AS cost, coalesce(s.clicks, 0) AS clicks,
           coalesce(s.impressions, 0) AS impressions,
           -- Venda = conversões das ações que não são checkout (a campanha pode ter o checkout como conversão principal).
           CASE WHEN s.conversion_actions IS NULL THEN coalesce(s.conversions, 0) ELSE (
             SELECT coalesce(sum((e.value->>'c')::numeric), 0) FROM jsonb_each(s.conversion_actions) e WHERE NOT public.term_is_checkout(e.key)
           ) END AS conversions,
           coalesce((s.google_metrics->>'conversions_value')::numeric, 0) AS val,
           CASE WHEN s.conversion_actions IS NULL THEN 0 ELSE (
             SELECT coalesce(sum((e.value->>'a')::numeric), 0) FROM jsonb_each(s.conversion_actions) e WHERE public.term_is_checkout(e.key)
           ) END AS ck
    FROM public.search_terms s
    WHERE s.product_id = ANY(p_ids) AND s.date BETWEEN least(p_seen_from, p_prev_from) AND p_to
  )
  SELECT term,
    sum(cost) FILTER (WHERE date >= p_from), sum(clicks) FILTER (WHERE date >= p_from)::bigint,
    sum(impressions) FILTER (WHERE date >= p_from)::bigint, sum(conversions) FILTER (WHERE date >= p_from),
    sum(val) FILTER (WHERE date >= p_from), sum(ck) FILTER (WHERE date >= p_from),
    array_agg(DISTINCT product_id) FILTER (WHERE date >= p_from AND (clicks > 0 OR conversions > 0)),
    sum(cost) FILTER (WHERE date >= p_prev_from AND date < p_from), sum(clicks) FILTER (WHERE date >= p_prev_from AND date < p_from)::bigint,
    sum(conversions) FILTER (WHERE date >= p_prev_from AND date < p_from),
    sum(clicks) FILTER (WHERE date >= p_recent)::bigint, sum(clicks) FILTER (WHERE date >= p_recent - 7 AND date < p_recent)::bigint,
    sum(cost) FILTER (WHERE date >= p_recent), sum(conversions) FILTER (WHERE date >= p_recent),
    min(date) FILTER (WHERE clicks > 0)
  FROM base
  GROUP BY term
  HAVING coalesce(sum(clicks) FILTER (WHERE date >= p_from), 0) > 0 OR coalesce(sum(conversions) FILTER (WHERE date >= p_from), 0) > 0
$$;

-- Os termos que mais trazem clique em cada campanha (para descobrir o nicho de
-- campanha sem marcação no nome) e se a campanha mede checkout.
CREATE OR REPLACE FUNCTION public.term_campaign_top(p_ids UUID[], p_from DATE, p_limit INT)
RETURNS TABLE (product_id UUID, term TEXT, clicks BIGINT, has_checkout BOOLEAN)
LANGUAGE sql STABLE AS $$
  WITH t AS (
    SELECT s.product_id, lower(btrim(s.search_term)) AS term, sum(coalesce(s.clicks, 0))::bigint AS clicks,
           bool_or(s.conversion_actions IS NOT NULL AND EXISTS (SELECT 1 FROM jsonb_object_keys(s.conversion_actions) k WHERE public.term_is_checkout(k))) AS ck
    FROM public.search_terms s
    WHERE s.product_id = ANY(p_ids) AND s.date >= p_from
    GROUP BY 1, 2
  ), r AS (
    SELECT t.*, row_number() OVER (PARTITION BY t.product_id ORDER BY t.clicks DESC) AS n,
           bool_or(t.ck) OVER (PARTITION BY t.product_id) AS camp_ck
    FROM t
  )
  SELECT product_id, term, clicks, camp_ck FROM r WHERE n <= p_limit
$$;

-- Dia a dia e campanha a campanha de um termo (ou de vários, na família).
CREATE OR REPLACE FUNCTION public.term_detail(p_ids UUID[], p_terms TEXT[], p_from DATE, p_to DATE)
RETURNS TABLE (product_id UUID, date DATE, keyword TEXT, keyword_match_type TEXT, cost NUMERIC, clicks BIGINT, conversions NUMERIC, checkouts NUMERIC)
LANGUAGE sql STABLE AS $$
  SELECT s.product_id, s.date, s.keyword, s.keyword_match_type, sum(coalesce(s.cost, 0)), sum(coalesce(s.clicks, 0))::bigint,
         sum(CASE WHEN s.conversion_actions IS NULL THEN coalesce(s.conversions, 0) ELSE (
           SELECT coalesce(sum((e.value->>'c')::numeric), 0) FROM jsonb_each(s.conversion_actions) e WHERE NOT public.term_is_checkout(e.key)
         ) END),
         sum(CASE WHEN s.conversion_actions IS NULL THEN 0 ELSE (
           SELECT coalesce(sum((e.value->>'a')::numeric), 0) FROM jsonb_each(s.conversion_actions) e WHERE public.term_is_checkout(e.key)
         ) END)
  FROM public.search_terms s
  WHERE s.product_id = ANY(p_ids) AND s.date BETWEEN p_from AND p_to
    AND lower(btrim(regexp_replace(s.search_term, '\s+', ' ', 'g'))) = ANY(p_terms)
  GROUP BY 1, 2, 3, 4
$$;

-- Só o servidor chama, e com tempo de sobra: emagrecimento passa de 100 mil linhas.
REVOKE ALL ON FUNCTION public.term_rollup(UUID[], DATE, DATE, DATE, DATE, DATE) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.term_campaign_top(UUID[], DATE, INT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.term_detail(UUID[], TEXT[], DATE, DATE) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.term_rollup(UUID[], DATE, DATE, DATE, DATE, DATE) TO service_role;
GRANT EXECUTE ON FUNCTION public.term_campaign_top(UUID[], DATE, INT) TO service_role;
GRANT EXECUTE ON FUNCTION public.term_detail(UUID[], TEXT[], DATE, DATE) TO service_role;
ALTER FUNCTION public.term_rollup(UUID[], DATE, DATE, DATE, DATE, DATE) SET statement_timeout = '60s';
ALTER FUNCTION public.term_campaign_top(UUID[], DATE, INT) SET statement_timeout = '60s';
ALTER FUNCTION public.term_detail(UUID[], TEXT[], DATE, DATE) SET statement_timeout = '60s';
