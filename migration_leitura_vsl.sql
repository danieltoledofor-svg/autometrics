-- Leitura automática da VSL, dentro da aba Páginas.
--
-- Rode no SQL Editor do Supabase, sem nada selecionado. Pode rodar de novo sem problema.
--
-- A leitura (dor, mecanismos, persona, promessa…) fica na própria linha da transcrição:
-- usar a VSL em outra página traz os dados juntos, sem pagar de novo.

ALTER TABLE public.page_transcripts ADD COLUMN IF NOT EXISTS analysis JSONB;

NOTIFY pgrst, 'reload schema';
