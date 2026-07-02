
-- ============================================================================
-- FASE 2: Solicitações de compra + fluxo de aprovação em cadeia
-- ============================================================================

-- Status do fluxo
CREATE TYPE public.solicitation_status AS ENUM (
  'rascunho',
  'aguardando_gerente',
  'aguardando_compras',
  'aguardando_gerente_compras',
  'aguardando_comprovante',
  'aguardando_pagamento',
  'concluido',
  'rejeitado',
  'cancelado'
);

CREATE TYPE public.solicitation_priority AS ENUM ('baixa', 'normal', 'alta', 'urgente');

-- Sequência para número humano da solicitação
CREATE SEQUENCE public.solicitation_number_seq START 1;

CREATE OR REPLACE FUNCTION public.generate_solicitation_number()
RETURNS TEXT
LANGUAGE sql
AS $$
  SELECT 'SOL-' || LPAD(nextval('public.solicitation_number_seq')::text, 6, '0');
$$;

-- ========== solicitations ==========
CREATE TABLE public.solicitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  number TEXT NOT NULL UNIQUE DEFAULT public.generate_solicitation_number(),
  title TEXT NOT NULL,
  justification TEXT,
  priority solicitation_priority NOT NULL DEFAULT 'normal',
  status solicitation_status NOT NULL DEFAULT 'rascunho',
  requester_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
  company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
  destination_id UUID REFERENCES public.destinations(id) ON DELETE SET NULL,
  estimated_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  final_total NUMERIC(14,2),
  needed_by DATE,
  submitted_at TIMESTAMPTZ,
  approved_manager_at TIMESTAMPTZ,
  approved_manager_by UUID REFERENCES auth.users(id),
  approved_purchases_at TIMESTAMPTZ,
  approved_purchases_by UUID REFERENCES auth.users(id),
  approved_purchases_manager_at TIMESTAMPTZ,
  approved_purchases_manager_by UUID REFERENCES auth.users(id),
  paid_at TIMESTAMPTZ,
  paid_by UUID REFERENCES auth.users(id),
  completed_at TIMESTAMPTZ,
  rejected_at TIMESTAMPTZ,
  rejected_by UUID REFERENCES auth.users(id),
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_solicitations_status ON public.solicitations(status);
CREATE INDEX idx_solicitations_requester ON public.solicitations(requester_id);
CREATE INDEX idx_solicitations_department ON public.solicitations(department_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.solicitations TO authenticated;
GRANT ALL ON public.solicitations TO service_role;
ALTER TABLE public.solicitations ENABLE ROW LEVEL SECURITY;

-- Helper: usuário pode ver a solicitação?
CREATE OR REPLACE FUNCTION public.can_view_solicitation(_user_id UUID, _requester_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    _user_id = _requester_id
    OR public.has_role(_user_id, 'admin')
    OR public.has_role(_user_id, 'gerente')
    OR public.has_role(_user_id, 'compras')
    OR public.has_role(_user_id, 'gerente_compras')
    OR public.has_role(_user_id, 'financeiro')
    OR public.has_role(_user_id, 'estoque');
$$;

CREATE POLICY "View solicitations by role or ownership"
  ON public.solicitations FOR SELECT
  TO authenticated
  USING (public.can_view_solicitation(auth.uid(), requester_id));

CREATE POLICY "Requester creates own solicitation"
  ON public.solicitations FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = requester_id);

-- Update: solicitante em rascunho, ou papéis do fluxo em qualquer status
CREATE POLICY "Update solicitations by workflow role or owner draft"
  ON public.solicitations FOR UPDATE
  TO authenticated
  USING (
    (auth.uid() = requester_id AND status = 'rascunho')
    OR public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'gerente')
    OR public.has_role(auth.uid(), 'compras')
    OR public.has_role(auth.uid(), 'gerente_compras')
    OR public.has_role(auth.uid(), 'financeiro')
  );

CREATE POLICY "Delete draft by owner or admin"
  ON public.solicitations FOR DELETE
  TO authenticated
  USING (
    (auth.uid() = requester_id AND status = 'rascunho')
    OR public.has_role(auth.uid(), 'admin')
  );

