-- Guarded copy of drizzle/migrations/0053_email_preferences: every statement is CREATE ... IF NOT EXISTS / CREATE OR REPLACE / DROP IF EXISTS, so re-running is a no-op.
-- Rollback: DROP FUNCTION public.email_preferences_get(); DROP FUNCTION public.email_preferences_set(boolean,boolean);
--   DROP FUNCTION public.email_preference_token_create(uuid,text,integer); DROP FUNCTION public.email_preference_token_redeem(text);
--   DROP FUNCTION public.email_preferences_apply(uuid,boolean,boolean,text); DROP FUNCTION public.email_preferences_for(uuid);
--   DROP TABLE public.email_preference_tokens; DROP TABLE public.email_preference_events (this deletes the consent record: export it first);
--   in reports_people_rows remove the email_reminders / email_marketing columns and the two _filters 'reminders' / 'marketing' clauses.
-- Email preferences: the consent record, sign-in-free preference links and the People report columns.
-- Consent record: one row for every change of an email choice.
CREATE TABLE IF NOT EXISTS public.email_preference_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 kind text NOT NULL CHECK (kind IN ('reminders','marketing')),
 "on" boolean NOT NULL,
 source text NOT NULL CHECK (source IN ('portal','email_link','admin')),
 at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS email_preference_events_user_idx ON public.email_preference_events (user_id, kind, at DESC);
GRANT SELECT ON public.email_preference_events TO authenticated;
GRANT SELECT, INSERT ON public.email_preference_events TO service_role;
ALTER TABLE public.email_preference_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Own email choices or Reports access" ON public.email_preference_events;
CREATE POLICY "Own email choices or Reports access" ON public.email_preference_events
 FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()) OR (SELECT public.reports_can('view_reports')));

