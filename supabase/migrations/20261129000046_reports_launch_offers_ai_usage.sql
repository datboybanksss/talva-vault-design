-- Reports: launch offers (founding places, launch-event members, free periods) and AI filing usage.
-- Rollback: restore reports_people_rows from 20261126000041 (no offer/AI columns or filters);
--   DROP FUNCTION public.reports_ai_usage(timestamptz), public.reports_launch_offers(timestamptz),
--   public.reports_launch_offer_config(), public.reports_set_founding_from(date);
--   DROP TABLE public.reports_launch_offer_settings; DROP INDEX public.document_ai_analyses_created_idx;
--   then restore reports_can without the 'manage_offers' branch (see 20261128000045).
CREATE TABLE IF NOT EXISTS public.reports_launch_offer_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  founding_from date NOT NULL,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.reports_launch_offer_settings TO authenticated;
GRANT ALL ON public.reports_launch_offer_settings TO service_role;
ALTER TABLE public.reports_launch_offer_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Launch offer settings readable with Reports access" ON public.reports_launch_offer_settings;
CREATE POLICY "Launch offer settings readable with Reports access" ON public.reports_launch_offer_settings
  FOR SELECT TO authenticated USING (public.reports_can('view_reports'));
CREATE INDEX IF NOT EXISTS document_ai_analyses_created_idx ON public.document_ai_analyses (created_at);

CREATE OR REPLACE FUNCTION public.reports_can(_permission text)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$ SELECT auth.uid() IS NOT NULL AND public.has_role(auth.uid(),'admin') AND public.account_read_allowed(auth.uid()) AND public.mfa_session_ok() AND EXISTS(SELECT 1 FROM public.reports_access a WHERE a.user_id=auth.uid() AND CASE _permission WHEN 'view_reports' THEN true WHEN 'download_raw_data' THEN a.role IN ('owner','operations','analyst') WHEN 'include_email_addresses' THEN a.role='owner' WHEN 'send_messages' THEN a.role IN ('owner','operations') WHEN 'approve_large_sends' THEN a.role IN ('owner','operations') WHEN 'manage_spend' THEN a.role IN ('owner','operations') WHEN 'manage_prices' THEN a.role='owner' WHEN 'manage_offers' THEN a.role='owner' WHEN 'manage_access' THEN a.role='owner' ELSE false END) $function$;

-- Launch offer settings in one place: the "count from" date (launch day until an Owner changes it),
-- places and free months from the launch settings, and whether the sign-up sheet has been imported.
CREATE OR REPLACE FUNCTION public.reports_launch_offer_config()
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
 SELECT jsonb_build_object(
  'founding_from', COALESCE((SELECT s.founding_from FROM public.reports_launch_offer_settings s), (l.value->>'launch_date')::date),
  'default_from', (l.value->>'launch_date')::date,
  'custom', EXISTS(SELECT 1 FROM public.reports_launch_offer_settings),
  'talent_places', COALESCE((l.value->>'offer_talent_places')::int,0),
  'agency_places', COALESCE((l.value->>'offer_agency_places')::int,0),
  'free_months', COALESCE((l.value->>'offer_free_months')::int,0),
  'event_date', ((l.value->>'launch_date')::date + 1),
  'sheet_imported', EXISTS(SELECT 1 FROM public.agency_invitations i WHERE i.source='launch_signup_sheet') OR EXISTS(SELECT 1 FROM public.independent_talent_invitations i WHERE i.source='launch_signup_sheet'))
 FROM (SELECT (SELECT value FROM public.platform_settings WHERE key='launch') value) l $function$;
REVOKE ALL ON FUNCTION public.reports_launch_offer_config() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reports_launch_offer_config() TO service_role;