CREATE TRIGGER trg_solicitations_updated_at
  BEFORE UPDATE ON public.solicitations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ========== solicitation_items ==========
CREATE TABLE public.solicitation_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  solicitation_id UUID NOT NULL REFERENCES public.solicitations(id) ON DELETE CASCADE,
  item_id UUID REFERENCES public.items(id) ON DELETE SET NULL,
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  description TEXT NOT NULL,
  quantity NUMERIC(14,3) NOT NULL DEFAULT 1,
  unit TEXT NOT NULL DEFAULT 'un',
  estimated_unit_price NUMERIC(14,2) NOT NULL DEFAULT 0,
  estimated_total NUMERIC(14,2) GENERATED ALWAYS AS (quantity * estimated_unit_price) STORED,
  notes TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_solicitation_items_sol ON public.solicitation_items(solicitation_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.solicitation_items TO authenticated;
GRANT ALL ON public.solicitation_items TO service_role;
ALTER TABLE public.solicitation_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "View items follows solicitation"
  ON public.solicitation_items FOR SELECT
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.solicitations s WHERE s.id = solicitation_id AND public.can_view_solicitation(auth.uid(), s.requester_id)));

CREATE POLICY "Mutate items follows solicitation"
  ON public.solicitation_items FOR ALL
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.solicitations s
    WHERE s.id = solicitation_id
      AND ((auth.uid() = s.requester_id AND s.status = 'rascunho') OR public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'compras'))
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.solicitations s
    WHERE s.id = solicitation_id
      AND ((auth.uid() = s.requester_id AND s.status = 'rascunho') OR public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'compras'))
  ));

CREATE TRIGGER trg_solicitation_items_updated_at
  BEFORE UPDATE ON public.solicitation_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Recalcular total da solicitação quando itens mudam
CREATE OR REPLACE FUNCTION public.recalc_solicitation_total()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  _sol_id UUID;
BEGIN
  _sol_id := COALESCE(NEW.solicitation_id, OLD.solicitation_id);
  UPDATE public.solicitations
    SET estimated_total = COALESCE((SELECT SUM(estimated_total) FROM public.solicitation_items WHERE solicitation_id = _sol_id), 0)
    WHERE id = _sol_id;
  RETURN NULL;
END;
$$;

CREATE TRIGGER trg_recalc_sol_total
  AFTER INSERT OR UPDATE OR DELETE ON public.solicitation_items
  FOR EACH ROW EXECUTE FUNCTION public.recalc_solicitation_total();

-- ========== solicitation_history ==========
CREATE TABLE public.solicitation_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  solicitation_id UUID NOT NULL REFERENCES public.solicitations(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  from_status solicitation_status,
  to_status solicitation_status,
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_sol_history_sol ON public.solicitation_history(solicitation_id, created_at DESC);

GRANT SELECT, INSERT ON public.solicitation_history TO authenticated;
GRANT ALL ON public.solicitation_history TO service_role;
ALTER TABLE public.solicitation_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "View history follows solicitation"
  ON public.solicitation_history FOR SELECT
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.solicitations s WHERE s.id = solicitation_id AND public.can_view_solicitation(auth.uid(), s.requester_id)));

CREATE POLICY "Insert history follows solicitation"
  ON public.solicitation_history FOR INSERT
  TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.solicitations s WHERE s.id = solicitation_id AND public.can_view_solicitation(auth.uid(), s.requester_id)));

-- ========== solicitation_comments ==========
CREATE TABLE public.solicitation_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  solicitation_id UUID NOT NULL REFERENCES public.solicitations(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_sol_comments_sol ON public.solicitation_comments(solicitation_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.solicitation_comments TO authenticated;
GRANT ALL ON public.solicitation_comments TO service_role;
ALTER TABLE public.solicitation_comments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "View comments follows solicitation"
  ON public.solicitation_comments FOR SELECT
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.solicitations s WHERE s.id = solicitation_id AND public.can_view_solicitation(auth.uid(), s.requester_id)));

CREATE POLICY "Insert comments if can view"
  ON public.solicitation_comments FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = author_id
    AND EXISTS (SELECT 1 FROM public.solicitations s WHERE s.id = solicitation_id AND public.can_view_solicitation(auth.uid(), s.requester_id))
  );