-- Preference links: only a fingerprint of each key is stored, never the key or anything guessable.
CREATE TABLE IF NOT EXISTS public.email_preference_tokens (
 token_hash bytea PRIMARY KEY,
 user_id uuid NOT NULL,
 purpose text NOT NULL CHECK (purpose IN ('manage','reminders','marketing')),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS email_preference_tokens_user_idx ON public.email_preference_tokens (user_id);
GRANT ALL ON public.email_preference_tokens TO service_role;
ALTER TABLE public.email_preference_tokens ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.email_preferences_for(_user uuid)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
SELECT jsonb_build_object(
 'reminders',NOT EXISTS(SELECT 1 FROM public.email_centre_preferences p WHERE p.user_id=_user AND p.reminders_stopped_at IS NOT NULL),
 'marketing',EXISTS(SELECT 1 FROM public.email_centre_preferences p WHERE p.user_id=_user AND p.marketing_opt_in_at IS NOT NULL),
 'reminders_changed_at',(SELECT max(e.at) FROM public.email_preference_events e WHERE e.user_id=_user AND e.kind='reminders'),
 'marketing_changed_at',(SELECT max(e.at) FROM public.email_preference_events e WHERE e.user_id=_user AND e.kind='marketing'))
$function$;
REVOKE ALL ON FUNCTION public.email_preferences_for(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.email_preferences_for(uuid) TO service_role;

-- The one writer of email choices: changes the switch and adds the consent row together.
CREATE OR REPLACE FUNCTION public.email_preferences_apply(_user uuid, _reminders boolean, _marketing boolean, _source text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE cur_reminders boolean; cur_marketing boolean;
BEGIN
 IF _user IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=_user) THEN
  RAISE EXCEPTION 'EMAIL_PREFERENCES_NO_ACCOUNT: This account could not be found.';
 END IF;
 IF _source IS NULL OR _source NOT IN ('portal','email_link','admin') THEN
  RAISE EXCEPTION 'EMAIL_PREFERENCES_INVALID: Unknown source.';
 END IF;
 INSERT INTO public.email_centre_preferences(user_id) VALUES(_user) ON CONFLICT (user_id) DO NOTHING;
 SELECT p.reminders_stopped_at IS NULL, p.marketing_opt_in_at IS NOT NULL INTO cur_reminders, cur_marketing
  FROM public.email_centre_preferences p WHERE p.user_id=_user FOR UPDATE;
 IF _reminders IS NOT NULL AND _reminders<>cur_reminders THEN
  UPDATE public.email_centre_preferences SET reminders_stopped_at=CASE WHEN _reminders THEN NULL ELSE now() END, updated_at=now() WHERE user_id=_user;
  INSERT INTO public.email_preference_events(user_id,kind,"on",source,at) VALUES(_user,'reminders',_reminders,_source,clock_timestamp());
 END IF;
 IF _marketing IS NOT NULL AND _marketing<>cur_marketing THEN
  UPDATE public.email_centre_preferences SET marketing_opt_in_at=CASE WHEN _marketing THEN now() ELSE NULL END, updated_at=now() WHERE user_id=_user;
  INSERT INTO public.email_preference_events(user_id,kind,"on",source,at) VALUES(_user,'marketing',_marketing,_source,clock_timestamp());
 END IF;
 RETURN public.email_preferences_for(_user);
END $function$;
REVOKE ALL ON FUNCTION public.email_preferences_apply(uuid,boolean,boolean,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.email_preferences_apply(uuid,boolean,boolean,text) TO service_role;

CREATE OR REPLACE FUNCTION public.email_preferences_get()
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to see your email preferences.' USING ERRCODE='42501'; END IF;
 RETURN public.email_preferences_for(auth.uid());
END $function$;
REVOKE ALL ON FUNCTION public.email_preferences_get() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.email_preferences_get() TO authenticated;

CREATE OR REPLACE FUNCTION public.email_preferences_set(_reminders boolean DEFAULT NULL, _marketing boolean DEFAULT NULL)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to change your email preferences.' USING ERRCODE='42501'; END IF;
 RETURN public.email_preferences_apply(auth.uid(),_reminders,_marketing,'portal');
END $function$;
REVOKE ALL ON FUNCTION public.email_preferences_set(boolean,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.email_preferences_set(boolean,boolean) TO authenticated;

-- Preference links (service role only). A key is 32 random bytes; any altered or expired key finds nothing.
CREATE OR REPLACE FUNCTION public.email_preference_token_create(_user uuid, _purpose text, _valid_days integer DEFAULT 180)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE key text;
BEGIN
 IF _purpose IS NULL OR _purpose NOT IN ('manage','reminders','marketing') OR _valid_days IS NULL OR _valid_days NOT BETWEEN 90 AND 730 THEN
  RAISE EXCEPTION 'EMAIL_PREFERENCES_INVALID: Choose a valid link purpose and a validity of 90 days or more.';
 END IF;
 IF _user IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=_user) THEN
  RAISE EXCEPTION 'EMAIL_PREFERENCES_NO_ACCOUNT: This account could not be found.';
 END IF;
 DELETE FROM public.email_preference_tokens t WHERE t.user_id=_user AND t.expires_at<now();
 key := translate(encode(extensions.gen_random_bytes(32),'base64'),'+/=','-_');
 INSERT INTO public.email_preference_tokens(token_hash,user_id,purpose,expires_at)
 VALUES(sha256(convert_to(key,'UTF8')),_user,_purpose,now()+make_interval(days=>_valid_days));
 RETURN key;
END $function$;
REVOKE ALL ON FUNCTION public.email_preference_token_create(uuid,text,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.email_preference_token_create(uuid,text,integer) TO service_role;

CREATE OR REPLACE FUNCTION public.email_preference_token_redeem(_token text)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
SELECT jsonb_build_object('user_id',t.user_id,'purpose',t.purpose,'expires_at',t.expires_at)
 FROM public.email_preference_tokens t
 WHERE t.token_hash=sha256(convert_to(COALESCE(_token,''),'UTF8')) AND t.expires_at>now()
$function$;
REVOKE ALL ON FUNCTION public.email_preference_token_redeem(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.email_preference_token_redeem(text) TO service_role;

-- People report: each registered person's two email choices, with filters.
CREATE OR REPLACE FUNCTION public.reports_people_rows(_from date, _to date, _filters jsonb, _as_of timestamp with time zone DEFAULT now())
 RETURNS SETOF jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
WITH bounds AS (SELECT _from::timestamp AT TIME ZONE 'Africa/Johannesburg' start_at,LEAST((_to+1)::timestamp AT TIME ZONE 'Africa/Johannesburg',_as_of,now()) end_at,LEAST(_to,(LEAST(_as_of,now()) AT TIME ZONE 'Africa/Johannesburg')::date) cutoff), admin_ids AS (SELECT user_id FROM public.user_roles WHERE role='admin'), invitations AS (
SELECT i.id::text invitation_id,lower(btrim(i.email)) email,i.contact_person name,'agency_staff'::text typ,i.agency_id,i.accepted_at,COALESCE(i.first_sent_at,i.email_sent_at,i.last_sent_at) first_sent_at,i.source,i.created_at FROM public.agency_invitations i
UNION ALL SELECT i.id::text,lower(btrim(i.email)),i.talent_name,'talent',NULL::uuid,i.accepted_at,COALESCE(i.first_sent_at,i.email_sent_at,i.last_sent_at) first_sent_at,i.source,i.created_at FROM public.independent_talent_invitations i
UNION ALL SELECT i.id::text,lower(btrim(i.email)),i.talent_name,'talent',i.agency_id,i.accepted_at,COALESCE(i.first_sent_at,i.email_sent_at,i.last_sent_at) first_sent_at,'agency',i.created_at FROM public.talent_invitations i WHERE NOT EXISTS(SELECT 1 FROM public.talent_invite_private p WHERE p.invitation_id=i.id AND p.kind IN ('inert','link_request'))), staff AS (
SELECT m.user_id::text person_id,COALESCE(NULLIF(btrim(p.display_name),''),NULLIF(btrim(concat_ws(' ',p.first_name,p.last_name)),''),'Name not recorded') name,lower(btrim(p.email)) email,'agency_staff'::text account_type,array_agg(DISTINCT a.id) agency_ids,array_agg(DISTINCT a.name ORDER BY a.name) agency_names,CASE WHEN bool_or(a.paused_at IS NOT NULL) THEN 'paused' WHEN bool_or(a.status='suspended' OR m.suspended) THEN 'suspended' ELSE 'active' END status,true registered,
COALESCE((SELECT min(i.accepted_at) FROM invitations i WHERE i.email=lower(btrim(p.email)) AND i.typ='agency_staff' AND i.accepted_at<b.end_at),min(p.created_at)) registered_at,NULL::timestamptz onboarded_at,(SELECT i.source FROM invitations i WHERE i.email=lower(btrim(p.email)) AND i.typ='agency_staff' AND i.accepted_at IS NOT NULL ORDER BY i.accepted_at,i.invitation_id LIMIT 1) source,min(p.created_at) existed_at
FROM public.agency_members m JOIN public.agencies a ON a.id=m.agency_id JOIN public.profiles p ON p.id=m.user_id CROSS JOIN bounds b WHERE p.created_at<b.end_at AND m.created_at<b.end_at AND NOT EXISTS(SELECT 1 FROM admin_ids x WHERE x.user_id=m.user_id) AND NOT EXISTS(SELECT 1 FROM public.talent_profiles d WHERE d.user_id=m.user_id AND d.deleted_at IS NOT NULL) AND (_filters->>'accounts'='all' OR a.is_test=(_filters->>'accounts'='test')) GROUP BY m.user_id,p.display_name,p.first_name,p.last_name,p.email,b.end_at), talent AS (
SELECT t.user_id::text person_id,COALESCE(NULLIF(btrim(t.full_name),''),'Name not recorded') name,lower(btrim(t.email)) email,'talent'::text account_type,COALESCE(l.ids,ARRAY[]::uuid[]) agency_ids,COALESCE(l.names,ARRAY[]::text[]) agency_names,CASE WHEN t.paused_at IS NOT NULL THEN 'paused' WHEN t.suspended_at IS NOT NULL THEN 'suspended' ELSE 'active' END status,true registered,
COALESCE((SELECT min(i.accepted_at) FROM invitations i WHERE i.email=lower(btrim(t.email)) AND i.typ='talent' AND i.accepted_at<b.end_at),p.created_at) registered_at,CASE WHEN ms.first_validated_upload_at<b.end_at THEN ms.first_validated_upload_at END onboarded_at,(SELECT i.source FROM invitations i WHERE i.email=lower(btrim(t.email)) AND i.typ='talent' AND i.accepted_at IS NOT NULL ORDER BY i.accepted_at,i.invitation_id LIMIT 1) source,t.created_at existed_at
FROM public.talent_profiles t JOIN public.profiles p ON p.id=t.user_id CROSS JOIN bounds b LEFT JOIN public.reports_talent_milestones ms ON ms.user_id=t.user_id LEFT JOIN LATERAL (SELECT array_agg(DISTINCT a.id) ids,array_agg(DISTINCT a.name ORDER BY a.name) names FROM public.agency_talent_links l JOIN public.agencies a ON a.id=l.agency_id WHERE l.talent_user_id=t.user_id AND l.status='active' AND l.ended_at IS NULL AND l.created_at<b.end_at) l ON true WHERE t.deleted_at IS NULL AND t.created_at<b.end_at AND (_filters->>'accounts'='all' OR t.is_test=(_filters->>'accounts'='test')) AND NOT EXISTS(SELECT 1 FROM admin_ids x WHERE x.user_id=t.user_id) AND NOT EXISTS(SELECT 1 FROM public.agency_members m WHERE m.user_id=t.user_id)), scoped_shares AS (
SELECT s.*,lower(btrim(s.loved_one_email)) recipient FROM public.loved_one_shares s JOIN talent t ON t.person_id=(SELECT tp.user_id::text FROM public.talent_profiles tp WHERE tp.id=s.talent_id) CROSS JOIN bounds b WHERE s.access_code_hash IS NOT NULL AND btrim(s.loved_one_email)<>'' AND s.created_at<b.end_at AND (_filters->>'talent'='all' OR (_filters->>'talent'='agency_linked')=(cardinality(t.agency_ids)>0)) AND (_filters->>'source'='all' OR t.source=_filters->>'source') AND (_filters->>'status'='any' OR t.status=_filters->>'status') AND (jsonb_array_length(COALESCE(_filters->'agencies','[]'::jsonb))=0 OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(_filters->'agencies') a WHERE a.value::uuid=ANY(t.agency_ids)))), contacts AS (
SELECT 'recipient:'||md5(s.recipient) person_id,COALESCE(min(NULLIF(btrim(s.loved_one_name),'')),'Name not recorded') name,s.recipient email,'trusted_contact'::text account_type,ARRAY[]::uuid[] agency_ids,ARRAY[]::text[] agency_names,'active'::text status,false registered,min(s.created_at) registered_at,NULL::timestamptz onboarded_at,NULL::text source,min(s.created_at) existed_at FROM scoped_shares s GROUP BY s.recipient), prospects AS (
SELECT 'prospect:'||md5(i.email) person_id,COALESCE(min(NULLIF(btrim(i.name),'')),'Name not recorded') name,i.email,min(i.typ) account_type,COALESCE(array_agg(DISTINCT a.id) FILTER(WHERE a.id IS NOT NULL),ARRAY[]::uuid[]) agency_ids,COALESCE(array_agg(DISTINCT a.name ORDER BY a.name) FILTER(WHERE a.name IS NOT NULL),ARRAY[]::text[]) agency_names,'invited'::text status,false registered,NULL::timestamptz registered_at,NULL::timestamptz onboarded_at,min(i.source) source,min(i.created_at) existed_at FROM invitations i LEFT JOIN public.agencies a ON a.id=i.agency_id CROSS JOIN bounds b WHERE i.first_sent_at IS NOT NULL AND i.first_sent_at<b.end_at AND i.accepted_at IS NULL AND NOT EXISTS(SELECT 1 FROM public.profiles p WHERE lower(btrim(p.email))=i.email) AND (_filters->>'accounts'='all' OR public.invitation_counts_as_test(i.email,i.agency_id)=(_filters->>'accounts'='test')) GROUP BY i.email), roster AS (SELECT * FROM staff UNION ALL SELECT * FROM talent UNION ALL SELECT * FROM contacts UNION ALL SELECT * FROM prospects), events AS (
SELECT e.actor_id::text person_id,e.created_at occurred_at FROM public.reports_login_history() e CROSS JOIN bounds b WHERE e.action='login' AND e.created_at<b.end_at UNION ALL SELECT 'recipient:'||md5(s.recipient),e.created_at FROM public.loved_one_share_access_events e JOIN scoped_shares s ON s.id=e.share_id CROSS JOIN bounds b WHERE e.event='successful_code' AND e.created_at<b.end_at), document_counts AS (
SELECT u::text person_id,count(*) documents FROM (SELECT d.user_id u FROM public.talent_private_documents d CROSS JOIN bounds b WHERE d.validated_at IS NOT NULL AND d.quarantine_reason IS NULL AND d.created_at>=b.start_at AND d.created_at<b.end_at UNION ALL SELECT d.uploaded_by FROM public.talent_shared_documents d JOIN public.agency_talent_links l ON l.id=d.talent_link_id CROSS JOIN bounds b WHERE d.uploaded_by=l.talent_user_id AND d.validated_at IS NOT NULL AND d.quarantine_reason IS NULL AND d.copied_from_vault_at IS NULL AND d.created_at>=b.start_at AND d.created_at<b.end_at) d GROUP BY u), offers AS MATERIALIZED (SELECT * FROM public.reports_launch_offers(LEAST(_as_of,now()))), ai_use AS (SELECT x.requested_by::text person_id,count(*) FILTER(WHERE x.created_at>=b.start_at) analyses,max(x.created_at) last_use FROM public.document_ai_analyses x CROSS JOIN bounds b WHERE x.status<>'skipped_opted_out' AND x.created_at<b.end_at GROUP BY x.requested_by), aggregate AS (
SELECT r.*,count(e.occurred_at) FILTER(WHERE e.occurred_at>=b.start_at) sign_ins,count(DISTINCT (e.occurred_at AT TIME ZONE 'Africa/Johannesburg')::date) FILTER(WHERE e.occurred_at>=b.start_at) active_days,min(e.occurred_at) first_sign_in,max(e.occurred_at) last_sign_in,count(DISTINCT (e.occurred_at AT TIME ZONE 'Africa/Johannesburg')::date) lifetime_days,b.cutoff,b.start_at FROM roster r CROSS JOIN bounds b LEFT JOIN events e USING(person_id) GROUP BY r.person_id,r.name,r.email,r.account_type,r.agency_ids,r.agency_names,r.status,r.registered,r.registered_at,r.onboarded_at,r.source,r.existed_at,b.cutoff,b.start_at), leaving AS (SELECT * FROM public.plan_leaving_rows(LEAST(_as_of,now()))), plans AS (SELECT * FROM public.plan_allowance_rows(LEAST(_as_of,now()))), enriched AS (
SELECT a.person_id,a.name,a.email,a.account_type,a.agency_ids,a.agency_names,a.status,a.registered,a.registered_at,a.onboarded_at,a.source,CASE WHEN a.account_type='trusted_contact' THEN 'recipient' WHEN NOT a.registered THEN 'invited' WHEN a.lifetime_days>=2 THEN 'returned' WHEN a.onboarded_at IS NOT NULL THEN 'onboarded' ELSE 'registered' END stage,a.sign_ins,a.active_days,round(a.sign_ins*7.0/GREATEST(1,_to-_from+1),2) average_per_week,a.first_sign_in,a.last_sign_in,CASE WHEN a.last_sign_in IS NOT NULL THEN a.cutoff-(a.last_sign_in AT TIME ZONE 'Africa/Johannesburg')::date END days_since_last,CASE WHEN a.registered_at IS NULL OR NOT public.reports_login_range_complete(a.cutoff-29,a.cutoff) THEN NULL ELSE a.cutoff-(COALESCE(a.last_sign_in,a.registered_at) AT TIME ZONE 'Africa/Johannesburg')::date>=30 END dormant,COALESCE(d.documents,0) documents,public.reports_login_range_complete(_from,a.cutoff) capture_complete,o.discount_status launch_discount_status,o.keep_by,CASE WHEN a.registered THEN COALESCE(o.offer_group,'none') END offer_group,o.offer_place,o.account_kind offer_account_kind,o.account_id offer_account_id,o.account_name offer_account_name,o.account_registered_at offer_registered_at,o.free_start,o.free_end,CASE WHEN o.free_end IS NOT NULL THEN (o.free_end AT TIME ZONE 'Africa/Johannesburg')::date-(LEAST(_as_of,now()) AT TIME ZONE 'Africa/Johannesburg')::date END free_days_left,CASE WHEN a.registered THEN pr.ai_filing_enabled END ai_enabled,CASE WHEN a.registered THEN COALESCE(u.analyses,0) END ai_analyses,u.last_use last_ai_use,CASE WHEN NOT a.registered THEN NULL WHEN a.account_type='talent' THEN pa.plan WHEN a.account_type='agency_staff' THEN 'agency' END plan,CASE WHEN a.account_type='talent' THEN pa.plus_source END plan_source,CASE WHEN a.account_type='talent' AND pa.plus_source='launch' THEN 'plus' WHEN a.account_type='agency_staff' AND a.registered AND o.free_end>LEAST(_as_of,now()) THEN 'agency' END plan_free_period,CASE WHEN a.account_type='talent' THEN pa.next_plan WHEN a.account_type='agency_staff' AND a.registered AND o.free_end IS NOT NULL THEN 'view_only' END plan_next,CASE WHEN a.account_type='talent' AND pa.next_plan IS NOT NULL THEN pa.free_end WHEN a.account_type='agency_staff' AND a.registered THEN o.free_end END plan_changes_on,pa.cycle_start,pa.cycle_end,pa.storage_used,pa.storage_limit,pa.storage_flagged,pa.shares_used,pa.shares_limit,pa.ai_used ai_cycle_used,pa.ai_limit,pa.ai_fair_use,COALESCE(pa.near,ARRAY[]::text[]) allowance_near,COALESCE(pa.at_limit,ARRAY[]::text[]) allowance_at,lv.left_agency_on,lv.moved_to_free_on,(pa.storage_limit IS NOT NULL AND pa.storage_used>=pa.storage_limit) uploads_paused,CASE WHEN a.registered THEN NOT EXISTS(SELECT 1 FROM public.email_centre_preferences ep WHERE ep.user_id::text=a.person_id AND ep.reminders_stopped_at IS NOT NULL) END email_reminders,CASE WHEN a.registered THEN EXISTS(SELECT 1 FROM public.email_centre_preferences ep WHERE ep.user_id::text=a.person_id AND ep.marketing_opt_in_at IS NOT NULL) END email_marketing FROM aggregate a LEFT JOIN document_counts d USING(person_id) LEFT JOIN offers o USING(person_id) LEFT JOIN ai_use u USING(person_id) LEFT JOIN public.profiles pr ON pr.id::text=a.person_id LEFT JOIN plans pa ON pa.user_id::text=a.person_id AND a.account_type='talent' AND a.registered LEFT JOIN leaving lv ON lv.user_id::text=a.person_id AND a.account_type='talent' AND a.registered), filtered AS (
SELECT e.* FROM enriched e WHERE (_filters->>'account_type'='all' OR e.account_type=_filters->>'account_type') AND (e.account_type='trusted_contact' OR ((_filters->>'talent'='all' OR e.account_type<>'talent' OR (_filters->>'talent'='agency_linked')=(cardinality(e.agency_ids)>0)) AND (_filters->>'source'='all' OR e.source=_filters->>'source') AND (_filters->>'status'='any' OR e.status=_filters->>'status') AND (jsonb_array_length(COALESCE(_filters->'agencies','[]'::jsonb))=0 OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(_filters->'agencies') a WHERE a.value::uuid=ANY(e.agency_ids))))) AND (COALESCE(_filters->>'joined','')='' OR to_char(e.registered_at AT TIME ZONE 'Africa/Johannesburg','YYYY-MM')=_filters->>'joined') AND (COALESCE(_filters->>'search','')='' OR position(lower(_filters->>'search') in lower(e.name))>0) AND (_filters->>'stage'='all' OR e.stage=_filters->>'stage') AND (COALESCE(_filters->>'offer','all')='all' OR e.offer_group=_filters->>'offer') AND (COALESCE(_filters->>'allowance','all')='all' OR (_filters->>'allowance'='near' AND cardinality(e.allowance_near)>0) OR (_filters->>'allowance'='at' AND cardinality(e.allowance_at)>0) OR (_filters->>'allowance'='paused' AND e.uploads_paused IS TRUE) OR (_filters->>'allowance'='left' AND e.left_agency_on IS NOT NULL)) AND (COALESCE(_filters->>'ending','all')='all' OR (e.offer_group IN ('founding','launch_event') AND e.free_days_left BETWEEN 0 AND 30)) AND (COALESCE(_filters->>'reminders','all')='all' OR e.email_reminders=(_filters->>'reminders'='on')) AND (COALESCE(_filters->>'marketing','all')='all' OR e.email_marketing=(_filters->>'marketing'='in')) AND (_filters->>'activity'='all' OR (_filters->>'activity'='active' AND e.sign_ins>0) OR (_filters->>'activity'='returning' AND e.active_days>=2) OR (_filters->>'activity'='dormant' AND e.dormant IS TRUE) OR (_filters->>'activity'='never' AND e.last_sign_in IS NULL AND e.capture_complete))) SELECT to_jsonb(f) FROM filtered f WHERE jsonb_array_length(COALESCE(_filters->'people','[]'::jsonb))=0 OR f.person_id IN (SELECT jsonb_array_elements_text(_filters->'people'));
$function$;
