-- Reports: launch sign-up sheet import, launch-event members and discount status history.
-- Rollback: restore reports_launch_offers and reports_launch_offer_config from 20261129000046;
--   DROP FUNCTION public.reports_sheet_match(jsonb), public.reports_sheet_preview(jsonb),
--   public.reports_sheet_import(text,jsonb,boolean), public.reports_sheet_clear(text),
--   public.reports_member_set(text,text,boolean,text), public.reports_discount_reinstate(text,text,text),
--   public.reports_record_discount_losses();
--   DROP TABLE public.reports_launch_discount_events, public.reports_launch_members, public.reports_launch_sheet_imports;
CREATE TABLE IF NOT EXISTS public.reports_launch_sheet_imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  file_name text NOT NULL,
  counts jsonb NOT NULL DEFAULT '{}'::jsonb,
  imported_by uuid,
  imported_at timestamptz NOT NULL DEFAULT now(),
  cleared_at timestamptz,
  cleared_by uuid
);
CREATE TABLE IF NOT EXISTS public.reports_launch_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_kind text NOT NULL CHECK (account_kind IN ('talent','agency')),
  account_id text NOT NULL,
  account_name text NOT NULL,
  source text NOT NULL CHECK (source IN ('sheet','manual')),
  import_id uuid REFERENCES public.reports_launch_sheet_imports(id),
  reason text,
  added_by uuid,
  added_at timestamptz NOT NULL DEFAULT now(),
  removed_at timestamptz,
  removed_by uuid,
  removed_reason text
);
CREATE UNIQUE INDEX IF NOT EXISTS reports_launch_members_active_idx ON public.reports_launch_members (account_kind, account_id) WHERE removed_at IS NULL;
CREATE INDEX IF NOT EXISTS reports_launch_members_import_idx ON public.reports_launch_members (import_id);
CREATE TABLE IF NOT EXISTS public.reports_launch_discount_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_kind text NOT NULL CHECK (account_kind IN ('talent','agency')),
  account_id text NOT NULL,
  status text NOT NULL CHECK (status IN ('lost','reinstated')),
  at timestamptz NOT NULL DEFAULT now(),
  keep_by timestamptz,
  reason text,
  actor_id uuid
);
CREATE INDEX IF NOT EXISTS reports_launch_discount_events_account_idx ON public.reports_launch_discount_events (account_kind, account_id, at);
GRANT SELECT ON public.reports_launch_sheet_imports, public.reports_launch_members, public.reports_launch_discount_events TO authenticated;
GRANT ALL ON public.reports_launch_sheet_imports, public.reports_launch_members, public.reports_launch_discount_events TO service_role;
ALTER TABLE public.reports_launch_sheet_imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports_launch_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports_launch_discount_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Sheet imports readable with Reports access" ON public.reports_launch_sheet_imports;
CREATE POLICY "Sheet imports readable with Reports access" ON public.reports_launch_sheet_imports FOR SELECT TO authenticated USING (public.reports_can('view_reports'));
DROP POLICY IF EXISTS "Launch members readable with Reports access" ON public.reports_launch_members;
CREATE POLICY "Launch members readable with Reports access" ON public.reports_launch_members FOR SELECT TO authenticated USING (public.reports_can('view_reports'));
DROP POLICY IF EXISTS "Discount events readable with Reports access" ON public.reports_launch_discount_events;
CREATE POLICY "Discount events readable with Reports access" ON public.reports_launch_discount_events FOR SELECT TO authenticated USING (public.reports_can('view_reports'));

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
  'sheet_imported', EXISTS(SELECT 1 FROM public.reports_launch_sheet_imports i WHERE i.cleared_at IS NULL) OR EXISTS(SELECT 1 FROM public.reports_launch_members m WHERE m.removed_at IS NULL))
 FROM (SELECT (SELECT value FROM public.platform_settings WHERE key='launch') value) l $function$;

