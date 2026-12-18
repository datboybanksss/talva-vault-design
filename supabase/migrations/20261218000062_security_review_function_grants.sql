-- Guarded copy of the drizzle migration security_review_function_grants: REVOKE/GRANT and ALTER POLICY ... TO are
-- idempotent, so re-running is a no-op.
-- Security review 18 Dec 2026. Grants and one policy role list only; no data or rule changes.
-- Rollback: GRANT EXECUTE ON FUNCTION <name> TO anon, authenticated for the functions listed by
--   SELECT p.oid::regprocedure FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.prorettype='trigger'::regtype;
--   GRANT EXECUTE ON FUNCTION public.is_test_email(text), public.test_email_key(text), ... TO anon;
--   ALTER POLICY "Agency or talent read shared docs" ON public.talent_shared_documents TO public;
DO $$
DECLARE f record;
BEGIN
  -- Trigger functions are run by the database, never called directly: nobody needs EXECUTE at run time.
  FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p
            WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f' AND p.prorettype = 'trigger'::regtype
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.sig);
  END LOOP;
  -- Helpers used by signed-in rules and triggers only: signed-out visitors get no EXECUTE.
  FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p
            WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f'
              AND p.proname IN ('is_test_email','test_email_key','invitation_counts_as_test','billing_client_address','talent_billing_limit_text')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', f.sig);
  END LOOP;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='talent_shared_documents'
              AND policyname='Agency or talent read shared docs') THEN
    ALTER POLICY "Agency or talent read shared docs" ON public.talent_shared_documents TO authenticated;
  END IF;
END $$;