CREATE POLICY "Edit own comments"
  ON public.solicitation_comments FOR UPDATE
  TO authenticated
  USING (auth.uid() = author_id) WITH CHECK (auth.uid() = author_id);

CREATE POLICY "Delete own comments or admin"
  ON public.solicitation_comments FOR DELETE
  TO authenticated
  USING (auth.uid() = author_id OR public.has_role(auth.uid(), 'admin'));

-- ========== solicitation_attachments ==========
CREATE TABLE public.solicitation_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  solicitation_id UUID NOT NULL REFERENCES public.solicitations(id) ON DELETE CASCADE,
  uploader_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'geral',
  filename TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  mime_type TEXT,
  size_bytes BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_sol_att_sol ON public.solicitation_attachments(solicitation_id);

GRANT SELECT, INSERT, DELETE ON public.solicitation_attachments TO authenticated;
GRANT ALL ON public.solicitation_attachments TO service_role;
ALTER TABLE public.solicitation_attachments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "View attachments follows solicitation"
  ON public.solicitation_attachments FOR SELECT
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.solicitations s WHERE s.id = solicitation_id AND public.can_view_solicitation(auth.uid(), s.requester_id)));

CREATE POLICY "Insert attachments follows solicitation"
  ON public.solicitation_attachments FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = uploader_id
    AND EXISTS (SELECT 1 FROM public.solicitations s WHERE s.id = solicitation_id AND public.can_view_solicitation(auth.uid(), s.requester_id))
  );

CREATE POLICY "Delete own attachments or admin"
  ON public.solicitation_attachments FOR DELETE
  TO authenticated
  USING (auth.uid() = uploader_id OR public.has_role(auth.uid(), 'admin'));

-- ============================================================================
-- Máquina de estados: submit / advance / reject / cancel
-- ============================================================================

CREATE OR REPLACE FUNCTION public.solicitation_submit(_id UUID)
RETURNS public.solicitations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _row public.solicitations;
BEGIN
  SELECT * INTO _row FROM public.solicitations WHERE id = _id FOR UPDATE;
  IF _row.id IS NULL THEN RAISE EXCEPTION 'Solicitação não encontrada'; END IF;
  IF _row.requester_id <> auth.uid() AND NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Sem permissão para enviar esta solicitação';
  END IF;
  IF _row.status <> 'rascunho' THEN RAISE EXCEPTION 'Solicitação já enviada'; END IF;

  UPDATE public.solicitations
    SET status = 'aguardando_gerente', submitted_at = now()
    WHERE id = _id
    RETURNING * INTO _row;

  INSERT INTO public.solicitation_history(solicitation_id, actor_id, action, from_status, to_status)
    VALUES (_id, auth.uid(), 'submeter', 'rascunho', 'aguardando_gerente');
  RETURN _row;
END;
$$;

CREATE OR REPLACE FUNCTION public.solicitation_advance(_id UUID, _comment TEXT DEFAULT NULL)
RETURNS public.solicitations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _row public.solicitations;
  _next public.solicitation_status;
  _required_role public.app_role;
