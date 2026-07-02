
-- 1. Profiles: notifications_enabled
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE;

-- 2. app_settings (singleton)
CREATE TABLE IF NOT EXISTS public.app_settings (
  id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id = TRUE),
  company_name TEXT NOT NULL DEFAULT 'Minha Empresa',
  logo_url TEXT,
  currency TEXT NOT NULL DEFAULT 'BRL',
  approval_deadline_days INTEGER NOT NULL DEFAULT 5,
  print_footer TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID
);

GRANT SELECT ON public.app_settings TO authenticated;
GRANT UPDATE, INSERT ON public.app_settings TO authenticated;
GRANT ALL ON public.app_settings TO service_role;

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Any authenticated can read settings"
  ON public.app_settings FOR SELECT TO authenticated USING (TRUE);

CREATE POLICY "Only admins can insert settings"
  ON public.app_settings FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Only admins can update settings"
  ON public.app_settings FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

INSERT INTO public.app_settings (id) VALUES (TRUE) ON CONFLICT (id) DO NOTHING;

CREATE TRIGGER app_settings_set_updated_at BEFORE UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Update notification triggers to respect preference
CREATE OR REPLACE FUNCTION public.notify_solicitation_status()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _target_role public.app_role; _link TEXT; _title TEXT; _req_enabled BOOLEAN;
BEGIN
  IF NEW.status = OLD.status THEN RETURN NEW; END IF;
  _link := '/app/solicitacoes/' || NEW.id::text;
  _title := 'Solicitação ' || NEW.number || ': ' || NEW.status;

  SELECT notifications_enabled INTO _req_enabled FROM public.profiles WHERE id = NEW.requester_id;
  IF COALESCE(_req_enabled, TRUE) THEN
    INSERT INTO public.notifications(user_id, title, message, link, type)
      VALUES (NEW.requester_id, _title, COALESCE(NEW.title,''), _link, 'status');
  END IF;

  _target_role := CASE NEW.status
    WHEN 'aguardando_gerente' THEN 'gerente'
    WHEN 'aguardando_compras' THEN 'compras'
    WHEN 'aguardando_gerente_compras' THEN 'gerente_compras'
    WHEN 'aguardando_comprovante' THEN 'compras'
    WHEN 'aguardando_pagamento' THEN 'financeiro'
    ELSE NULL END;

  IF _target_role IS NOT NULL THEN
    INSERT INTO public.notifications(user_id, title, message, link, type)
    SELECT ur.user_id, 'Nova pendência: ' || NEW.number, COALESCE(NEW.title,''), _link, 'pendencia'
    FROM public.user_roles ur
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE ur.role = _target_role
      AND ur.user_id <> NEW.requester_id
      AND COALESCE(p.notifications_enabled, TRUE);
  END IF;
  RETURN NEW;
END; $function$;

CREATE OR REPLACE FUNCTION public.notify_solicitation_comment()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _req UUID; _num TEXT; _enabled BOOLEAN;
BEGIN
  SELECT s.requester_id, s.number, p.notifications_enabled
    INTO _req, _num, _enabled
    FROM public.solicitations s
    LEFT JOIN public.profiles p ON p.id = s.requester_id
    WHERE s.id = NEW.solicitation_id;
  IF _req IS NOT NULL AND _req <> NEW.author_id AND COALESCE(_enabled, TRUE) THEN
    INSERT INTO public.notifications(user_id, title, message, link, type)
      VALUES (_req, 'Novo comentário em ' || _num, LEFT(NEW.body, 200), '/app/solicitacoes/'||NEW.solicitation_id::text, 'comentario');
  END IF;
  RETURN NEW;
END; $function$;

