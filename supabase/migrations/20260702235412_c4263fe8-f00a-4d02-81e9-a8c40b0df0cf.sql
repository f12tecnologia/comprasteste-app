CREATE OR REPLACE FUNCTION public.get_my_roles()
RETURNS SETOF app_role
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.user_roles WHERE user_id = auth.uid()
  UNION
  SELECT role FROM public.approval_delegations
   WHERE delegate_id = auth.uid()
     AND active = TRUE
     AND now() BETWEEN starts_at AND ends_at;
$$;