CREATE OR REPLACE FUNCTION public.reports_set_founding_from(_date date DEFAULT NULL)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE previous date;
BEGIN
  IF NOT public.reports_can('manage_offers') THEN
    RAISE EXCEPTION 'REPORT_ACCESS_DENIED: Only a Reports Owner can change the founding places date.' USING ERRCODE='42501';
  END IF;
  IF _date IS NOT NULL AND (_date < DATE '2026-01-01' OR _date > DATE '2100-01-01') THEN
    RAISE EXCEPTION 'REPORT_FILTER_INVALID: Choose a valid date.';
  END IF;
  SELECT founding_from INTO previous FROM public.reports_launch_offer_settings;
  IF previous IS NOT DISTINCT FROM _date THEN RETURN; END IF;
  IF _date IS NULL THEN
    DELETE FROM public.reports_launch_offer_settings WHERE id;
  ELSE
    INSERT INTO public.reports_launch_offer_settings(id,founding_from,updated_by,updated_at)
    VALUES(true,_date,auth.uid(),now())
    ON CONFLICT (id) DO UPDATE SET founding_from=EXCLUDED.founding_from, updated_by=EXCLUDED.updated_by, updated_at=now();
  END IF;
  INSERT INTO public.admin_audit_log(actor_id,actor_email,action,target_type,target_id,target_label,detail)
  VALUES(auth.uid(),(SELECT email FROM public.profiles WHERE id=auth.uid()),'set_report_founding_from','report_launch_offer','founding_from','Founding places count from',
         jsonb_build_object('previous',previous,'founding_from',_date,'note',CASE WHEN _date IS NULL THEN 'Reset to launch day' END));
