
-- ============ ESTOQUE ============
CREATE TABLE public.stock_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID REFERENCES public.items(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  sku TEXT,
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  unit TEXT NOT NULL DEFAULT 'un',
  quantity NUMERIC(14,3) NOT NULL DEFAULT 0,
  min_quantity NUMERIC(14,3) NOT NULL DEFAULT 0,
  location TEXT,
  is_tool BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.stock_items TO authenticated;
GRANT ALL ON public.stock_items TO service_role;
ALTER TABLE public.stock_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth read stock" ON public.stock_items FOR SELECT TO authenticated USING (true);
CREATE POLICY "stock write" ON public.stock_items FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'estoque'));
CREATE POLICY "stock update" ON public.stock_items FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'estoque'));
CREATE POLICY "stock delete" ON public.stock_items FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(),'admin'));
CREATE TRIGGER trg_stock_items_updated_at BEFORE UPDATE ON public.stock_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TYPE public.stock_movement_type AS ENUM ('entrada','saida','ajuste','emprestimo','devolucao');

CREATE TABLE public.stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stock_item_id UUID NOT NULL REFERENCES public.stock_items(id) ON DELETE CASCADE,
  type public.stock_movement_type NOT NULL,
  quantity NUMERIC(14,3) NOT NULL,
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  loan_id UUID,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.stock_movements TO authenticated;
GRANT ALL ON public.stock_movements TO service_role;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth read mov" ON public.stock_movements FOR SELECT TO authenticated USING (true);
CREATE POLICY "auth write mov" ON public.stock_movements FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'estoque'));

CREATE TYPE public.tool_loan_status AS ENUM ('ativo','devolvido','atrasado');

CREATE TABLE public.tool_loans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stock_item_id UUID NOT NULL REFERENCES public.stock_items(id) ON DELETE RESTRICT,
  borrower_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  quantity NUMERIC(14,3) NOT NULL DEFAULT 1,
  borrowed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  borrowed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  due_at TIMESTAMPTZ,
  returned_at TIMESTAMPTZ,
  returned_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  status public.tool_loan_status NOT NULL DEFAULT 'ativo',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.tool_loans TO authenticated;
GRANT ALL ON public.tool_loans TO service_role;
ALTER TABLE public.tool_loans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth read loans" ON public.tool_loans FOR SELECT TO authenticated
  USING (borrower_id = auth.uid() OR public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'estoque'));
CREATE POLICY "loans write" ON public.tool_loans FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'estoque'));
CREATE POLICY "loans update" ON public.tool_loans FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'estoque'));
CREATE TRIGGER trg_tool_loans_updated_at BEFORE UPDATE ON public.tool_loans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- RPC: emprestar
CREATE OR REPLACE FUNCTION public.create_tool_loan(_stock_item_id UUID, _borrower_id UUID, _quantity NUMERIC, _due_at TIMESTAMPTZ, _notes TEXT DEFAULT NULL)
RETURNS public.tool_loans LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _loan public.tool_loans; _si public.stock_items;
BEGIN
  IF NOT (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'estoque')) THEN
    RAISE EXCEPTION 'Sem permissão';
  END IF;
  SELECT * INTO _si FROM public.stock_items WHERE id = _stock_item_id FOR UPDATE;
  IF _si.id IS NULL THEN RAISE EXCEPTION 'Item não encontrado'; END IF;
  IF _si.quantity < _quantity THEN RAISE EXCEPTION 'Estoque insuficiente (% disponível)', _si.quantity; END IF;

  INSERT INTO public.tool_loans(stock_item_id, borrower_id, quantity, due_at, borrowed_by, notes)
    VALUES (_stock_item_id, _borrower_id, _quantity, _due_at, auth.uid(), _notes)
    RETURNING * INTO _loan;

  UPDATE public.stock_items SET quantity = quantity - _quantity WHERE id = _stock_item_id;

  INSERT INTO public.stock_movements(stock_item_id, type, quantity, actor_id, loan_id, notes)
    VALUES (_stock_item_id, 'emprestimo', _quantity, auth.uid(), _loan.id, _notes);

  RETURN _loan;
END; $$;

