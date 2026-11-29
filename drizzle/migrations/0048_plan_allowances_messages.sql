-- ===== Plan settings (one record per effective date) =====
CREATE TABLE IF NOT EXISTS public.plan_allowance_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  effective_from date NOT NULL,
  allowances jsonb NOT NULL,
  note text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  cancelled_at timestamptz,
  cancelled_by uuid
);
CREATE INDEX IF NOT EXISTS plan_allowance_versions_effective_idx ON public.plan_allowance_versions (effective_from DESC, created_at DESC);
GRANT SELECT ON public.plan_allowance_versions TO authenticated;
GRANT ALL ON public.plan_allowance_versions TO service_role;
ALTER TABLE public.plan_allowance_versions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Reports viewers read plan settings" ON public.plan_allowance_versions;
CREATE POLICY "Reports viewers read plan settings" ON public.plan_allowance_versions FOR SELECT TO authenticated USING ((SELECT public.reports_can('view_reports')));

INSERT INTO public.plan_allowance_versions(effective_from, allowances, note)
SELECT DATE '2026-11-29', '{
  "cycle_days": 30,
  "free":   {"storage_mb": 1024, "storage_flag_mb": null,   "max_file_mb": 50,  "personal_shares": 3,    "ai_documents": 0,   "ai_fair_use": false},
  "linked": {"storage_mb": 5120, "storage_flag_mb": null,   "max_file_mb": 70,  "personal_shares": 2,    "ai_documents": 3,   "ai_fair_use": false},
  "plus":   {"storage_mb": null, "storage_flag_mb": 102400, "max_file_mb": 150, "personal_shares": null, "ai_documents": 300, "ai_fair_use": true}
}'::jsonb, 'Pricing and packaging v2 (29 Nov 2026)'
WHERE NOT EXISTS (SELECT 1 FROM public.plan_allowance_versions);

CREATE OR REPLACE FUNCTION public.plan_allowances_at(_at timestamptz DEFAULT now())
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
 SELECT v.allowances FROM public.plan_allowance_versions v
 WHERE v.cancelled_at IS NULL AND v.effective_from <= (_at AT TIME ZONE 'Africa/Johannesburg')::date
 ORDER BY v.effective_from DESC, v.created_at DESC LIMIT 1
