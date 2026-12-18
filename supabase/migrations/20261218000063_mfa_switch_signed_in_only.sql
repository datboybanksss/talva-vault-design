-- Guarded copy of the drizzle migration mfa_switch_signed_in_only: REVOKE/GRANT are idempotent, so re-running is a no-op.
-- Security review addendum 18 Dec 2026. The sign-in page reads the two-step switch only after the password
-- has been accepted (signed in), so signed-out visitors need no EXECUTE. The switch itself is not changed.
-- Rollback: GRANT EXECUTE ON FUNCTION public.mfa_enforced() TO anon;
REVOKE ALL ON FUNCTION public.mfa_enforced() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mfa_enforced() TO authenticated, service_role;
