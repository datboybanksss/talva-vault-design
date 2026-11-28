-- Plan prices (monthly, rand) for Reports › Business revenue figures. Owner only, audited.
-- Rollback: DROP FUNCTION public.reports_set_plan_price(text,bigint); DROP TABLE public.reports_plan_prices;
--   then restore reports_can without the 'manage_prices' branch (see 0042).
CREATE TABLE IF NOT EXISTS public.reports_plan_prices (
  plan text PRIMARY KEY CHECK (plan IN ('talent','agency')),
  monthly_cents bigint NOT NULL CHECK (monthly_cents >= 0),
  currency text NOT NULL DEFAULT 'ZAR' CHECK (currency = 'ZAR'),
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.reports_plan_prices TO authenticated;
GRANT ALL ON public.reports_plan_prices TO service_role;
ALTER TABLE public.reports_plan_prices ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Plan prices readable with Reports access" ON public.reports_plan_prices;
CREATE POLICY "Plan prices readable with Reports access" ON public.reports_plan_prices
  FOR SELECT TO authenticated USING (public.reports_can('view_reports'));

CREATE OR REPLACE FUNCTION public.reports_can(_permission text)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$ SELECT auth.uid() IS NOT NULL AND public.has_role(auth.uid(),'admin') AND public.account_read_allowed(auth.uid()) AND public.mfa_session_ok() AND EXISTS(SELECT 1 FROM public.reports_access a WHERE a.user_id=auth.uid() AND CASE _permission WHEN 'view_reports' THEN true WHEN 'download_raw_data' THEN a.role IN ('owner','operations','analyst') WHEN 'include_email_addresses' THEN a.role='owner' WHEN 'send_messages' THEN a.role IN ('owner','operations') WHEN 'approve_large_sends' THEN a.role IN ('owner','operations') WHEN 'manage_spend' THEN a.role IN ('owner','operations') WHEN 'manage_prices' THEN a.role='owner' WHEN 'manage_access' THEN a.role='owner' ELSE false END) $function$;

CREATE OR REPLACE FUNCTION public.reports_set_plan_price(_plan text, _monthly_cents bigint DEFAULT NULL)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE previous bigint;
BEGIN
  IF NOT public.reports_can('manage_prices') THEN
    RAISE EXCEPTION 'REPORT_ACCESS_DENIED: Only a Reports Owner can set plan prices.' USING ERRCODE='42501';
  END IF;
  IF _plan IS NULL OR _plan NOT IN ('talent','agency') OR (_monthly_cents IS NOT NULL AND (_monthly_cents < 0 OR _monthly_cents > 100000000)) THEN
    RAISE EXCEPTION 'REPORT_FILTER_INVALID: Choose a plan and a valid monthly price.';
  END IF;
  SELECT monthly_cents INTO previous FROM public.reports_plan_prices WHERE plan=_plan;
  IF previous IS NOT DISTINCT FROM _monthly_cents THEN RETURN; END IF;
  IF _monthly_cents IS NULL THEN
    DELETE FROM public.reports_plan_prices WHERE plan=_plan;
  ELSE
    INSERT INTO public.reports_plan_prices(plan,monthly_cents,updated_by,updated_at)
    VALUES(_plan,_monthly_cents,auth.uid(),now())
    ON CONFLICT (plan) DO UPDATE SET monthly_cents=EXCLUDED.monthly_cents, updated_by=EXCLUDED.updated_by, updated_at=now();
  END IF;
  INSERT INTO public.admin_audit_log(actor_id,actor_email,action,target_type,target_id,target_label,detail)
  VALUES(auth.uid(),(SELECT email FROM public.profiles WHERE id=auth.uid()),'set_report_plan_price','report_plan_price',_plan,_plan||' plan',
         jsonb_build_object('previous_cents',previous,'monthly_cents',_monthly_cents,'currency','ZAR','period','monthly'));
END $function$;
REVOKE ALL ON FUNCTION public.reports_set_plan_price(text,bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reports_set_plan_price(text,bigint) TO authenticated;