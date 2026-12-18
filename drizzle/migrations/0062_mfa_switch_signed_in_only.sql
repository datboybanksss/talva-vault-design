REVOKE ALL ON FUNCTION public.mfa_enforced() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mfa_enforced() TO authenticated, service_role;