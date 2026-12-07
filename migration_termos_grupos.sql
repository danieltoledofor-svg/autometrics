-- Aba Termos: grupo de cada nicho (Nutra ou E-com), para separar os nichos
-- pelo que se anuncia. Nichos antigos ficam em Nutra.
-- Rode no SQL Editor do Supabase. Seguro para reexecutar.

ALTER TABLE public.term_niches
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'nutra';  -- 'nutra' | 'ecom'