BEGIN
  SELECT * INTO _row FROM public.solicitations WHERE id = _id FOR UPDATE;
  IF _row.id IS NULL THEN RAISE EXCEPTION 'Solicitação não encontrada'; END IF;

  CASE _row.status
    WHEN 'aguardando_gerente' THEN _next := 'aguardando_compras'; _required_role := 'gerente';
    WHEN 'aguardando_compras' THEN _next := 'aguardando_gerente_compras'; _required_role := 'compras';
    WHEN 'aguardando_gerente_compras' THEN _next := 'aguardando_comprovante'; _required_role := 'gerente_compras';
    WHEN 'aguardando_comprovante' THEN _next := 'aguardando_pagamento'; _required_role := 'compras';
    WHEN 'aguardando_pagamento' THEN _next := 'concluido'; _required_role := 'financeiro';
    ELSE RAISE EXCEPTION 'Solicitação no status % não pode avançar', _row.status;
  END CASE;

  IF NOT (public.has_role(auth.uid(), _required_role) OR public.has_role(auth.uid(), 'admin')) THEN
    RAISE EXCEPTION 'Sem permissão para avançar (requer %)', _required_role;
  END IF;

  UPDATE public.solicitations SET
    status = _next,
    approved_manager_at = CASE WHEN _next = 'aguardando_compras' THEN now() ELSE approved_manager_at END,
    approved_manager_by = CASE WHEN _next = 'aguardando_compras' THEN auth.uid() ELSE approved_manager_by END,
    approved_purchases_at = CASE WHEN _next = 'aguardando_gerente_compras' THEN now() ELSE approved_purchases_at END,
    approved_purchases_by = CASE WHEN _next = 'aguardando_gerente_compras' THEN auth.uid() ELSE approved_purchases_by END,
    approved_purchases_manager_at = CASE WHEN _next = 'aguardando_comprovante' THEN now() ELSE approved_purchases_manager_at END,
    approved_purchases_manager_by = CASE WHEN _next = 'aguardando_comprovante' THEN auth.uid() ELSE approved_purchases_manager_by END,
    paid_at = CASE WHEN _next = 'concluido' THEN now() ELSE paid_at END,
    paid_by = CASE WHEN _next = 'concluido' THEN auth.uid() ELSE paid_by END,
    completed_at = CASE WHEN _next = 'concluido' THEN now() ELSE completed_at END
    WHERE id = _id
    RETURNING * INTO _row;

  INSERT INTO public.solicitation_history(solicitation_id, actor_id, action, from_status, to_status, comment)
    VALUES (_id, auth.uid(), 'avancar', _row.status, _next, _comment);

  RETURN _row;
END;
$$;

CREATE OR REPLACE FUNCTION public.solicitation_reject(_id UUID, _reason TEXT)
RETURNS public.solicitations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _row public.solicitations; _from public.solicitation_status;
BEGIN
  SELECT * INTO _row FROM public.solicitations WHERE id = _id FOR UPDATE;
  IF _row.id IS NULL THEN RAISE EXCEPTION 'Solicitação não encontrada'; END IF;
  IF _row.status IN ('rascunho','concluido','rejeitado','cancelado') THEN
    RAISE EXCEPTION 'Solicitação no status % não pode ser rejeitada', _row.status;
  END IF;
  IF NOT (
    public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'gerente')
    OR public.has_role(auth.uid(),'compras') OR public.has_role(auth.uid(),'gerente_compras')
    OR public.has_role(auth.uid(),'financeiro')
  ) THEN RAISE EXCEPTION 'Sem permissão para rejeitar'; END IF;

  _from := _row.status;
  UPDATE public.solicitations SET
    status = 'rejeitado',
    rejected_at = now(), rejected_by = auth.uid(), rejection_reason = _reason
    WHERE id = _id RETURNING * INTO _row;

  INSERT INTO public.solicitation_history(solicitation_id, actor_id, action, from_status, to_status, comment)
    VALUES (_id, auth.uid(), 'rejeitar', _from, 'rejeitado', _reason);
  RETURN _row;
END;
$$;

CREATE OR REPLACE FUNCTION public.solicitation_cancel(_id UUID, _reason TEXT DEFAULT NULL)
RETURNS public.solicitations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _row public.solicitations; _from public.solicitation_status;
BEGIN
  SELECT * INTO _row FROM public.solicitations WHERE id = _id FOR UPDATE;
  IF _row.id IS NULL THEN RAISE EXCEPTION 'Solicitação não encontrada'; END IF;
  IF _row.status IN ('concluido','rejeitado','cancelado') THEN
    RAISE EXCEPTION 'Solicitação no status % não pode ser cancelada', _row.status;
  END IF;
  IF _row.requester_id <> auth.uid() AND NOT public.has_role(auth.uid(),'admin') THEN
    RAISE EXCEPTION 'Sem permissão para cancelar';
  END IF;
  _from := _row.status;
  UPDATE public.solicitations SET status='cancelado' WHERE id=_id RETURNING * INTO _row;
  INSERT INTO public.solicitation_history(solicitation_id, actor_id, action, from_status, to_status, comment)
    VALUES (_id, auth.uid(), 'cancelar', _from, 'cancelado', _reason);
  RETURN _row;
END;
$$;
