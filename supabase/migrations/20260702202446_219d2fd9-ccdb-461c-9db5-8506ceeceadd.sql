
REVOKE EXECUTE ON FUNCTION public.create_tool_loan(UUID, UUID, NUMERIC, TIMESTAMPTZ, TEXT) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.return_tool_loan(UUID, TEXT) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.create_stock_movement(UUID, public.stock_movement_type, NUMERIC, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_tool_loan(UUID, UUID, NUMERIC, TIMESTAMPTZ, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.return_tool_loan(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_stock_movement(UUID, public.stock_movement_type, NUMERIC, TEXT) TO authenticated;
