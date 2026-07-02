
ALTER TABLE public.solicitations
  ADD COLUMN winning_supplier_id UUID REFERENCES public.suppliers(id) ON DELETE SET NULL,
  ADD COLUMN payment_method TEXT,
  ADD COLUMN invoice_number TEXT,
  ADD COLUMN tracking_code TEXT;

CREATE TABLE public.quotations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  solicitation_id UUID NOT NULL REFERENCES public.solicitations(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  payment_terms TEXT,
  delivery_days INTEGER,
  shipping_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  discount NUMERIC(14,2) NOT NULL DEFAULT 0,
  items_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  total NUMERIC(14,2) NOT NULL DEFAULT 0,
  notes TEXT,
  is_winner BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (solicitation_id, supplier_id)
);
CREATE INDEX idx_quotations_sol ON public.quotations(solicitation_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.quotations TO authenticated;
GRANT ALL ON public.quotations TO service_role;
ALTER TABLE public.quotations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "View quotations follows solicitation"
  ON public.quotations FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.solicitations s WHERE s.id = solicitation_id AND public.can_view_solicitation(auth.uid(), s.requester_id)));

CREATE POLICY "Manage quotations by purchases roles"
  ON public.quotations FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'compras') OR public.has_role(auth.uid(),'gerente_compras'))
  WITH CHECK (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'compras') OR public.has_role(auth.uid(),'gerente_compras'));

CREATE TRIGGER trg_quotations_updated_at
  BEFORE UPDATE ON public.quotations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.quotation_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_id UUID NOT NULL REFERENCES public.quotations(id) ON DELETE CASCADE,
  solicitation_item_id UUID NOT NULL REFERENCES public.solicitation_items(id) ON DELETE CASCADE,
  unit_price NUMERIC(14,2) NOT NULL DEFAULT 0,
  quantity NUMERIC(14,3) NOT NULL DEFAULT 1,
  total NUMERIC(14,2) GENERATED ALWAYS AS (quantity * unit_price) STORED,
  delivery_days INTEGER,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (quotation_id, solicitation_item_id)
);
CREATE INDEX idx_quot_items_q ON public.quotation_items(quotation_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.quotation_items TO authenticated;
GRANT ALL ON public.quotation_items TO service_role;
ALTER TABLE public.quotation_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "View quotation items follows quotation"
  ON public.quotation_items FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.quotations q JOIN public.solicitations s ON s.id = q.solicitation_id
    WHERE q.id = quotation_id AND public.can_view_solicitation(auth.uid(), s.requester_id)
  ));

CREATE POLICY "Manage quotation items by purchases roles"
  ON public.quotation_items FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'compras') OR public.has_role(auth.uid(),'gerente_compras'))
  WITH CHECK (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'compras') OR public.has_role(auth.uid(),'gerente_compras'));

CREATE OR REPLACE FUNCTION public.recalc_quotation_total()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
DECLARE _q UUID; _items_total NUMERIC(14,2);
BEGIN
  _q := COALESCE(NEW.quotation_id, OLD.quotation_id);
  SELECT COALESCE(SUM(total),0) INTO _items_total FROM public.quotation_items WHERE quotation_id = _q;
  UPDATE public.quotations
    SET items_total = _items_total,
        total = _items_total + COALESCE(shipping_cost,0) - COALESCE(discount,0)
    WHERE id = _q;
  RETURN NULL;
END; $$;

CREATE TRIGGER trg_recalc_quot_total
  AFTER INSERT OR UPDATE OR DELETE ON public.quotation_items
  FOR EACH ROW EXECUTE FUNCTION public.recalc_quotation_total();

CREATE OR REPLACE FUNCTION public.recalc_quotation_on_change()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.total := COALESCE(NEW.items_total,0) + COALESCE(NEW.shipping_cost,0) - COALESCE(NEW.discount,0);
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_quotations_recalc
  BEFORE INSERT OR UPDATE ON public.quotations
  FOR EACH ROW EXECUTE FUNCTION public.recalc_quotation_on_change();

CREATE OR REPLACE FUNCTION public.set_winning_quotation(_quotation_id UUID)
RETURNS public.quotations
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _q public.quotations; _sol_id UUID;
BEGIN
  SELECT * INTO _q FROM public.quotations WHERE id = _quotation_id;
  IF _q.id IS NULL THEN RAISE EXCEPTION 'Cotação não encontrada'; END IF;
  IF NOT (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'compras') OR public.has_role(auth.uid(),'gerente_compras')) THEN
    RAISE EXCEPTION 'Sem permissão';
  END IF;
  _sol_id := _q.solicitation_id;
  UPDATE public.quotations SET is_winner = FALSE WHERE solicitation_id = _sol_id;
  UPDATE public.quotations SET is_winner = TRUE WHERE id = _quotation_id RETURNING * INTO _q;
  UPDATE public.solicitations
    SET winning_supplier_id = _q.supplier_id, final_total = _q.total
    WHERE id = _sol_id;
  INSERT INTO public.solicitation_history(solicitation_id, actor_id, action, comment)
    VALUES (_sol_id, auth.uid(), 'cotacao_vencedora', 'Cotação selecionada como vencedora');
  RETURN _q;
END; $$;
