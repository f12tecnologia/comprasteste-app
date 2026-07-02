CREATE OR REPLACE FUNCTION public.generate_solicitation_number()
RETURNS TEXT
LANGUAGE sql
SET search_path = public
AS $$
  SELECT 'SOL-' || LPAD(nextval('public.solicitation_number_seq')::text, 6, '0');
$$;