END $function$;
REVOKE ALL ON FUNCTION public.reports_set_founding_from(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reports_set_founding_from(date) TO authenticated;

-- One row per person with their account's launch offer. Places go to real accounts in order of
-- registration date and time, from the "count from" date; test accounts never take a place.
-- A launch-event member (sign-up sheet, invited on the event day, registered within 48 hours)
-- takes a place like everyone else but is listed as a launch-event member.
CREATE OR REPLACE FUNCTION public.reports_launch_offers(_as_of timestamptz DEFAULT now())
 RETURNS TABLE(person_id text, account_kind text, account_id text, account_name text, account_registered_at timestamptz, offer_group text, offer_place integer, free_start timestamptz, free_end timestamptz, keep_by timestamptz, discount_status text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
WITH cfg AS (SELECT (c->>'founding_from')::date founding_from,(c->>'talent_places')::int talent_places,(c->>'agency_places')::int agency_places,(c->>'free_months')::int free_months,(c->>'event_date')::date event_date,(c->>'sheet_imported')::boolean sheet_imported FROM public.reports_launch_offer_config() c),
admin_ids AS (SELECT user_id FROM public.user_roles WHERE role='admin'),
tinv AS (
 SELECT lower(btrim(i.email)) email,i.accepted_at,COALESCE(i.first_sent_at,i.email_sent_at,i.last_sent_at) first_sent_at,i.source FROM public.independent_talent_invitations i
 UNION ALL SELECT lower(btrim(i.email)),i.accepted_at,COALESCE(i.first_sent_at,i.email_sent_at,i.last_sent_at),'agency' FROM public.talent_invitations i WHERE NOT EXISTS(SELECT 1 FROM public.talent_invite_private p WHERE p.invitation_id=i.id AND p.kind IN ('inert','link_request'))),
accounts AS (
 SELECT 'talent'::text kind,t.user_id::text account_id,COALESCE(NULLIF(btrim(t.full_name),''),'Name not recorded') name,t.is_test,
  COALESCE((SELECT min(i.accepted_at) FROM tinv i WHERE i.email=lower(btrim(t.email)) AND i.accepted_at<_as_of),p.created_at) registered_at,
  EXISTS(SELECT 1 FROM tinv i CROSS JOIN cfg c WHERE i.email=lower(btrim(t.email)) AND i.source='launch_signup_sheet' AND (i.first_sent_at AT TIME ZONE 'Africa/Johannesburg')::date=c.event_date AND i.accepted_at<=i.first_sent_at+interval '48 hours') launch_event,
  (SELECT max(e.created_at) FROM public.reports_login_history() e WHERE e.actor_id=t.user_id AND e.created_at<_as_of) last_sign_in
 FROM public.talent_profiles t JOIN public.profiles p ON p.id=t.user_id
 WHERE t.deleted_at IS NULL AND t.created_at<_as_of AND NOT EXISTS(SELECT 1 FROM admin_ids x WHERE x.user_id=t.user_id) AND NOT EXISTS(SELECT 1 FROM public.agency_members m WHERE m.user_id=t.user_id)
 UNION ALL
 SELECT 'agency',a.id::text,btrim(a.name),a.is_test,
  COALESCE((SELECT min(i.accepted_at) FROM public.agency_invitations i WHERE i.agency_id=a.id AND i.kind='agency_onboarding'),(SELECT min(m.created_at) FROM public.agency_members m WHERE m.agency_id=a.id),a.created_at),
  EXISTS(SELECT 1 FROM public.agency_invitations i CROSS JOIN cfg c WHERE i.agency_id=a.id AND i.kind='agency_onboarding' AND i.source='launch_signup_sheet' AND (COALESCE(i.first_sent_at,i.email_sent_at,i.last_sent_at) AT TIME ZONE 'Africa/Johannesburg')::date=c.event_date AND i.accepted_at<=COALESCE(i.first_sent_at,i.email_sent_at,i.last_sent_at)+interval '48 hours'),
  (SELECT max(e.created_at) FROM public.reports_login_history() e JOIN public.agency_members m ON m.user_id=e.actor_id WHERE m.agency_id=a.id AND e.created_at<_as_of)
 FROM public.agencies a WHERE a.status IN ('accepted','suspended') AND a.created_at<_as_of),
ranked AS (
 SELECT x.*,CASE WHEN NOT x.is_test AND x.registered_at<_as_of AND x.registered_at>=(c.founding_from::timestamp AT TIME ZONE 'Africa/Johannesburg')
   THEN row_number() OVER (PARTITION BY x.kind,(NOT x.is_test AND x.registered_at<_as_of AND x.registered_at>=(c.founding_from::timestamp AT TIME ZONE 'Africa/Johannesburg')) ORDER BY x.registered_at,x.account_id) END rn,
  CASE x.kind WHEN 'talent' THEN c.talent_places ELSE c.agency_places END places,c.free_months,c.sheet_imported
 FROM accounts x CROSS JOIN cfg c),
offers AS (
 SELECT r.*,CASE WHEN r.rn<=r.places THEN r.rn::int END place,
  CASE WHEN r.is_test THEN 'none' WHEN r.launch_event THEN 'launch_event' WHEN r.rn<=r.places THEN 'founding' ELSE 'none' END grp
 FROM ranked r),
dated AS (
 SELECT o.*,CASE WHEN o.grp<>'none' THEN ((o.registered_at AT TIME ZONE 'Africa/Johannesburg')+make_interval(months=>o.free_months)) AT TIME ZONE 'Africa/Johannesburg' END free_until,
  CASE WHEN o.grp='launch_event' THEN ((COALESCE(o.last_sign_in,o.registered_at) AT TIME ZONE 'Africa/Johannesburg')+interval '6 months') AT TIME ZONE 'Africa/Johannesburg' END keep_until
 FROM offers o),
people AS (
 SELECT d.account_id person_id,d.* FROM dated d WHERE d.kind='talent'
 UNION ALL SELECT m.user_id::text,d.* FROM dated d JOIN public.agency_members m ON m.agency_id::text=d.account_id WHERE d.kind='agency' AND NOT EXISTS(SELECT 1 FROM admin_ids x WHERE x.user_id=m.user_id))
SELECT DISTINCT ON (p.person_id) p.person_id,p.kind,p.account_id,p.name,p.registered_at,p.grp,p.place,
 CASE WHEN p.grp<>'none' THEN p.registered_at END,p.free_until,p.keep_until,
 CASE WHEN p.is_test THEN 'not_member' WHEN NOT p.sheet_imported THEN 'awaiting_sheet' WHEN p.grp<>'launch_event' THEN 'not_member' WHEN p.keep_until<_as_of THEN 'lost' WHEN p.keep_until<_as_of+interval '30 days' THEN 'at_risk' ELSE 'kept' END
FROM people p ORDER BY p.person_id,(p.grp<>'none') DESC,p.place NULLS LAST,p.registered_at,p.account_id $function$;
REVOKE ALL ON FUNCTION public.reports_launch_offers(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reports_launch_offers(timestamptz) TO service_role;

-- AI document filing usage: one row per analysed document. Never the document or the suggestion.
CREATE OR REPLACE FUNCTION public.reports_ai_usage(_as_of timestamptz DEFAULT now())
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
 SELECT COALESCE(jsonb_agg(jsonb_build_object('id',x.id,'kind','ai_analysis','at',x.created_at,'person_id',x.requested_by::text,'agency_id',x.agency_id::text,'type',x.scope,'status',x.status,'value',x.attempts,'document_id',x.document_id::text,
  'source',CASE WHEN x.status<>'completed' THEN NULL WHEN d.found IS NULL OR d.pending THEN 'not_filed' WHEN d.folder_source='ai' AND COALESCE(d.expiry_source,'ai')='ai' THEN 'accepted' WHEN 'ai' IN (d.folder_source,d.expiry_source) THEN 'changed' ELSE 'not_used' END) ORDER BY x.created_at,x.id),'[]'::jsonb)
 FROM public.document_ai_analyses x
 LEFT JOIN LATERAL (
  SELECT true found,p.pending_review pending,p.folder_source,p.expiry_source FROM public.talent_private_documents p WHERE x.scope='talent' AND p.id=x.document_id
  UNION ALL SELECT true,s.pending_review,s.folder_source,s.expiry_source FROM public.talent_shared_documents s WHERE x.scope='agency' AND s.id=x.document_id
  LIMIT 1) d ON true
 WHERE x.created_at<=_as_of AND x.requested_by IS NOT NULL $function$;
REVOKE ALL ON FUNCTION public.reports_ai_usage(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reports_ai_usage(timestamptz) TO service_role;

-- People list: offer and AI columns, with the offer filters. Guarded: applied once, to the
-- current definition, and refused if that definition is not the expected one.
DO $migration$
DECLARE d text; a1 text := '), aggregate AS (';
 a2 text := 'NULL::text launch_discount_status,NULL::timestamptz keep_by FROM aggregate a LEFT JOIN document_counts d USING(person_id)';
 a3 text := 'AND (_filters->>''stage''=''all'' OR e.stage=_filters->>''stage'')';
BEGIN
 d := pg_get_functiondef('public.reports_people_rows(date,date,jsonb,timestamptz)'::regprocedure);
 IF position('offer_group' in d) > 0 THEN RETURN; END IF;
 IF position(a1 in d) = 0 OR position(a2 in d) = 0 OR position(a3 in d) = 0 THEN
  RAISE EXCEPTION 'reports_people_rows is not the expected definition; offer columns not added.';
 END IF;
 d := replace(d, a1, '), offers AS MATERIALIZED (SELECT * FROM public.reports_launch_offers(LEAST(_as_of,now()))), ai_use AS (SELECT x.requested_by::text person_id,count(*) FILTER(WHERE x.created_at>=b.start_at) analyses,max(x.created_at) last_use FROM public.document_ai_analyses x CROSS JOIN bounds b WHERE x.status<>''skipped_opted_out'' AND x.created_at<b.end_at GROUP BY x.requested_by), aggregate AS (');
 d := replace(d, a2, 'o.discount_status launch_discount_status,o.keep_by,CASE WHEN a.registered THEN COALESCE(o.offer_group,''none'') END offer_group,o.offer_place,o.account_kind offer_account_kind,o.account_id offer_account_id,o.account_name offer_account_name,o.account_registered_at offer_registered_at,o.free_start,o.free_end,CASE WHEN o.free_end IS NOT NULL THEN (o.free_end AT TIME ZONE ''Africa/Johannesburg'')::date-(LEAST(_as_of,now()) AT TIME ZONE ''Africa/Johannesburg'')::date END free_days_left,CASE WHEN a.registered THEN pr.ai_filing_enabled END ai_enabled,CASE WHEN a.registered THEN COALESCE(u.analyses,0) END ai_analyses,u.last_use last_ai_use FROM aggregate a LEFT JOIN document_counts d USING(person_id) LEFT JOIN offers o USING(person_id) LEFT JOIN ai_use u USING(person_id) LEFT JOIN public.profiles pr ON pr.id::text=a.person_id');
 d := replace(d, a3, a3 || ' AND (COALESCE(_filters->>''offer'',''all'')=''all'' OR e.offer_group=_filters->>''offer'') AND (COALESCE(_filters->>''ending'',''all'')=''all'' OR (e.offer_group IN (''founding'',''launch_event'') AND e.free_days_left BETWEEN 0 AND 30))');
 EXECUTE d;
END $migration$;