$function$;
REVOKE ALL ON FUNCTION public.plan_allowances_at(timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.plan_allowances_at(timestamptz) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.plan_allowances_schedule(_allowances jsonb, _effective_from date, _note text DEFAULT NULL)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE new_id uuid; today date := (now() AT TIME ZONE 'Africa/Johannesburg')::date; p text; k text; v jsonb;
BEGIN
 IF NOT public.reports_can('manage_prices') THEN RAISE EXCEPTION 'REPORT_ACCESS_DENIED: Only a Reports Owner can change plan allowances.' USING ERRCODE='42501'; END IF;
 IF _effective_from IS NULL OR _effective_from < (today + interval '1 month')::date THEN
  RAISE EXCEPTION 'REPORT_FILTER_INVALID: Customers must be told one calendar month ahead. Choose a date on or after %.', to_char((today + interval '1 month')::date,'FMDD Mon YYYY');
 END IF;
 IF COALESCE((_allowances->>'cycle_days')::int,0) <> 30 THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: The allowance cycle is 30 days.'; END IF;
 FOREACH p IN ARRAY ARRAY['free','linked','plus'] LOOP
  IF jsonb_typeof(_allowances->p) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: Enter the allowances for every plan.'; END IF;
  FOREACH k IN ARRAY ARRAY['storage_mb','storage_flag_mb','max_file_mb','personal_shares','ai_documents'] LOOP
   v := _allowances->p->k;
   IF v IS NULL OR jsonb_typeof(v) NOT IN ('number','null') OR (jsonb_typeof(v)='number' AND ((v#>>'{}')::numeric < 0 OR (v#>>'{}')::numeric > 100000000 OR (v#>>'{}')::numeric <> floor((v#>>'{}')::numeric))) THEN
    RAISE EXCEPTION 'REPORT_FILTER_INVALID: Each allowance must be a whole number, or left empty for unlimited.';
   END IF;
  END LOOP;
  IF jsonb_typeof(_allowances->p->'max_file_mb') <> 'number' OR (_allowances->p->>'max_file_mb')::int < 1 OR (_allowances->p->>'max_file_mb')::int > 150 THEN
   RAISE EXCEPTION 'REPORT_FILTER_INVALID: The largest document size must be between 1 MB and 150 MB.';
  END IF;
  IF jsonb_typeof(_allowances->p->'ai_fair_use') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: Say whether AI is under fair use for every plan.'; END IF;
 END LOOP;
 INSERT INTO public.plan_allowance_versions(effective_from,allowances,note,created_by) VALUES(_effective_from,_allowances,NULLIF(btrim(COALESCE(_note,'')),''),auth.uid()) RETURNING id INTO new_id;
 INSERT INTO public.admin_audit_log(actor_id,actor_email,action,target_type,target_id,target_label,detail)
 VALUES(auth.uid(),(SELECT email FROM public.profiles WHERE id=auth.uid()),'schedule_plan_allowances','plan_settings',new_id::text,'Plan allowances',
  jsonb_build_object('effective_from',_effective_from,'previous',public.plan_allowances_at(_effective_from::timestamp AT TIME ZONE 'Africa/Johannesburg'),'allowances',_allowances,'note',_note));
 RETURN new_id;
END $function$;
REVOKE ALL ON FUNCTION public.plan_allowances_schedule(jsonb,date,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.plan_allowances_schedule(jsonb,date,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.plan_allowances_cancel(_id uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE v public.plan_allowance_versions%ROWTYPE;
BEGIN
 IF NOT public.reports_can('manage_prices') THEN RAISE EXCEPTION 'REPORT_ACCESS_DENIED: Only a Reports Owner can change plan allowances.' USING ERRCODE='42501'; END IF;
 SELECT * INTO v FROM public.plan_allowance_versions WHERE id=_id FOR UPDATE;
 IF v.id IS NULL OR v.cancelled_at IS NOT NULL OR v.effective_from <= (now() AT TIME ZONE 'Africa/Johannesburg')::date THEN
  RAISE EXCEPTION 'REPORT_FILTER_INVALID: Only a change that has not started yet can be cancelled.';
 END IF;
 UPDATE public.plan_allowance_versions SET cancelled_at=now(),cancelled_by=auth.uid() WHERE id=_id;
 INSERT INTO public.admin_audit_log(actor_id,actor_email,action,target_type,target_id,target_label,detail)
 VALUES(auth.uid(),(SELECT email FROM public.profiles WHERE id=auth.uid()),'cancel_plan_allowances','plan_settings',_id::text,'Plan allowances',jsonb_build_object('effective_from',v.effective_from,'allowances',v.allowances));
END $function$;
REVOKE ALL ON FUNCTION public.plan_allowances_cancel(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.plan_allowances_cancel(uuid) TO authenticated;

-- ===== Plus set by hand until billing is live =====
CREATE TABLE IF NOT EXISTS public.talent_plus_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz,
  reason text NOT NULL,
  set_by uuid,
  ended_by uuid,
  ended_reason text
);
CREATE INDEX IF NOT EXISTS talent_plus_grants_user_idx ON public.talent_plus_grants (user_id, starts_at DESC);
GRANT SELECT ON public.talent_plus_grants TO authenticated;
GRANT ALL ON public.talent_plus_grants TO service_role;
ALTER TABLE public.talent_plus_grants ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Reports viewers read Plus records" ON public.talent_plus_grants;
CREATE POLICY "Reports viewers read Plus records" ON public.talent_plus_grants FOR SELECT TO authenticated USING ((SELECT public.reports_can('view_reports')));

-- ===== Usage record =====
CREATE TABLE IF NOT EXISTS public.plan_usage_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('personal_share','ai_document','limit_personal_shares','limit_ai','limit_storage','limit_size')),
  ref text NOT NULL,
  plan text,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, kind, ref)
);
CREATE INDEX IF NOT EXISTS plan_usage_events_user_idx ON public.plan_usage_events (user_id, kind, occurred_at);
GRANT SELECT ON public.plan_usage_events TO authenticated;
GRANT ALL ON public.plan_usage_events TO service_role;
ALTER TABLE public.plan_usage_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Reports viewers read allowance use" ON public.plan_usage_events;
CREATE POLICY "Reports viewers read allowance use" ON public.plan_usage_events FOR SELECT TO authenticated USING ((SELECT public.reports_can('view_reports')));

-- ===== One row per talent: plan, cycle, allowances and use =====
CREATE OR REPLACE FUNCTION public.plan_allowance_rows(_as_of timestamptz DEFAULT now(), _only uuid DEFAULT NULL)
 RETURNS TABLE(user_id uuid, registered_at timestamptz, base_plan text, plan text, plus_source text, free_end timestamptz, next_plan text,
  cycle_no integer, cycle_start timestamptz, cycle_end timestamptz, storage_used bigint, storage_limit bigint, storage_flagged boolean, max_file bigint,
  shares_used integer, shares_limit integer, ai_used integer, ai_limit integer, ai_fair_use boolean, near text[], at_limit text[])
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
WITH cfg AS (SELECT public.plan_allowances_at(_as_of) a),
offers AS (SELECT o.account_id,o.account_registered_at,o.offer_group,o.free_end FROM public.reports_launch_offers(_as_of) o WHERE o.account_kind='talent'),
t AS (
 SELECT tp.user_id,COALESCE(o.account_registered_at,tp.activation_completed_at,tp.created_at) registered_at,o.offer_group,o.free_end,
  EXISTS(SELECT 1 FROM public.agency_talent_links l WHERE l.talent_user_id=tp.user_id AND COALESCE(l.responded_at,l.created_at)<=_as_of
    AND (l.status='active' OR (l.ended_at IS NOT NULL AND l.ended_at>_as_of AND l.status IN ('ended','read_only','revoked')))) linked,
  EXISTS(SELECT 1 FROM public.talent_plus_grants g WHERE g.user_id=tp.user_id AND g.starts_at<=_as_of AND (g.ends_at IS NULL OR g.ends_at>_as_of)) paid_plus
 FROM public.talent_profiles tp LEFT JOIN offers o ON o.account_id=tp.user_id::text
 WHERE tp.deleted_at IS NULL AND tp.user_id IS NOT NULL AND tp.created_at<=_as_of AND (_only IS NULL OR tp.user_id=_only)),
p AS (
 SELECT t.*,CASE WHEN t.linked THEN 'linked' ELSE 'free' END base_plan,
  (t.offer_group IN ('founding','launch_event') AND t.free_end>_as_of) launch_plus,
  GREATEST(0,floor(extract(epoch FROM (_as_of-t.registered_at))/(86400*COALESCE((c.a->>'cycle_days')::int,30)))::int) cycle_no,
  COALESCE((c.a->>'cycle_days')::int,30) cycle_days,c.a
 FROM t CROSS JOIN cfg c),
c AS (
 SELECT p.*,CASE WHEN p.paid_plus OR p.launch_plus THEN 'plus' ELSE p.base_plan END plan,
  p.registered_at+make_interval(days=>p.cycle_days*p.cycle_no) cycle_start,
  p.registered_at+make_interval(days=>p.cycle_days*(p.cycle_no+1)) cycle_end
 FROM p),
u AS (
 SELECT c.*,
  (SELECT COALESCE(sum(d.size_bytes),0)::bigint FROM public.talent_private_documents d WHERE d.user_id=c.user_id AND d.validated_at IS NOT NULL AND d.created_at<=_as_of) storage_used,
  (SELECT count(*)::int FROM public.plan_usage_events e WHERE e.user_id=c.user_id AND e.kind='personal_share' AND e.occurred_at>=c.cycle_start AND e.occurred_at<c.cycle_end AND e.occurred_at<=_as_of) shares_used,
  (SELECT count(*)::int FROM public.plan_usage_events e WHERE e.user_id=c.user_id AND e.kind='ai_document' AND e.occurred_at>=c.cycle_start AND e.occurred_at<c.cycle_end AND e.occurred_at<=_as_of) ai_used,
  (c.a->c.plan->>'storage_mb')::bigint*1048576 storage_limit,
  (c.a->c.plan->>'storage_flag_mb')::bigint*1048576 storage_flag,
  (c.a->c.plan->>'max_file_mb')::bigint*1048576 max_file,
  (c.a->c.plan->>'personal_shares')::int shares_limit,
  (c.a->c.plan->>'ai_documents')::int ai_limit,
  COALESCE((c.a->c.plan->>'ai_fair_use')::boolean,false) ai_fair_use
 FROM c)
SELECT u.user_id,u.registered_at,u.base_plan,u.plan,CASE WHEN u.paid_plus THEN 'paid' WHEN u.launch_plus THEN 'launch' END,u.free_end,
 CASE WHEN u.launch_plus AND NOT u.paid_plus THEN u.base_plan END,
 u.cycle_no,u.cycle_start,u.cycle_end,u.storage_used,u.storage_limit,(u.storage_flag IS NOT NULL AND u.storage_used>u.storage_flag),u.max_file,
 u.shares_used,u.shares_limit,u.ai_used,u.ai_limit,u.ai_fair_use,
 ARRAY(SELECT x.k FROM (VALUES ('storage',u.storage_used::numeric,u.storage_limit::numeric),('personal_shares',u.shares_used::numeric,u.shares_limit::numeric),('ai',u.ai_used::numeric,u.ai_limit::numeric)) x(k,used,lim) WHERE x.lim IS NOT NULL AND x.lim>0 AND x.used*5>=x.lim*4 AND x.used<x.lim),
 ARRAY(SELECT x.k FROM (VALUES ('storage',u.storage_used::numeric,u.storage_limit::numeric),('personal_shares',u.shares_used::numeric,u.shares_limit::numeric),('ai',u.ai_used::numeric,u.ai_limit::numeric)) x(k,used,lim) WHERE x.lim IS NOT NULL AND x.lim>0 AND x.used>=x.lim)
FROM u
$function$;
REVOKE ALL ON FUNCTION public.plan_allowance_rows(timestamptz,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.plan_allowance_rows(timestamptz,uuid) TO service_role;

-- A talent is acting as a talent unless they are staff of the agency the request belongs to.
CREATE OR REPLACE FUNCTION public.plan_note_limit(_user uuid, _kind text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE r record;
BEGIN
 SELECT * INTO r FROM public.plan_allowance_rows(now(),_user);
 IF r.user_id IS NULL THEN RETURN; END IF;
 INSERT INTO public.plan_usage_events(user_id,kind,ref,plan) VALUES(_user,_kind,to_char(r.cycle_start AT TIME ZONE 'Africa/Johannesburg','YYYY-MM-DD'),r.plan) ON CONFLICT DO NOTHING;
END $function$;
REVOKE ALL ON FUNCTION public.plan_note_limit(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.plan_note_limit(uuid,text) TO service_role;

-- The signed-in talent's own plan and use.
CREATE OR REPLACE FUNCTION public.my_plan()
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$ SELECT to_jsonb(r) FROM public.plan_allowance_rows(now(),auth.uid()) r $function$;
REVOKE ALL ON FUNCTION public.my_plan() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_plan() TO authenticated;

-- Asked by the server before an upload or a new personal share; records the refusal.
CREATE OR REPLACE FUNCTION public.plan_check(_action text, _bytes bigint DEFAULT NULL)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE r record; code text;
BEGIN
 SELECT * INTO r FROM public.plan_allowance_rows(now(),auth.uid());
 IF r.user_id IS NULL THEN RETURN jsonb_build_object('allowed',true); END IF;
 IF _action='upload' THEN
  IF _bytes IS NOT NULL AND r.max_file IS NOT NULL AND _bytes>r.max_file THEN code:='size';
  ELSIF r.storage_limit IS NOT NULL AND r.storage_used+COALESCE(_bytes,1)>r.storage_limit THEN code:='storage'; END IF;
 ELSIF _action='personal_share' THEN
  IF r.shares_limit IS NOT NULL AND r.shares_used>=r.shares_limit THEN code:='personal_shares'; END IF;
 ELSE RAISE EXCEPTION 'REPORT_FILTER_INVALID: Unknown action.'; END IF;
 IF code IS NOT NULL THEN PERFORM public.plan_note_limit(r.user_id,'limit_'||code); END IF;
 RETURN to_jsonb(r)||jsonb_build_object('allowed',code IS NULL,'code',code);
END $function$;
REVOKE ALL ON FUNCTION public.plan_check(text,bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.plan_check(text,bigint) TO authenticated;

-- ===== Personal shares: refuse over the allowance, count when started =====
CREATE OR REPLACE FUNCTION public.plan_guard_personal_share()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE u uuid; r record;
BEGIN
 SELECT user_id INTO u FROM public.talent_profiles WHERE id=NEW.talent_id;
 IF u IS NULL THEN RETURN NEW; END IF;
 SELECT * INTO r FROM public.plan_allowance_rows(now(),u);
 IF r.user_id IS NOT NULL AND r.shares_limit IS NOT NULL AND r.shares_used>=r.shares_limit THEN
  RAISE EXCEPTION 'PLAN_LIMIT_PERSONAL_SHARES: You have used all your personal shares for this cycle.' USING ERRCODE='P0001';
 END IF;
 RETURN NEW;
END $function$;
CREATE OR REPLACE FUNCTION public.plan_count_personal_share()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE u uuid; r record;
BEGIN
 SELECT user_id INTO u FROM public.talent_profiles WHERE id=NEW.talent_id;
 IF u IS NULL THEN RETURN NEW; END IF;
 SELECT * INTO r FROM public.plan_allowance_rows(now(),u);
 INSERT INTO public.plan_usage_events(user_id,kind,ref,plan,occurred_at) VALUES(u,'personal_share',NEW.id::text,r.plan,COALESCE(NEW.created_at,now())) ON CONFLICT DO NOTHING;
 IF r.shares_limit IS NOT NULL AND r.shares_used+1>=r.shares_limit THEN PERFORM public.plan_note_limit(u,'limit_personal_shares'); END IF;
 RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS plan_guard_personal_share ON public.loved_one_shares;
CREATE TRIGGER plan_guard_personal_share BEFORE INSERT ON public.loved_one_shares FOR EACH ROW EXECUTE FUNCTION public.plan_guard_personal_share();
DROP TRIGGER IF EXISTS plan_count_personal_share ON public.loved_one_shares;
CREATE TRIGGER plan_count_personal_share AFTER INSERT ON public.loved_one_shares FOR EACH ROW EXECUTE FUNCTION public.plan_count_personal_share();

-- ===== AI-organised documents: skip over the allowance, count once per document =====
CREATE OR REPLACE FUNCTION public.plan_guard_ai_document()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE r record;
BEGIN
 IF NEW.status<>'queued' OR NEW.requested_by IS NULL THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND OLD.status='queued' THEN RETURN NEW; END IF;
 IF NEW.agency_id IS NOT NULL AND EXISTS(SELECT 1 FROM public.agency_members m WHERE m.user_id=NEW.requested_by AND m.agency_id=NEW.agency_id) THEN RETURN NEW; END IF;
 IF EXISTS(SELECT 1 FROM public.plan_usage_events e WHERE e.user_id=NEW.requested_by AND e.kind='ai_document' AND e.ref=NEW.scope||':'||NEW.document_id::text) THEN RETURN NEW; END IF;
 SELECT * INTO r FROM public.plan_allowance_rows(now(),NEW.requested_by);
 IF r.user_id IS NULL OR r.ai_limit IS NULL OR r.ai_fair_use OR r.ai_used<r.ai_limit THEN RETURN NEW; END IF;
 NEW.status:='skipped_opted_out';
 NEW.error_code:=CASE WHEN r.ai_limit=0 THEN 'plan_no_ai' ELSE 'plan_limit' END;
 NEW.suggestion:=NULL;
 IF r.ai_limit>0 THEN PERFORM public.plan_note_limit(r.user_id,'limit_ai'); END IF;
 RETURN NEW;
END $function$;
CREATE OR REPLACE FUNCTION public.plan_count_ai_document()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE r record; added integer;
BEGIN
 IF NEW.status='skipped_opted_out' OR NEW.requested_by IS NULL THEN RETURN NEW; END IF;
 IF NEW.agency_id IS NOT NULL AND EXISTS(SELECT 1 FROM public.agency_members m WHERE m.user_id=NEW.requested_by AND m.agency_id=NEW.agency_id) THEN RETURN NEW; END IF;
 SELECT * INTO r FROM public.plan_allowance_rows(now(),NEW.requested_by);
 IF r.user_id IS NULL THEN RETURN NEW; END IF;
 INSERT INTO public.plan_usage_events(user_id,kind,ref,plan) VALUES(NEW.requested_by,'ai_document',NEW.scope||':'||NEW.document_id::text,r.plan) ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS added = ROW_COUNT;
 IF added>0 AND r.ai_limit IS NOT NULL AND r.ai_limit>0 AND r.ai_used+1>=r.ai_limit THEN PERFORM public.plan_note_limit(r.user_id,'limit_ai'); END IF;
 RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS plan_guard_ai_document ON public.document_ai_analyses;
CREATE TRIGGER plan_guard_ai_document BEFORE INSERT OR UPDATE OF status ON public.document_ai_analyses FOR EACH ROW EXECUTE FUNCTION public.plan_guard_ai_document();
DROP TRIGGER IF EXISTS plan_count_ai_document ON public.document_ai_analyses;
CREATE TRIGGER plan_count_ai_document AFTER INSERT OR UPDATE OF status ON public.document_ai_analyses FOR EACH ROW EXECUTE FUNCTION public.plan_count_ai_document();

-- ===== Private Vault uploads: size and storage =====
CREATE OR REPLACE FUNCTION public.plan_guard_private_upload()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE r record;
BEGIN
 IF TG_OP='UPDATE' AND NOT (OLD.validated_at IS NULL AND NEW.validated_at IS NOT NULL) THEN RETURN NEW; END IF;
 SELECT * INTO r FROM public.plan_allowance_rows(now(),NEW.user_id);
 IF r.user_id IS NULL THEN RETURN NEW; END IF;
 IF NEW.size_bytes IS NOT NULL AND r.max_file IS NOT NULL AND NEW.size_bytes>r.max_file THEN
  RAISE EXCEPTION 'PLAN_LIMIT_SIZE: That file is larger than your plan allows.' USING ERRCODE='P0001';
 END IF;
 IF r.storage_limit IS NOT NULL AND r.storage_used+COALESCE(NEW.size_bytes,1)>r.storage_limit THEN
  RAISE EXCEPTION 'PLAN_LIMIT_STORAGE: Your vault storage is full.' USING ERRCODE='P0001';
 END IF;
 RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS plan_guard_private_upload ON public.talent_private_documents;
CREATE TRIGGER plan_guard_private_upload BEFORE INSERT OR UPDATE OF validated_at ON public.talent_private_documents FOR EACH ROW EXECUTE FUNCTION public.plan_guard_private_upload();

REVOKE ALL ON FUNCTION public.plan_guard_personal_share(), public.plan_count_personal_share(), public.plan_guard_ai_document(), public.plan_count_ai_document(), public.plan_guard_private_upload() FROM PUBLIC, anon, authenticated;

-- Shares and AI requests made before today are counted in the cycle they happened in.
INSERT INTO public.plan_usage_events(user_id,kind,ref,occurred_at)
SELECT t.user_id,'personal_share',s.id::text,s.created_at FROM public.loved_one_shares s JOIN public.talent_profiles t ON t.id=s.talent_id WHERE t.user_id IS NOT NULL
ON CONFLICT DO NOTHING;
INSERT INTO public.plan_usage_events(user_id,kind,ref,occurred_at)
SELECT a.requested_by,'ai_document',a.scope||':'||a.document_id::text,a.created_at FROM public.document_ai_analyses a
WHERE a.status<>'skipped_opted_out' AND a.requested_by IS NOT NULL AND EXISTS(SELECT 1 FROM public.talent_profiles t WHERE t.user_id=a.requested_by AND t.deleted_at IS NULL)
 AND NOT (a.agency_id IS NOT NULL AND EXISTS(SELECT 1 FROM public.agency_members m WHERE m.user_id=a.requested_by AND m.agency_id=a.agency_id))
ON CONFLICT DO NOTHING;

-- ===== Plus by hand (Owner only, logged) =====
CREATE OR REPLACE FUNCTION public.plan_plus_set(_user uuid, _on boolean, _reason text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE label text; active uuid;
BEGIN
 IF NOT public.reports_can('manage_prices') THEN RAISE EXCEPTION 'REPORT_ACCESS_DENIED: Only a Reports Owner can change a plan.' USING ERRCODE='42501'; END IF;
 IF length(btrim(COALESCE(_reason,'')))<3 THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: Please give a reason.'; END IF;
 SELECT COALESCE(NULLIF(btrim(full_name),''),'Name not recorded') INTO label FROM public.talent_profiles WHERE user_id=_user AND deleted_at IS NULL;
 IF label IS NULL THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: Choose a talent account.'; END IF;
 SELECT id INTO active FROM public.talent_plus_grants WHERE user_id=_user AND ends_at IS NULL LIMIT 1;
 IF _on AND active IS NULL THEN INSERT INTO public.talent_plus_grants(user_id,reason,set_by) VALUES(_user,btrim(_reason),auth.uid());
 ELSIF NOT _on AND active IS NOT NULL THEN UPDATE public.talent_plus_grants SET ends_at=now(),ended_by=auth.uid(),ended_reason=btrim(_reason) WHERE id=active;
 ELSE RETURN; END IF;
 INSERT INTO public.admin_audit_log(actor_id,actor_email,action,target_type,target_id,target_label,detail)
 VALUES(auth.uid(),(SELECT email FROM public.profiles WHERE id=auth.uid()),CASE WHEN _on THEN 'set_plus_plan' ELSE 'end_plus_plan' END,'talent_plan',_user::text,label,jsonb_build_object('reason',btrim(_reason)));
END $function$;
REVOKE ALL ON FUNCTION public.plan_plus_set(uuid,boolean,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.plan_plus_set(uuid,boolean,text) TO authenticated;

-- ===== Reports: one row per person per cycle, and limits reached =====
CREATE OR REPLACE FUNCTION public.reports_allowance_history(_as_of timestamptz DEFAULT now())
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
 'events',COALESCE((SELECT jsonb_agg(jsonb_build_object('person_id',e.user_id::text,'kind',e.kind,'plan',e.plan,'at',e.occurred_at) ORDER BY e.occurred_at) FROM public.plan_usage_events e WHERE e.kind LIKE 'limit\_%' AND e.occurred_at<=_as_of),'[]'::jsonb))
$function$;
REVOKE ALL ON FUNCTION public.reports_allowance_history(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reports_allowance_history(timestamptz) TO service_role;

-- ===== People rows: plan, cycle and allowance fields, Near limit / At limit filters =====
DO $patch$
DECLARE d text; a1 text := 'u.last_use last_ai_use FROM aggregate a'; a2 text := 'LEFT JOIN public.profiles pr ON pr.id::text=a.person_id)'; a3 text := '), enriched AS ('; a4 text := 'AND (COALESCE(_filters->>''ending'',''all'')=''all''';
BEGIN
 d := pg_get_functiondef('public.reports_people_rows(date,date,jsonb,timestamptz)'::regprocedure);
 IF position('plan_allowance_rows' in d) > 0 THEN RETURN; END IF;
 IF position(a1 in d)=0 OR position(a2 in d)=0 OR position(a3 in d)=0 OR position(a4 in d)=0 THEN RAISE EXCEPTION 'reports_people_rows has changed; the allowance fields were not added'; END IF;
 d := replace(d, a1, 'u.last_use last_ai_use,CASE WHEN NOT a.registered THEN NULL WHEN a.account_type=''talent'' THEN pa.plan WHEN a.account_type=''agency_staff'' THEN ''agency'' END plan,CASE WHEN a.account_type=''talent'' THEN pa.plus_source END plan_source,CASE WHEN a.account_type=''talent'' AND pa.plus_source=''launch'' THEN ''plus'' WHEN a.account_type=''agency_staff'' AND a.registered AND o.free_end>LEAST(_as_of,now()) THEN ''agency'' END plan_free_period,CASE WHEN a.account_type=''talent'' THEN pa.next_plan WHEN a.account_type=''agency_staff'' AND a.registered AND o.free_end IS NOT NULL THEN ''view_only'' END plan_next,CASE WHEN a.account_type=''talent'' AND pa.next_plan IS NOT NULL THEN pa.free_end WHEN a.account_type=''agency_staff'' AND a.registered THEN o.free_end END plan_changes_on,pa.cycle_start,pa.cycle_end,pa.storage_used,pa.storage_limit,pa.storage_flagged,pa.shares_used,pa.shares_limit,pa.ai_used ai_cycle_used,pa.ai_limit,pa.ai_fair_use,COALESCE(pa.near,ARRAY[]::text[]) allowance_near,COALESCE(pa.at_limit,ARRAY[]::text[]) allowance_at FROM aggregate a');
 d := replace(d, a2, 'LEFT JOIN public.profiles pr ON pr.id::text=a.person_id LEFT JOIN plans pa ON pa.user_id::text=a.person_id AND a.account_type=''talent'' AND a.registered)');
 d := replace(d, a3, '), plans AS (SELECT * FROM public.plan_allowance_rows(LEAST(_as_of,now()))), enriched AS (');
 d := replace(d, a4, 'AND (COALESCE(_filters->>''allowance'',''all'')=''all'' OR (_filters->>''allowance''=''near'' AND cardinality(e.allowance_near)>0) OR (_filters->>''allowance''=''at'' AND cardinality(e.allowance_at)>0)) '||a4);
 EXECUTE d;
END $patch$;

-- ===== Messages from People =====
CREATE TABLE IF NOT EXISTS public.email_centre_preferences (
  user_id uuid PRIMARY KEY,
  reminders_stopped_at timestamptz,
  marketing_opt_in_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.email_centre_preferences TO authenticated;
GRANT ALL ON public.email_centre_preferences TO service_role;
ALTER TABLE public.email_centre_preferences ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "People read their own email preferences" ON public.email_centre_preferences;
CREATE POLICY "People read their own email preferences" ON public.email_centre_preferences FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.email_centre_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  template_key text,
  message_type text NOT NULL CHECK (message_type IN ('service','marketing')),
  content jsonb NOT NULL,
  recipients jsonb NOT NULL,
  counts jsonb NOT NULL,
  scheduled_for timestamptz,
  status text NOT NULL CHECK (status IN ('awaiting_approval','held','cancelled','not_approved')),
  decided_by uuid,
  decided_at timestamptz,
  cancelled_by uuid,
  cancelled_at timestamptz
);
CREATE INDEX IF NOT EXISTS email_centre_messages_created_idx ON public.email_centre_messages (created_at DESC);
GRANT SELECT ON public.email_centre_messages TO authenticated;
GRANT ALL ON public.email_centre_messages TO service_role;
ALTER TABLE public.email_centre_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Reports viewers read messages" ON public.email_centre_messages;
CREATE POLICY "Reports viewers read messages" ON public.email_centre_messages FOR SELECT TO authenticated USING ((SELECT public.reports_can('view_reports')));

CREATE OR REPLACE FUNCTION public.email_centre_audience(_people jsonb, _type text)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
WITH picked AS (SELECT DISTINCT value id FROM jsonb_array_elements_text(COALESCE(_people,'[]'::jsonb))),
x AS (
 SELECT p.id,
  (EXISTS(SELECT 1 FROM public.talent_profiles t WHERE t.user_id::text=p.id AND t.deleted_at IS NULL) OR EXISTS(SELECT 1 FROM public.agency_members m WHERE m.user_id::text=p.id)) has_account,
  (EXISTS(SELECT 1 FROM public.email_centre_preferences e WHERE e.user_id::text=p.id AND e.reminders_stopped_at IS NOT NULL)
   OR EXISTS(SELECT 1 FROM public.profiles pr JOIN public.suppressed_emails s ON lower(btrim(s.email))=lower(btrim(pr.email)) WHERE pr.id::text=p.id)) stopped,
  EXISTS(SELECT 1 FROM public.email_centre_preferences e WHERE e.user_id::text=p.id AND e.marketing_opt_in_at IS NOT NULL) opted
 FROM picked p),
y AS (SELECT x.*,(x.has_account AND NOT x.stopped AND (_type='service' OR x.opted)) included FROM x)
SELECT jsonb_build_object(
 'ids',COALESCE(jsonb_agg(y.id ORDER BY y.id) FILTER (WHERE y.included),'[]'::jsonb),
 'counts',jsonb_build_object('selected',count(*),'included',count(*) FILTER (WHERE y.included),'no_account',count(*) FILTER (WHERE NOT y.has_account),
  'opted_out',count(*) FILTER (WHERE y.has_account AND y.stopped),'not_opted_in',count(*) FILTER (WHERE y.has_account AND NOT y.stopped AND NOT y.included)))
FROM y
$function$;
REVOKE ALL ON FUNCTION public.email_centre_audience(jsonb,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.email_centre_audience(jsonb,text) TO service_role;

CREATE OR REPLACE FUNCTION public.email_centre_message_audience(_people jsonb, _type text)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
 IF NOT public.reports_can('send_messages') THEN RAISE EXCEPTION 'REPORT_ACCESS_DENIED: Only Reports Owners and Operations administrators can send messages.' USING ERRCODE='42501'; END IF;
 IF _type NOT IN ('service','marketing') OR jsonb_typeof(_people)<>'array' OR jsonb_array_length(_people)>1000 THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: Choose up to 1,000 people and a message type.'; END IF;
 RETURN public.email_centre_audience(_people,_type)->'counts';
END $function$;
REVOKE ALL ON FUNCTION public.email_centre_message_audience(jsonb,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.email_centre_message_audience(jsonb,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.email_centre_message_create(_content jsonb, _type text, _template text, _people jsonb, _scheduled timestamptz DEFAULT NULL)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE a jsonb; n integer; new_id uuid; st text;
BEGIN
 IF NOT public.reports_can('send_messages') THEN RAISE EXCEPTION 'REPORT_ACCESS_DENIED: Only Reports Owners and Operations administrators can send messages.' USING ERRCODE='42501'; END IF;
 IF _type NOT IN ('service','marketing') OR jsonb_typeof(_people)<>'array' OR jsonb_array_length(_people)>1000 THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: Choose up to 1,000 people and a message type.'; END IF;
 IF btrim(COALESCE(_content->>'subject',''))='' OR btrim(COALESCE(_content->>'headline',''))='' OR btrim(COALESCE(_content->>'body',''))='' OR btrim(COALESCE(_content->>'button_text',''))='' OR length(_content::text)>20000 THEN
  RAISE EXCEPTION 'REPORT_FILTER_INVALID: The subject, headline, message and button text are all needed.';
 END IF;
 IF _template IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.email_centre_templates WHERE key=_template) THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: Choose an email.'; END IF;
 IF _scheduled IS NOT NULL AND _scheduled<now() THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: Choose a time in the future.'; END IF;
 a := public.email_centre_audience(_people,_type);
 n := (a->'counts'->>'included')::int;
 IF n=0 THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: Nobody selected can receive this message.'; END IF;
 st := CASE WHEN n>25 THEN 'awaiting_approval' ELSE 'held' END;
 INSERT INTO public.email_centre_messages(created_by,template_key,message_type,content,recipients,counts,scheduled_for,status)
 VALUES(auth.uid(),_template,_type,_content,a->'ids',a->'counts',_scheduled,st) RETURNING id INTO new_id;
 INSERT INTO public.admin_audit_log(actor_id,actor_email,action,target_type,target_id,target_label,detail)
 VALUES(auth.uid(),(SELECT email FROM public.profiles WHERE id=auth.uid()),'create_message','email_centre_message',new_id::text,left(_content->>'subject',120),
  jsonb_build_object('type',_type,'recipients',n,'counts',a->'counts','scheduled_for',_scheduled,'status',CASE st WHEN 'held' THEN 'Held until email setup' ELSE 'Waiting for a second administrator' END));
 RETURN jsonb_build_object('id',new_id,'status',st,'counts',a->'counts');
END $function$;
REVOKE ALL ON FUNCTION public.email_centre_message_create(jsonb,text,text,jsonb,timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.email_centre_message_create(jsonb,text,text,jsonb,timestamptz) TO authenticated;

CREATE OR REPLACE FUNCTION public.email_centre_message_decide(_id uuid, _approve boolean)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE m public.email_centre_messages%ROWTYPE;
BEGIN
 IF NOT public.reports_can('approve_large_sends') THEN RAISE EXCEPTION 'REPORT_ACCESS_DENIED: Only Reports Owners and Operations administrators can approve a large send.' USING ERRCODE='42501'; END IF;
 SELECT * INTO m FROM public.email_centre_messages WHERE id=_id FOR UPDATE;
 IF m.id IS NULL OR m.status<>'awaiting_approval' THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: This message is no longer waiting for approval.'; END IF;
 IF _approve AND m.created_by=auth.uid() THEN RAISE EXCEPTION 'REPORT_ACCESS_DENIED: A second administrator must approve this send. You cannot approve your own.' USING ERRCODE='42501'; END IF;
 UPDATE public.email_centre_messages SET status=CASE WHEN _approve THEN 'held' ELSE 'not_approved' END,decided_by=auth.uid(),decided_at=now() WHERE id=_id;
 INSERT INTO public.admin_audit_log(actor_id,actor_email,action,target_type,target_id,target_label,detail)
 VALUES(auth.uid(),(SELECT email FROM public.profiles WHERE id=auth.uid()),CASE WHEN _approve THEN 'approve_message' ELSE 'reject_message' END,'email_centre_message',_id::text,left(m.content->>'subject',120),
  jsonb_build_object('recipients',jsonb_array_length(m.recipients),'written_by',m.created_by));
END $function$;
REVOKE ALL ON FUNCTION public.email_centre_message_decide(uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.email_centre_message_decide(uuid,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.email_centre_message_cancel(_id uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE m public.email_centre_messages%ROWTYPE;
BEGIN
 IF NOT public.reports_can('send_messages') THEN RAISE EXCEPTION 'REPORT_ACCESS_DENIED: Only Reports Owners and Operations administrators can cancel a message.' USING ERRCODE='42501'; END IF;
 SELECT * INTO m FROM public.email_centre_messages WHERE id=_id FOR UPDATE;
 IF m.id IS NULL OR m.status NOT IN ('awaiting_approval','held') THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: This message can no longer be cancelled.'; END IF;
 UPDATE public.email_centre_messages SET status='cancelled',cancelled_by=auth.uid(),cancelled_at=now() WHERE id=_id;
 INSERT INTO public.admin_audit_log(actor_id,actor_email,action,target_type,target_id,target_label,detail)
 VALUES(auth.uid(),(SELECT email FROM public.profiles WHERE id=auth.uid()),'cancel_message','email_centre_message',_id::text,left(m.content->>'subject',120),
  jsonb_build_object('recipients',jsonb_array_length(m.recipients),'previous_status',m.status));
END $function$;
REVOKE ALL ON FUNCTION public.email_centre_message_cancel(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.email_centre_message_cancel(uuid) TO authenticated;

-- ===== Rename on screen =====
UPDATE public.email_centre_templates SET name='Keep your Founding Member discount' WHERE key='keep_discount' AND name='Keep your launch discount';

-- Rollback (run by hand if ever needed; data in the new tables would be lost):
-- DROP TRIGGER plan_guard_personal_share ON public.loved_one_shares; DROP TRIGGER plan_count_personal_share ON public.loved_one_shares;
-- DROP TRIGGER plan_guard_ai_document ON public.document_ai_analyses; DROP TRIGGER plan_count_ai_document ON public.document_ai_analyses;
-- DROP TRIGGER plan_guard_private_upload ON public.talent_private_documents;
-- Re-apply supabase/migrations/20261129000047_reports_launch_sheet_discount.sql to restore reports_people_rows without the allowance fields.
-- UPDATE public.email_centre_templates SET name='Keep your launch discount' WHERE key='keep_discount';