-- 4. Report summary function
CREATE OR REPLACE FUNCTION public.report_summary(
  _from TIMESTAMPTZ DEFAULT (now() - INTERVAL '12 months'),
  _to TIMESTAMPTZ DEFAULT now(),
  _department UUID DEFAULT NULL,
  _category UUID DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _result JSONB;
BEGIN
  IF NOT (
    public.has_role(auth.uid(),'admin')
    OR public.has_role(auth.uid(),'gerente')
    OR public.has_role(auth.uid(),'gerente_compras')
    OR public.has_role(auth.uid(),'financeiro')
  ) THEN
    RAISE EXCEPTION 'Sem permissão';
  END IF;

  WITH filtered AS (
    SELECT s.*
    FROM public.solicitations s
    WHERE s.created_at BETWEEN _from AND _to
      AND (_department IS NULL OR s.department_id = _department)
      AND (_category IS NULL OR s.category_id = _category)
  ),
  kpis AS (
    SELECT
      COUNT(*)::INT AS total_count,
      COALESCE(SUM(COALESCE(final_total, estimated_total, 0)), 0)::NUMERIC AS total_amount,
      COUNT(*) FILTER (WHERE status = 'concluido')::INT AS completed_count,
      COUNT(*) FILTER (WHERE status IN ('aguardando_gerente','aguardando_compras','aguardando_gerente_compras','aguardando_comprovante','aguardando_pagamento'))::INT AS pending_count,
      COALESCE(AVG(EXTRACT(EPOCH FROM (completed_at - submitted_at))/86400) FILTER (WHERE completed_at IS NOT NULL AND submitted_at IS NOT NULL), 0)::NUMERIC AS avg_days
    FROM filtered
  ),
  by_month AS (
    SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month,
           COALESCE(SUM(COALESCE(final_total, estimated_total, 0)), 0)::NUMERIC AS amount,
           COUNT(*)::INT AS count
    FROM filtered
    GROUP BY 1 ORDER BY 1
  ),
  by_category AS (
    SELECT c.name AS label,
           COALESCE(SUM(COALESCE(f.final_total, f.estimated_total, 0)), 0)::NUMERIC AS amount,
           COUNT(*)::INT AS count
    FROM filtered f
    LEFT JOIN public.categories c ON c.id = f.category_id
    GROUP BY c.name ORDER BY amount DESC
  ),
  by_department AS (
    SELECT d.name AS label,
           COALESCE(SUM(COALESCE(f.final_total, f.estimated_total, 0)), 0)::NUMERIC AS amount,
           COUNT(*)::INT AS count
    FROM filtered f
    LEFT JOIN public.departments d ON d.id = f.department_id
    GROUP BY d.name ORDER BY amount DESC LIMIT 10
  ),
  by_supplier AS (
    SELECT sup.name AS label,
           COALESCE(SUM(COALESCE(f.final_total, f.estimated_total, 0)), 0)::NUMERIC AS amount,
           COUNT(*)::INT AS count
    FROM filtered f
    LEFT JOIN public.suppliers sup ON sup.id = f.winning_supplier_id
    WHERE f.winning_supplier_id IS NOT NULL
    GROUP BY sup.name ORDER BY amount DESC LIMIT 10
  ),
  by_status AS (
    SELECT status::TEXT AS label, COUNT(*)::INT AS count,
           COALESCE(SUM(COALESCE(final_total, estimated_total, 0)), 0)::NUMERIC AS amount
    FROM filtered GROUP BY status
  )
  SELECT jsonb_build_object(
    'kpis', (SELECT to_jsonb(kpis) FROM kpis),
    'by_month', COALESCE((SELECT jsonb_agg(to_jsonb(by_month)) FROM by_month), '[]'::jsonb),
    'by_category', COALESCE((SELECT jsonb_agg(to_jsonb(by_category)) FROM by_category), '[]'::jsonb),
    'by_department', COALESCE((SELECT jsonb_agg(to_jsonb(by_department)) FROM by_department), '[]'::jsonb),
    'by_supplier', COALESCE((SELECT jsonb_agg(to_jsonb(by_supplier)) FROM by_supplier), '[]'::jsonb),
    'by_status', COALESCE((SELECT jsonb_agg(to_jsonb(by_status)) FROM by_status), '[]'::jsonb)
  ) INTO _result;

  RETURN _result;
END; $$;

-- 5. Avatars bucket policies
CREATE POLICY "Avatars: authenticated read"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'avatars');

CREATE POLICY "Avatars: user upload own folder"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Avatars: user update own folder"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Avatars: user delete own folder"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
