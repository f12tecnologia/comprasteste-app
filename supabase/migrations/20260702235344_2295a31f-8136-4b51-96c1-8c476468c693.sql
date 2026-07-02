-- 1) Tabela de delegações
CREATE TABLE public.approval_delegations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  delegator_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  delegate_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ends_at TIMESTAMPTZ NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT approval_delegations_diff CHECK (delegator_id <> delegate_id)
);

-- Validação de período via trigger (CHECK não pode usar now())
CREATE OR REPLACE FUNCTION public.validate_approval_delegation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.ends_at <= NEW.starts_at THEN
    RAISE EXCEPTION 'Data final deve ser posterior à data inicial';
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_validate_approval_delegation
  BEFORE INSERT OR UPDATE ON public.approval_delegations
  FOR EACH ROW EXECUTE FUNCTION public.validate_approval_delegation();

CREATE TRIGGER trg_approval_delegations_updated_at
  BEFORE UPDATE ON public.approval_delegations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_appr_deleg_delegate ON public.approval_delegations(delegate_id, active, ends_at);
CREATE INDEX idx_appr_deleg_delegator ON public.approval_delegations(delegator_id, active, ends_at);

-- 2) GRANT + RLS
GRANT SELECT, INSERT, UPDATE, DELETE ON public.approval_delegations TO authenticated;
GRANT ALL ON public.approval_delegations TO service_role;

ALTER TABLE public.approval_delegations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "delegations select own or as delegate or admin"
  ON public.approval_delegations FOR SELECT
  TO authenticated
  USING (
    delegator_id = auth.uid()
    OR delegate_id = auth.uid()
    OR public.has_role(auth.uid(), 'admin')
  );

CREATE POLICY "delegations insert by delegator or admin"
  ON public.approval_delegations FOR INSERT
  TO authenticated
  WITH CHECK (
    delegator_id = auth.uid()
    OR public.has_role(auth.uid(), 'admin')
  );

CREATE POLICY "delegations update by delegator or admin"
  ON public.approval_delegations FOR UPDATE
  TO authenticated
  USING (
    delegator_id = auth.uid()
    OR public.has_role(auth.uid(), 'admin')
  )
  WITH CHECK (
    delegator_id = auth.uid()
    OR public.has_role(auth.uid(), 'admin')
  );

CREATE POLICY "delegations delete by delegator or admin"
  ON public.approval_delegations FOR DELETE
  TO authenticated
  USING (
    delegator_id = auth.uid()
    OR public.has_role(auth.uid(), 'admin')
  );

-- 3) has_role considera delegações ativas
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = _user_id AND role = _role
    )
    OR EXISTS (
      SELECT 1 FROM public.approval_delegations d
      WHERE d.delegate_id = _user_id
        AND d.role = _role
        AND d.active = TRUE
        AND now() BETWEEN d.starts_at AND d.ends_at
    );
$$;

-- 4) Helper: minhas delegações ativas (como delegado)
CREATE OR REPLACE FUNCTION public.get_my_active_delegated_roles()
RETURNS TABLE(role app_role, delegator_id uuid, ends_at timestamptz)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT d.role, d.delegator_id, d.ends_at
    FROM public.approval_delegations d
   WHERE d.delegate_id = auth.uid()
     AND d.active = TRUE
     AND now() BETWEEN d.starts_at AND d.ends_at;
$$;