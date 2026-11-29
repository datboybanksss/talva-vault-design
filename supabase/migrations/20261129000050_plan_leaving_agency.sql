-- ===== Leaving an agency: dates per talent =====
CREATE OR REPLACE FUNCTION public.plan_leaving_rows(_as_of timestamptz DEFAULT now(), _only uuid DEFAULT NULL)
 RETURNS TABLE(user_id uuid, left_agency_on timestamptz, moved_to_free_on timestamptz)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
WITH gone AS (
 SELECT l.talent_user_id user_id, max(l.ended_at) left_on FROM public.agency_talent_links l
 WHERE l.ended_at IS NOT NULL AND l.ended_at<=_as_of AND l.talent_user_id IS NOT NULL AND (_only IS NULL OR l.talent_user_id=_only)
 GROUP BY l.talent_user_id)
SELECT r.user_id, g.left_on,
 CASE WHEN r.plan='free' THEN GREATEST(g.left_on,
   COALESCE(CASE WHEN r.free_end<=_as_of THEN r.free_end END, g.left_on),
   COALESCE((SELECT max(p.ends_at) FROM public.talent_plus_grants p WHERE p.user_id=r.user_id AND p.ends_at<=_as_of), g.left_on)) END
FROM gone g JOIN public.plan_allowance_rows(_as_of,_only) r ON r.user_id=g.user_id
WHERE r.base_plan='free'
$function$;
REVOKE ALL ON FUNCTION public.plan_leaving_rows(timestamptz,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.plan_leaving_rows(timestamptz,uuid) TO service_role;

-- The signed-in talent's own plan now also says when they left and whether uploads are paused.
CREATE OR REPLACE FUNCTION public.my_plan()
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
 SELECT to_jsonb(r)||jsonb_build_object(
  'left_agency_on',(SELECT l.left_agency_on FROM public.plan_leaving_rows(now(),auth.uid()) l),
  'moved_to_free_on',(SELECT l.moved_to_free_on FROM public.plan_leaving_rows(now(),auth.uid()) l),
  'uploads_paused',(r.storage_limit IS NOT NULL AND r.storage_used>=r.storage_limit))
 FROM public.plan_allowance_rows(now(),auth.uid()) r
$function$;
REVOKE ALL ON FUNCTION public.my_plan() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_plan() TO authenticated;

-- ===== Message queue: written by an administrator, or queued automatically =====
ALTER TABLE public.email_centre_messages ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'people';

-- ===== When a relationship ends: bell notice and a held email if over the storage allowance =====
CREATE OR REPLACE FUNCTION public.plan_after_link_end()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE r record; used text; allowed text;
BEGIN
 IF NEW.talent_user_id IS NULL OR NEW.ended_at IS NULL OR OLD.ended_at IS NOT NULL THEN RETURN NEW; END IF;
 SELECT * INTO r FROM public.plan_allowance_rows(now(),NEW.talent_user_id);
 IF r.user_id IS NULL OR r.storage_limit IS NULL OR r.storage_used<r.storage_limit THEN RETURN NEW; END IF;
 used := CASE WHEN r.storage_used>=1073741824 THEN round(r.storage_used/1073741824.0,1)::text||' GB' ELSE round(r.storage_used/1048576.0,1)::text||' MB' END;
 allowed := CASE WHEN r.storage_limit>=1073741824 THEN round(r.storage_limit/1073741824.0,1)::text||' GB' ELSE round(r.storage_limit/1048576.0)::text||' MB' END;
 INSERT INTO public.talent_notifications(user_id,kind,dedupe_key,title,detail,tone,target_type,target_id)
 VALUES(NEW.talent_user_id,'uploads_paused','uploads_paused:'||NEW.id::text,'New uploads are paused',
  'Your vault holds '||used||' and your plan allows '||allowed||'. Nothing has been removed and every document can still be viewed and downloaded. To upload again, remove documents you no longer need or move to Plus (available soon).',
  'amber','account',NULL)
 ON CONFLICT (user_id,dedupe_key) DO NOTHING;
 INSERT INTO public.email_centre_messages(created_by,template_key,message_type,content,recipients,counts,status,source)
 VALUES(COALESCE(auth.uid(),NEW.talent_user_id),NULL,'service',
  jsonb_build_object('subject','New uploads to your TalVault are paused','preview','Your documents are safe. Here is how to upload again.','eyebrow','Your plan',
   'headline','New uploads are paused',
   'body','Hi {{first_name}},'||E'\n\n'||'Your link with your agency has ended, so your account is now on the Free plan. Your vault holds '||used||' and the Free plan allows '||allowed||'.'||E'\n\n'||'Nothing has been removed. Every document can still be viewed and downloaded, and the shares you already started keep working.'||E'\n\n'||'To upload again, remove documents you no longer need until you are under '||allowed||', or move to Plus (available soon).',
   'button_text','Open my vault','privacy_note','','goodbye','[]'::jsonb,'hello','[]'::jsonb,'benefits','[]'::jsonb),
  jsonb_build_array(NEW.talent_user_id::text),
  jsonb_build_object('selected',1,'included',1,'no_account',0,'opted_out',0,'not_opted_in',0),'held','storage_notice');
 RETURN NEW;
END $function$;
REVOKE ALL ON FUNCTION public.plan_after_link_end() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS plan_after_link_end ON public.agency_talent_links;
CREATE TRIGGER plan_after_link_end AFTER UPDATE OF ended_at ON public.agency_talent_links FOR EACH ROW EXECUTE FUNCTION public.plan_after_link_end();

-- ===== People rows: left agency, moved to Free, uploads paused =====
DO $patch$
DECLARE d text;
 a1 text := ' FROM aggregate a LEFT JOIN document_counts d USING(person_id)';
 a2 text := 'LEFT JOIN plans pa ON pa.user_id::text=a.person_id AND a.account_type=''talent'' AND a.registered)';
 a3 text := ', plans AS (';
 a4 text := '(_filters->>''allowance''=''at'' AND cardinality(e.allowance_at)>0)';
BEGIN
 d := pg_get_functiondef('public.reports_people_rows(date,date,jsonb,timestamptz)'::regprocedure);
 IF position('plan_leaving_rows' in d) > 0 THEN RETURN; END IF;
 IF position(a1 in d)=0 OR position(a2 in d)=0 OR position(a3 in d)=0 OR position(a4 in d)=0 THEN RAISE EXCEPTION 'reports_people_rows has changed; the leaving fields were not added'; END IF;
 d := replace(d, a1, ',lv.left_agency_on,lv.moved_to_free_on,(pa.storage_limit IS NOT NULL AND pa.storage_used>=pa.storage_limit) uploads_paused'||a1);
 d := replace(d, a2, a2||' LEFT JOIN leaving lv ON lv.user_id::text=a.person_id AND a.account_type=''talent'' AND a.registered');
 d := replace(d, a2||' LEFT JOIN leaving', left(a2,length(a2)-1)||' LEFT JOIN leaving');
 d := replace(d, 'AND a.account_type=''talent'' AND a.registered LEFT JOIN leaving lv ON lv.user_id::text=a.person_id AND a.account_type=''talent'' AND a.registered', 'AND a.account_type=''talent'' AND a.registered LEFT JOIN leaving lv ON lv.user_id::text=a.person_id AND a.account_type=''talent'' AND a.registered)');
 d := replace(d, a3, ', leaving AS (SELECT * FROM public.plan_leaving_rows(LEAST(_as_of,now()))), plans AS (');
 d := replace(d, a4, a4||' OR (_filters->>''allowance''=''paused'' AND e.uploads_paused IS TRUE) OR (_filters->>''allowance''=''left'' AND e.left_agency_on IS NOT NULL)');
 EXECUTE d;
END $patch$;

-- ===== Launch group names in refusal messages =====
DO $rename$
DECLARE f regprocedure; d text;
BEGIN
 FOREACH f IN ARRAY ARRAY['public.reports_member_set(text,text,boolean,text)'::regprocedure,'public.reports_discount_reinstate(text,text,text)'::regprocedure,'public.reports_set_founding_from(date)'::regprocedure] LOOP
  d := pg_get_functiondef(f);
  d := replace(d,'can change launch-event members','can change Founding Members');
  d := replace(d,'cannot be launch-event members','cannot be Founding Members');
  d := replace(d,'already a launch-event member','already a Founding Member');
  d := replace(d,'not a launch-event member','not a Founding Member');
  d := replace(d,'reinstate a launch discount','reinstate a Founding Member discount');
  d := replace(d,'change the founding places date','change the first group date');
  EXECUTE d;
 END LOOP;
END $rename$;

-- Rollback (by hand): DROP TRIGGER plan_after_link_end ON public.agency_talent_links; DROP FUNCTION public.plan_after_link_end(); DROP FUNCTION public.plan_leaving_rows(timestamptz,uuid);
-- re-apply 20261129000049_plan_allowances_messages.sql for my_plan and reports_people_rows; ALTER TABLE public.email_centre_messages DROP COLUMN source;