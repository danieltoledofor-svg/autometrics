-- A mesma conta do Google em dois logins do Autometrics.
--
-- Publique o código novo ANTES de rodar este arquivo.
-- Rode no SQL Editor do Supabase, sem nada selecionado. Pode rodar de novo sem problema.
--
-- google_ads_clicks: o gclid deixa de ser único no banco inteiro e passa a ser
--   único por campanha. Cada login guarda o próprio clique, sem tirar do outro.
-- google_ads_accounts.sync_interval_min: intervalo mínimo, em minutos, entre
--   leituras da conta. Vazio = o ritmo normal.
-- Nenhuma linha é apagada nem alterada.

BEGIN;

DO $$
DECLARE
  pk_name TEXT;
  pk_cols TEXT[];
BEGIN
  SELECT c.conname, ARRAY(
      SELECT a.attname::TEXT FROM pg_attribute a
      WHERE a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey) ORDER BY a.attname)
    INTO pk_name, pk_cols
  FROM pg_constraint c
  WHERE c.conrelid = 'public.google_ads_clicks'::regclass AND c.contype = 'p';

  IF pk_cols IS DISTINCT FROM ARRAY['gclid', 'product_id'] THEN
    IF pk_name IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.google_ads_clicks DROP CONSTRAINT %I', pk_name);
    END IF;
    ALTER TABLE public.google_ads_clicks ADD PRIMARY KEY (gclid, product_id);
  END IF;
END $$;

ALTER TABLE public.google_ads_accounts ADD COLUMN IF NOT EXISTS sync_interval_min INTEGER;

COMMIT;

NOTIFY pgrst, 'reload schema';

-- Conferência: as duas colunas do resultado precisam dizer "ok".
SELECT
  CASE WHEN (
    SELECT COUNT(*) FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = 'public.google_ads_clicks'::regclass AND c.contype = 'p'
      AND a.attname IN ('gclid', 'product_id')
  ) = 2 THEN 'ok' ELSE 'FALTOU' END AS regra_dos_cliques,
  CASE WHEN EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'google_ads_accounts' AND column_name = 'sync_interval_min'
  ) THEN 'ok' ELSE 'FALTOU' END AS intervalo_da_conta;