-- RPC: devolver
CREATE OR REPLACE FUNCTION public.return_tool_loan(_loan_id UUID, _notes TEXT DEFAULT NULL)
RETURNS public.tool_loans LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _loan public.tool_loans;
BEGIN
  IF NOT (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'estoque')) THEN
    RAISE EXCEPTION 'Sem permissão';
  END IF;
  SELECT * INTO _loan FROM public.tool_loans WHERE id = _loan_id FOR UPDATE;
  IF _loan.id IS NULL THEN RAISE EXCEPTION 'Empréstimo não encontrado'; END IF;
  IF _loan.status = 'devolvido' THEN RAISE EXCEPTION 'Já devolvido'; END IF;

  UPDATE public.tool_loans SET status='devolvido', returned_at=now(), returned_by=auth.uid()
    WHERE id=_loan_id RETURNING * INTO _loan;
  UPDATE public.stock_items SET quantity = quantity + _loan.quantity WHERE id = _loan.stock_item_id;
  INSERT INTO public.stock_movements(stock_item_id, type, quantity, actor_id, loan_id, notes)
    VALUES (_loan.stock_item_id, 'devolucao', _loan.quantity, auth.uid(), _loan.id, _notes);
  RETURN _loan;
END; $$;

-- RPC: movimentar (entrada/saida/ajuste)
CREATE OR REPLACE FUNCTION public.create_stock_movement(_stock_item_id UUID, _type public.stock_movement_type, _quantity NUMERIC, _notes TEXT DEFAULT NULL)
RETURNS public.stock_movements LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _mov public.stock_movements; _delta NUMERIC;
BEGIN
  IF NOT (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'estoque')) THEN
    RAISE EXCEPTION 'Sem permissão';
  END IF;
  IF _type IN ('emprestimo','devolucao') THEN
    RAISE EXCEPTION 'Use as funções específicas de empréstimo/devolução';
  END IF;
  _delta := CASE _type WHEN 'entrada' THEN _quantity WHEN 'saida' THEN -_quantity WHEN 'ajuste' THEN _quantity END;
  UPDATE public.stock_items SET quantity = quantity + _delta WHERE id = _stock_item_id;
  INSERT INTO public.stock_movements(stock_item_id, type, quantity, actor_id, notes)
    VALUES (_stock_item_id, _type, _quantity, auth.uid(), _notes) RETURNING * INTO _mov;
  RETURN _mov;
END; $$;

-- ============ NOTIFICATIONS ============
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT,
  link TEXT,
  type TEXT,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_notifications_user_created ON public.notifications(user_id, created_at DESC);
GRANT SELECT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own read notif" ON public.notifications FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "own update notif" ON public.notifications FOR UPDATE TO authenticated USING (user_id = auth.uid());
CREATE POLICY "own delete notif" ON public.notifications FOR DELETE TO authenticated USING (user_id = auth.uid());

ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;

-- Trigger: notificar mudança de status
CREATE OR REPLACE FUNCTION public.notify_solicitation_status()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _target_role public.app_role; _link TEXT; _title TEXT;
BEGIN
  IF NEW.status = OLD.status THEN RETURN NEW; END IF;
  _link := '/app/solicitacoes/' || NEW.id::text;

  -- Notificar solicitante
  _title := 'Solicitação ' || NEW.number || ': ' || NEW.status;
  INSERT INTO public.notifications(user_id, title, message, link, type)
    VALUES (NEW.requester_id, _title, COALESCE(NEW.title,''), _link, 'status');

  -- Notificar próximo aprovador (pool via role)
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
    WHERE ur.role = _target_role AND ur.user_id <> NEW.requester_id;
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_notify_solicitation_status
  AFTER UPDATE OF status ON public.solicitations
  FOR EACH ROW EXECUTE FUNCTION public.notify_solicitation_status();

-- Trigger: notificar novo comentário
CREATE OR REPLACE FUNCTION public.notify_solicitation_comment()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _req UUID; _num TEXT;
BEGIN
  SELECT requester_id, number INTO _req, _num FROM public.solicitations WHERE id = NEW.solicitation_id;
  IF _req IS NOT NULL AND _req <> NEW.author_id THEN
    INSERT INTO public.notifications(user_id, title, message, link, type)
      VALUES (_req, 'Novo comentário em ' || _num, LEFT(NEW.body, 200), '/app/solicitacoes/'||NEW.solicitation_id::text, 'comentario');
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_notify_solicitation_comment
  AFTER INSERT ON public.solicitation_comments
  FOR EACH ROW EXECUTE FUNCTION public.notify_solicitation_comment();