-- Launch-event membership now comes from the confirmed member list. Lost is permanent once
-- recorded; a window with missing sign-in records is held "for review" instead of lost.
CREATE OR REPLACE FUNCTION public.reports_launch_offers(_as_of timestamptz DEFAULT now())
 RETURNS TABLE(person_id text, account_kind text, account_id text, account_name text, account_registered_at timestamptz, offer_group text, offer_place integer, free_start timestamptz, free_end timestamptz, keep_by timestamptz, discount_status text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
WITH cfg AS (SELECT (c->>'founding_from')::date founding_from,(c->>'talent_places')::int talent_places,(c->>'agency_places')::int agency_places,(c->>'free_months')::int free_months,(c->>'sheet_imported')::boolean sheet_imported FROM public.reports_launch_offer_config() c),
admin_ids AS (SELECT user_id FROM public.user_roles WHERE role='admin'),
tinv AS (
 SELECT lower(btrim(i.email)) email,i.accepted_at FROM public.independent_talent_invitations i
 UNION ALL SELECT lower(btrim(i.email)),i.accepted_at FROM public.talent_invitations i WHERE NOT EXISTS(SELECT 1 FROM public.talent_invite_private p WHERE p.invitation_id=i.id AND p.kind IN ('inert','link_request'))),
base AS (
 SELECT 'talent'::text kind,t.user_id::text account_id,COALESCE(NULLIF(btrim(t.full_name),''),'Name not recorded') name,t.is_test,
  COALESCE((SELECT min(i.accepted_at) FROM tinv i WHERE i.email=lower(btrim(t.email)) AND i.accepted_at<_as_of),p.created_at) registered_at,
  (SELECT max(e.created_at) FROM public.reports_login_history() e WHERE e.actor_id=t.user_id AND e.created_at<_as_of) last_sign_in
 FROM public.talent_profiles t JOIN public.profiles p ON p.id=t.user_id
 WHERE t.deleted_at IS NULL AND t.created_at<_as_of AND NOT EXISTS(SELECT 1 FROM admin_ids x WHERE x.user_id=t.user_id) AND NOT EXISTS(SELECT 1 FROM public.agency_members m WHERE m.user_id=t.user_id)
 UNION ALL
 SELECT 'agency',a.id::text,btrim(a.name),a.is_test,
  COALESCE((SELECT min(i.accepted_at) FROM public.agency_invitations i WHERE i.agency_id=a.id AND i.kind='agency_onboarding'),(SELECT min(m.created_at) FROM public.agency_members m WHERE m.agency_id=a.id),a.created_at),
  (SELECT max(e.created_at) FROM public.reports_login_history() e JOIN public.agency_members m ON m.user_id=e.actor_id WHERE m.agency_id=a.id AND e.created_at<_as_of)
 FROM public.agencies a WHERE a.status IN ('accepted','suspended') AND a.created_at<_as_of),
accounts AS (
 SELECT b.*,EXISTS(SELECT 1 FROM public.reports_launch_members lm WHERE lm.removed_at IS NULL AND lm.account_kind=b.kind AND lm.account_id=b.account_id AND lm.added_at<_as_of) launch_event,
  (SELECT max(e.at) FROM public.reports_launch_discount_events e WHERE e.account_kind=b.kind AND e.account_id=b.account_id AND e.status='lost' AND e.at<_as_of) lost_at,
  (SELECT max(e.at) FROM public.reports_launch_discount_events e WHERE e.account_kind=b.kind AND e.account_id=b.account_id AND e.status='reinstated' AND e.at<_as_of) reinstated_at
 FROM base b),
ranked AS (
 SELECT x.*,CASE WHEN NOT x.is_test AND x.registered_at<_as_of AND x.registered_at>=(c.founding_from::timestamp AT TIME ZONE 'Africa/Johannesburg')
   THEN row_number() OVER (PARTITION BY x.kind,(NOT x.is_test AND x.registered_at<_as_of AND x.registered_at>=(c.founding_from::timestamp AT TIME ZONE 'Africa/Johannesburg')) ORDER BY x.registered_at,x.account_id) END rn,
  CASE x.kind WHEN 'talent' THEN c.talent_places ELSE c.agency_places END places,c.free_months,c.sheet_imported
 FROM accounts x CROSS JOIN cfg c),
offers AS (
 SELECT r.*,CASE WHEN r.rn<=r.places THEN r.rn::int END place,
  CASE WHEN r.is_test THEN 'none' WHEN r.launch_event THEN 'launch_event' WHEN r.rn<=r.places THEN 'founding' ELSE 'none' END grp,
  GREATEST(COALESCE(r.last_sign_in,r.registered_at),COALESCE(r.reinstated_at,r.registered_at)) keep_base
 FROM ranked r),
dated AS (
 SELECT o.*,CASE WHEN o.grp<>'none' THEN ((o.registered_at AT TIME ZONE 'Africa/Johannesburg')+make_interval(months=>o.free_months)) AT TIME ZONE 'Africa/Johannesburg' END free_until,
  CASE WHEN o.grp='launch_event' THEN ((o.keep_base AT TIME ZONE 'Africa/Johannesburg')+interval '6 months') AT TIME ZONE 'Africa/Johannesburg' END keep_until
 FROM offers o),
people AS (
 SELECT d.account_id person_id,d.* FROM dated d WHERE d.kind='talent'
 UNION ALL SELECT m.user_id::text,d.* FROM dated d JOIN public.agency_members m ON m.agency_id::text=d.account_id WHERE d.kind='agency' AND NOT EXISTS(SELECT 1 FROM admin_ids x WHERE x.user_id=m.user_id))
SELECT DISTINCT ON (p.person_id) p.person_id,p.kind,p.account_id,p.name,p.registered_at,p.grp,p.place,
 CASE WHEN p.grp<>'none' THEN p.registered_at END,p.free_until,p.keep_until,
 CASE WHEN p.is_test THEN 'not_member' WHEN NOT p.sheet_imported THEN 'awaiting_sheet' WHEN p.grp<>'launch_event' THEN 'not_member'
  WHEN p.lost_at IS NOT NULL AND (p.reinstated_at IS NULL OR p.lost_at>p.reinstated_at) THEN 'lost'
  WHEN p.keep_until<_as_of THEN CASE WHEN public.reports_login_range_complete((p.keep_base AT TIME ZONE 'Africa/Johannesburg')::date,(p.keep_until AT TIME ZONE 'Africa/Johannesburg')::date) THEN 'lost' ELSE 'for_review' END
  WHEN p.keep_until<_as_of+interval '30 days' THEN 'at_risk'
  WHEN p.reinstated_at IS NOT NULL THEN 'reinstated' ELSE 'kept' END
FROM people p ORDER BY p.person_id,(p.grp<>'none') DESC,p.place NULLS LAST,p.registered_at,p.account_id $function$;

-- A lost discount is recorded once, permanently, with its date.
CREATE OR REPLACE FUNCTION public.reports_record_discount_losses()
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE n integer;
BEGIN
 WITH lost AS (SELECT DISTINCT o.account_kind,o.account_id,o.keep_by FROM public.reports_launch_offers(now()) o WHERE o.discount_status='lost'),
 added AS (INSERT INTO public.reports_launch_discount_events(account_kind,account_id,status,keep_by,reason)
  SELECT l.account_kind,l.account_id,'lost',l.keep_by,'No sign-in by the keep-by date' FROM lost l
  WHERE NOT EXISTS(SELECT 1 FROM public.reports_launch_discount_events e WHERE e.account_kind=l.account_kind AND e.account_id=l.account_id AND e.status='lost'
    AND e.at>COALESCE((SELECT max(r.at) FROM public.reports_launch_discount_events r WHERE r.account_kind=l.account_kind AND r.account_id=l.account_id AND r.status='reinstated'),'-infinity'))
  RETURNING 1)
 SELECT count(*) INTO n FROM added;
 RETURN n;
END $function$;
REVOKE ALL ON FUNCTION public.reports_record_discount_losses() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reports_record_discount_losses() TO service_role;

-- Matches sheet rows by email to an account and its invitation.
CREATE OR REPLACE FUNCTION public.reports_sheet_match(_rows jsonb)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
WITH cfg AS (SELECT (public.reports_launch_offer_config()->>'event_date')::date event_date),
sheet AS (SELECT r.ordinality n,btrim(COALESCE(r.value->>'name','')) name,lower(btrim(COALESCE(r.value->>'email',''))) email FROM jsonb_array_elements(_rows) WITH ORDINALITY r),
tinv AS (
 SELECT lower(btrim(i.email)) email,i.accepted_at,COALESCE(i.first_sent_at,i.email_sent_at,i.last_sent_at) sent_at FROM public.independent_talent_invitations i
 UNION ALL SELECT lower(btrim(i.email)),i.accepted_at,COALESCE(i.first_sent_at,i.email_sent_at,i.last_sent_at) FROM public.talent_invitations i WHERE NOT EXISTS(SELECT 1 FROM public.talent_invite_private p WHERE p.invitation_id=i.id AND p.kind IN ('inert','link_request'))),
cand AS (
 SELECT lower(btrim(t.email)) email,'talent'::text kind,t.user_id::text account_id,COALESCE(NULLIF(btrim(t.full_name),''),'Name not recorded') account_name,t.is_test,i.sent_at,i.accepted_at
 FROM public.talent_profiles t LEFT JOIN LATERAL (SELECT x.sent_at,x.accepted_at FROM tinv x WHERE x.email=lower(btrim(t.email)) AND x.accepted_at IS NOT NULL ORDER BY x.accepted_at LIMIT 1) i ON true
 WHERE t.deleted_at IS NULL AND NOT EXISTS(SELECT 1 FROM public.agency_members m WHERE m.user_id=t.user_id)
 UNION ALL
 SELECT lower(btrim(i.email)),'agency',a.id::text,btrim(a.name),a.is_test,COALESCE(i.first_sent_at,i.email_sent_at,i.last_sent_at),i.accepted_at
 FROM public.agency_invitations i JOIN public.agencies a ON a.id=i.agency_id WHERE i.kind='agency_onboarding' AND i.accepted_at IS NOT NULL AND a.status IN ('accepted','suspended'))
SELECT COALESCE(jsonb_agg(jsonb_build_object('row',s.n,'name',s.name,'email',s.email,'account_kind',c.kind,'account_id',c.account_id,'account_name',c.account_name,
 'result',CASE WHEN c.account_id IS NULL THEN 'not_found' WHEN c.is_test OR c.sent_at IS NULL OR (c.sent_at AT TIME ZONE 'Africa/Johannesburg')::date<>cfg.event_date OR c.accepted_at>c.sent_at+interval '48 hours' THEN 'not_eligible' ELSE 'matched' END,
 'reason',CASE WHEN c.account_id IS NULL THEN 'No registered account with this email address' WHEN c.is_test THEN 'Test account' WHEN c.sent_at IS NULL OR (c.sent_at AT TIME ZONE 'Africa/Johannesburg')::date<>cfg.event_date THEN 'Not invited on '||to_char(cfg.event_date,'FMDD Mon YYYY') WHEN c.accepted_at>c.sent_at+interval '48 hours' THEN 'Registered more than 48 hours after the invitation' ELSE '' END) ORDER BY s.n),'[]'::jsonb)
FROM sheet s CROSS JOIN cfg LEFT JOIN LATERAL (SELECT * FROM cand c WHERE c.email=s.email AND s.email<>'' ORDER BY c.kind DESC LIMIT 1) c ON true $function$;
REVOKE ALL ON FUNCTION public.reports_sheet_match(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reports_sheet_match(jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.reports_sheet_preview(_rows jsonb)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$ BEGIN
 IF NOT public.reports_can('manage_offers') THEN RAISE EXCEPTION 'REPORT_ACCESS_DENIED: Only a Reports Owner can import the launch sign-up sheet.' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(_rows)<>'array' OR jsonb_array_length(_rows) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: The sheet needs between 1 and 2,000 rows.'; END IF;
 RETURN public.reports_sheet_match(_rows);
END $function$;
REVOKE ALL ON FUNCTION public.reports_sheet_preview(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reports_sheet_preview(jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.reports_sheet_import(_file text, _rows jsonb, _replace boolean DEFAULT false)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE matched jsonb; counts jsonb; removed jsonb; new_id uuid;
BEGIN
 IF NOT public.reports_can('manage_offers') THEN RAISE EXCEPTION 'REPORT_ACCESS_DENIED: Only a Reports Owner can import the launch sign-up sheet.' USING ERRCODE='42501'; END IF;
 IF btrim(COALESCE(_file,''))='' OR jsonb_typeof(_rows)<>'array' OR jsonb_array_length(_rows) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: The sheet needs a file name and between 1 and 2,000 rows.'; END IF;
 IF NOT _replace AND EXISTS(SELECT 1 FROM public.reports_launch_members WHERE source='sheet' AND removed_at IS NULL) THEN
  RAISE EXCEPTION 'REPORT_SHEET_EXISTS: A sign-up sheet has already been imported. Confirm that you want to replace it.';
 END IF;
 matched := public.reports_sheet_match(_rows);
 WITH gone AS (UPDATE public.reports_launch_members SET removed_at=now(),removed_by=auth.uid(),removed_reason='Replaced by a new sign-up sheet' WHERE source='sheet' AND removed_at IS NULL RETURNING account_name)
 SELECT COALESCE(jsonb_agg(account_name),'[]'::jsonb) INTO removed FROM gone;
 UPDATE public.reports_launch_sheet_imports SET cleared_at=now(),cleared_by=auth.uid() WHERE cleared_at IS NULL;
 SELECT jsonb_build_object('rows',jsonb_array_length(matched),
  'matched',count(*) FILTER(WHERE m->>'result'='matched'),'not_eligible',count(*) FILTER(WHERE m->>'result'='not_eligible'),'not_found',count(*) FILTER(WHERE m->>'result'='not_found'))
  INTO counts FROM jsonb_array_elements(matched) m;
 INSERT INTO public.reports_launch_sheet_imports(file_name,counts,imported_by) VALUES(left(btrim(_file),200),counts,auth.uid()) RETURNING id INTO new_id;
 INSERT INTO public.reports_launch_members(account_kind,account_id,account_name,source,import_id,added_by)
 SELECT DISTINCT ON (m->>'account_kind',m->>'account_id') m->>'account_kind',m->>'account_id',m->>'account_name','sheet',new_id,auth.uid()
 FROM jsonb_array_elements(matched) m WHERE m->>'result'='matched'
 ON CONFLICT (account_kind,account_id) WHERE removed_at IS NULL DO NOTHING;
 INSERT INTO public.admin_audit_log(actor_id,actor_email,action,target_type,target_id,target_label,detail)
 VALUES(auth.uid(),(SELECT email FROM public.profiles WHERE id=auth.uid()),'import_launch_sheet','report_launch_sheet',new_id::text,left(btrim(_file),200),
  jsonb_build_object('file_name',left(btrim(_file),200),'counts',counts,'replaced',_replace,'removed_members',removed));
 RETURN counts;
END $function$;
REVOKE ALL ON FUNCTION public.reports_sheet_import(text,jsonb,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reports_sheet_import(text,jsonb,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.reports_sheet_clear(_reason text)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE removed jsonb;
BEGIN
 IF NOT public.reports_can('manage_offers') THEN RAISE EXCEPTION 'REPORT_ACCESS_DENIED: Only a Reports Owner can remove the launch sign-up sheet.' USING ERRCODE='42501'; END IF;
 IF length(btrim(COALESCE(_reason,'')))<3 THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: Give a short reason.'; END IF;
 WITH gone AS (UPDATE public.reports_launch_members SET removed_at=now(),removed_by=auth.uid(),removed_reason=left(btrim(_reason),500) WHERE source='sheet' AND removed_at IS NULL RETURNING account_name)
 SELECT COALESCE(jsonb_agg(account_name),'[]'::jsonb) INTO removed FROM gone;
 UPDATE public.reports_launch_sheet_imports SET cleared_at=now(),cleared_by=auth.uid() WHERE cleared_at IS NULL;
 INSERT INTO public.admin_audit_log(actor_id,actor_email,action,target_type,target_id,target_label,detail)
 VALUES(auth.uid(),(SELECT email FROM public.profiles WHERE id=auth.uid()),'clear_launch_sheet','report_launch_sheet','sheet','Launch sign-up sheet',
  jsonb_build_object('reason',left(btrim(_reason),500),'removed_members',removed));
 RETURN jsonb_array_length(removed);
END $function$;
REVOKE ALL ON FUNCTION public.reports_sheet_clear(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reports_sheet_clear(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.reports_member_set(_kind text, _account_id text, _add boolean, _reason text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE label text; test boolean;
BEGIN
 IF NOT public.reports_can('manage_offers') THEN RAISE EXCEPTION 'REPORT_ACCESS_DENIED: Only a Reports Owner can change launch-event members.' USING ERRCODE='42501'; END IF;
 IF length(btrim(COALESCE(_reason,'')))<3 THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: Give a short written reason.'; END IF;
 IF _kind='talent' THEN SELECT COALESCE(NULLIF(btrim(t.full_name),''),'Name not recorded'),t.is_test INTO label,test FROM public.talent_profiles t WHERE t.user_id::text=_account_id AND t.deleted_at IS NULL;
 ELSIF _kind='agency' THEN SELECT btrim(a.name),a.is_test INTO label,test FROM public.agencies a WHERE a.id::text=_account_id AND a.status IN ('accepted','suspended');
 END IF;
 IF label IS NULL THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: Choose a registered account.'; END IF;
 IF _add THEN
  IF test THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: Test accounts cannot be launch-event members.'; END IF;
  INSERT INTO public.reports_launch_members(account_kind,account_id,account_name,source,reason,added_by) VALUES(_kind,_account_id,label,'manual',left(btrim(_reason),500),auth.uid())
  ON CONFLICT (account_kind,account_id) WHERE removed_at IS NULL DO NOTHING;
  IF NOT FOUND THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: This account is already a launch-event member.'; END IF;
 ELSE
  UPDATE public.reports_launch_members SET removed_at=now(),removed_by=auth.uid(),removed_reason=left(btrim(_reason),500) WHERE account_kind=_kind AND account_id=_account_id AND removed_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: This account is not a launch-event member.'; END IF;
 END IF;
 INSERT INTO public.admin_audit_log(actor_id,actor_email,action,target_type,target_id,target_label,detail)
 VALUES(auth.uid(),(SELECT email FROM public.profiles WHERE id=auth.uid()),CASE WHEN _add THEN 'add_launch_member' ELSE 'remove_launch_member' END,'report_launch_member',_account_id,label,
  jsonb_build_object('account_type',_kind,'reason',left(btrim(_reason),500)));
END $function$;
REVOKE ALL ON FUNCTION public.reports_member_set(text,text,boolean,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reports_member_set(text,text,boolean,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.reports_discount_reinstate(_kind text, _account_id text, _reason text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE label text;
BEGIN
 IF NOT public.reports_can('manage_offers') THEN RAISE EXCEPTION 'REPORT_ACCESS_DENIED: Only a Reports Owner can reinstate a launch discount.' USING ERRCODE='42501'; END IF;
 IF length(btrim(COALESCE(_reason,'')))<3 THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: Give a short written reason.'; END IF;
 SELECT m.account_name INTO label FROM public.reports_launch_members m WHERE m.account_kind=_kind AND m.account_id=_account_id AND m.removed_at IS NULL;
 IF label IS NULL THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: This account is not a launch-event member.'; END IF;
 PERFORM public.reports_record_discount_losses();
 INSERT INTO public.reports_launch_discount_events(account_kind,account_id,status,reason,actor_id) VALUES(_kind,_account_id,'reinstated',left(btrim(_reason),500),auth.uid());
 INSERT INTO public.admin_audit_log(actor_id,actor_email,action,target_type,target_id,target_label,detail)
 VALUES(auth.uid(),(SELECT email FROM public.profiles WHERE id=auth.uid()),'reinstate_launch_discount','report_launch_member',_account_id,label,
  jsonb_build_object('account_type',_kind,'reason',left(btrim(_reason),500)));
END $function$;
REVOKE ALL ON FUNCTION public.reports_discount_reinstate(text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reports_discount_reinstate(text,text,text) TO authenticated;