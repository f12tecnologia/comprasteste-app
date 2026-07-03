
CREATE TABLE public.receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  solicitation_id UUID NOT NULL REFERENCES public.solicitations(id) ON DELETE CASCADE,
  received_by UUID NOT NULL REFERENCES auth.users(id),
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  invoice_number TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.receipts TO authenticated;
GRANT ALL ON public.receipts TO service_role;
ALTER TABLE public.receipts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Receipts view" ON public.receipts FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(),'admin')
  OR public.has_role(auth.uid(),'estoque')
  OR public.has_role(auth.uid(),'compras')
  OR public.has_role(auth.uid(),'gerente_compras')
  OR public.has_role(auth.uid(),'financeiro')
  OR EXISTS (SELECT 1 FROM public.solicitations s WHERE s.id = solicitation_id AND s.requester_id = auth.uid())
);
CREATE POLICY "Receipts insert" ON public.receipts FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'estoque'));
CREATE POLICY "Receipts update" ON public.receipts FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'estoque'));
CREATE POLICY "Receipts delete" ON public.receipts FOR DELETE TO authenticated
USING (public.has_role(auth.uid(),'admin'));

CREATE TRIGGER trg_receipts_updated_at BEFORE UPDATE ON public.receipts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.receipt_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_id UUID NOT NULL REFERENCES public.receipts(id) ON DELETE CASCADE,
  solicitation_item_id UUID NOT NULL REFERENCES public.solicitation_items(id) ON DELETE CASCADE,
  stock_item_id UUID REFERENCES public.stock_items(id) ON DELETE SET NULL,
  quantity NUMERIC(14,3) NOT NULL CHECK (quantity > 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.receipt_items TO authenticated;
GRANT ALL ON public.receipt_items TO service_role;
ALTER TABLE public.receipt_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Receipt items view" ON public.receipt_items FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.receipts r WHERE r.id = receipt_id));
CREATE POLICY "Receipt items insert" ON public.receipt_items FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'estoque'));
CREATE POLICY "Receipt items update" ON public.receipt_items FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'estoque'));
CREATE POLICY "Receipt items delete" ON public.receipt_items FOR DELETE TO authenticated
USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'estoque'));

CREATE OR REPLACE FUNCTION public.create_receipt(
  _solicitation_id UUID,
  _invoice_number TEXT,
  _notes TEXT,
  _items JSONB
) RETURNS receipts
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _receipt public.receipts;
  _item JSONB;
  _sol public.solicitations;
  _req_enabled BOOLEAN;
BEGIN
  IF NOT (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'estoque')) THEN
    RAISE EXCEPTION 'Sem permissão';
  END IF;

  SELECT * INTO _sol FROM public.solicitations WHERE id = _solicitation_id;
  IF _sol.id IS NULL THEN RAISE EXCEPTION 'Solicitação não encontrada'; END IF;

  INSERT INTO public.receipts(solicitation_id, received_by, invoice_number, notes)
    VALUES (_solicitation_id, auth.uid(), NULLIF(_invoice_number,''), NULLIF(_notes,''))
    RETURNING * INTO _receipt;

  FOR _item IN SELECT * FROM jsonb_array_elements(COALESCE(_items,'[]'::jsonb))
  LOOP
    INSERT INTO public.receipt_items(receipt_id, solicitation_item_id, stock_item_id, quantity, notes)
      VALUES (
        _receipt.id,
        (_item->>'solicitation_item_id')::UUID,
        NULLIF(_item->>'stock_item_id','')::UUID,
        (_item->>'quantity')::NUMERIC,
        NULLIF(_item->>'notes','')
      );

    IF (_item->>'stock_item_id') IS NOT NULL AND (_item->>'stock_item_id') <> '' THEN
      UPDATE public.stock_items
        SET quantity = quantity + (_item->>'quantity')::NUMERIC
        WHERE id = (_item->>'stock_item_id')::UUID;

      INSERT INTO public.stock_movements(stock_item_id, type, quantity, actor_id, notes)
        VALUES (
          (_item->>'stock_item_id')::UUID,
          'entrada',
          (_item->>'quantity')::NUMERIC,
          auth.uid(),
          'Recebimento ' || _sol.number
        );
    END IF;
  END LOOP;

  SELECT notifications_enabled INTO _req_enabled FROM public.profiles WHERE id = _sol.requester_id;
  IF _sol.requester_id IS NOT NULL AND _sol.requester_id <> auth.uid() AND COALESCE(_req_enabled, TRUE) THEN
    INSERT INTO public.notifications(user_id, title, message, link, type)
    VALUES (
      _sol.requester_id,
      'Recebimento registrado: ' || _sol.number,
      COALESCE(_invoice_number, 'Sem NF'),
      '/app/solicitacoes/' || _sol.id::text,
      'recebimento'
    );
  END IF;

  INSERT INTO public.solicitation_history(solicitation_id, actor_id, action, comment)
    VALUES (_solicitation_id, auth.uid(), 'recebimento', COALESCE('NF ' || _invoice_number, 'Recebimento registrado'));

  RETURN _receipt;
END; $$;
