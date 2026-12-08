-- Plan at time of use: a safety net so no usage row is ever stored without its plan.
CREATE OR REPLACE FUNCTION public.plan_usage_stamp_plan()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
 IF NEW.plan IS NULL THEN
  SELECT r.plan INTO NEW.plan FROM public.plan_allowance_rows(COALESCE(NEW.occurred_at,now()),NEW.user_id) r;
 END IF;
 RETURN NEW;
END $function$;
REVOKE ALL ON FUNCTION public.plan_usage_stamp_plan() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS plan_usage_events_stamp_plan ON public.plan_usage_events;
CREATE TRIGGER plan_usage_events_stamp_plan BEFORE INSERT ON public.plan_usage_events
 FOR EACH ROW EXECUTE FUNCTION public.plan_usage_stamp_plan();

-- Backfill: the plan each person was on when the event happened.
UPDATE public.plan_usage_events e
 SET plan=(SELECT r.plan FROM public.plan_allowance_rows(e.occurred_at,e.user_id) r)
 WHERE e.plan IS NULL;

-- Reports: usage events with their recorded plan join the allowance history.
CREATE OR REPLACE FUNCTION public.reports_allowance_history(_as_of timestamp with time zone DEFAULT now())
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
WITH people AS (SELECT r.user_id,r.registered_at,r.cycle_no FROM public.plan_allowance_rows(LEAST(_as_of,now())) r),
cycles AS (
 SELECT c.* FROM people p CROSS JOIN LATERAL generate_series(0,LEAST(p.cycle_no,60)) n
 CROSS JOIN LATERAL public.plan_allowance_rows(LEAST(p.registered_at+make_interval(days=>30*(n+1))-interval '1 second',_as_of,now()),p.user_id) c)
SELECT jsonb_build_object(
 'cycles',COALESCE((SELECT jsonb_agg(jsonb_build_object('person_id',c.user_id::text,'cycle',c.cycle_no+1,'cycle_start',c.cycle_start,'cycle_end',c.cycle_end,'plan',c.plan,'plus_source',c.plus_source,
   'storage_used',c.storage_used,'storage_limit',c.storage_limit,'storage_flagged',c.storage_flagged,'shares_used',c.shares_used,'shares_limit',c.shares_limit,
   'ai_used',c.ai_used,'ai_limit',c.ai_limit,'ai_fair_use',c.ai_fair_use,'near',to_jsonb(c.near),'at_limit',to_jsonb(c.at_limit)) ORDER BY c.user_id,c.cycle_no) FROM cycles c),'[]'::jsonb),
 'events',COALESCE((SELECT jsonb_agg(jsonb_build_object('person_id',e.user_id::text,'kind',e.kind,'plan',e.plan,'at',e.occurred_at) ORDER BY e.occurred_at) FROM public.plan_usage_events e WHERE e.kind LIKE 'limit\_%' AND e.occurred_at<=_as_of),'[]'::jsonb),
 'usage',COALESCE((SELECT jsonb_agg(jsonb_build_object('person_id',e.user_id::text,'kind',e.kind,'plan',e.plan,'at',e.occurred_at) ORDER BY e.occurred_at) FROM public.plan_usage_events e WHERE e.kind IN ('personal_share','ai_document') AND e.occurred_at<=_as_of),'[]'::jsonb))
$function$;

-- Optional reporting targets (Reports Owner only, audited).
CREATE TABLE IF NOT EXISTS public.reports_targets (
 id boolean PRIMARY KEY DEFAULT true CHECK (id),
 onboarding_rate numeric CHECK (onboarding_rate IS NULL OR (onboarding_rate > 0 AND onboarding_rate <= 100)),
 active_users integer CHECK (active_users IS NULL OR active_users > 0),
 updated_by uuid,
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.reports_targets TO authenticated;
GRANT ALL ON public.reports_targets TO service_role;
ALTER TABLE public.reports_targets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Report targets readable with Reports access" ON public.reports_targets;
CREATE POLICY "Report targets readable with Reports access" ON public.reports_targets
 FOR SELECT TO authenticated USING (public.reports_can('view_reports'));

CREATE OR REPLACE FUNCTION public.reports_set_targets(_onboarding_rate numeric DEFAULT NULL, _active_users integer DEFAULT NULL)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE previous jsonb;
BEGIN
 IF NOT public.reports_can('manage_offers') THEN
  RAISE EXCEPTION 'REPORT_ACCESS_DENIED: Only a Reports Owner can change reporting targets.' USING ERRCODE='42501';
 END IF;
 IF (_onboarding_rate IS NOT NULL AND (_onboarding_rate <= 0 OR _onboarding_rate > 100)) OR (_active_users IS NOT NULL AND _active_users <= 0) THEN
  RAISE EXCEPTION 'REPORT_FILTER_INVALID: Choose a valid target.';
 END IF;
 SELECT jsonb_build_object('onboarding_rate',t.onboarding_rate,'active_users',t.active_users) INTO previous FROM public.reports_targets t;
 IF COALESCE(previous,jsonb_build_object('onboarding_rate',NULL,'active_users',NULL)) = jsonb_build_object('onboarding_rate',_onboarding_rate,'active_users',_active_users) THEN RETURN; END IF;
 INSERT INTO public.reports_targets(id,onboarding_rate,active_users,updated_by,updated_at)
 VALUES(true,_onboarding_rate,_active_users,auth.uid(),now())
 ON CONFLICT (id) DO UPDATE SET onboarding_rate=EXCLUDED.onboarding_rate, active_users=EXCLUDED.active_users, updated_by=EXCLUDED.updated_by, updated_at=now();
 INSERT INTO public.admin_audit_log(actor_id,actor_email,action,target_type,target_id,target_label,detail)
 VALUES(auth.uid(),(SELECT email FROM public.profiles WHERE id=auth.uid()),'set_report_targets','report_targets','targets','Reporting targets',
        jsonb_build_object('previous',previous,'onboarding_rate',_onboarding_rate,'active_users',_active_users));
END $function$;
REVOKE ALL ON FUNCTION public.reports_set_targets(numeric,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reports_set_targets(numeric,integer) TO authenticated, service_role;
-- Guarded copy of drizzle/migrations/0052: every statement is CREATE OR REPLACE / IF NOT EXISTS / DROP IF EXISTS,
-- and the backfill only touches rows whose plan is still empty, so re-running is a no-op.
-- Rollback: DROP TRIGGER plan_usage_events_stamp_plan ON public.plan_usage_events; DROP FUNCTION public.plan_usage_stamp_plan();
--   DROP FUNCTION public.reports_set_targets(numeric,integer); DROP TABLE public.reports_targets;
--   re-apply reports_allowance_history from 20261129000049_plan_allowances_messages.sql. Backfilled plans can be cleared with
--   UPDATE public.plan_usage_events SET plan=NULL WHERE occurred_at < '2026-12-08';
