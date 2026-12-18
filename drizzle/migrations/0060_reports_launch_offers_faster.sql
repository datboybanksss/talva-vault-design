-- Guarded copy of the drizzle migration reports_launch_offers_faster: CREATE OR REPLACE only, so re-running is a no-op.
-- Reports speed (18 Dec 2026): the launch-offer list is worked out many times in one Reports load (once per person and
-- 30-day cycle in the allowance history, and four times in the People rows). Its rules are unchanged, word for word; only how it runs changes:
--   1. the sign-in history is read once per call instead of once per account, and
--   2. it runs as PL/pgSQL, so its plan is kept between calls instead of being rebuilt every time.
-- Checked on the live data before applying: identical rows at four dates and an identical allowance history.
-- Rollback: restore public.reports_launch_offers(timestamptz) as LANGUAGE sql from the migration that last defined it
--   (the body below without "#variable_conflict", "BEGIN RETURN QUERY", "END" and the logins line, reading public.reports_login_history() in both places).
CREATE OR REPLACE FUNCTION public.reports_launch_offers(_as_of timestamp with time zone DEFAULT now())
 RETURNS TABLE(person_id text, account_kind text, account_id text, account_name text, account_registered_at timestamp with time zone, offer_group text, offer_place integer, free_start timestamp with time zone, free_end timestamp with time zone, keep_by timestamp with time zone, discount_status text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
#variable_conflict use_column
BEGIN RETURN QUERY
WITH cfg AS (SELECT (c->>'founding_from')::date founding_from,(c->>'talent_places')::int talent_places,(c->>'agency_places')::int agency_places,(c->>'free_months')::int free_months,(c->>'sheet_imported')::boolean sheet_imported FROM public.reports_launch_offer_config() c),
logins AS MATERIALIZED (SELECT h.actor_id,h.created_at FROM public.reports_login_history() h),
admin_ids AS (SELECT user_id FROM public.user_roles WHERE role='admin'),
tinv AS (
 SELECT lower(btrim(i.email)) email,i.accepted_at FROM public.independent_talent_invitations i
 UNION ALL SELECT lower(btrim(i.email)),i.accepted_at FROM public.talent_invitations i WHERE NOT EXISTS(SELECT 1 FROM public.talent_invite_private p WHERE p.invitation_id=i.id AND p.kind IN ('inert','link_request'))),
base AS (
 SELECT 'talent'::text kind,t.user_id::text account_id,COALESCE(NULLIF(btrim(t.full_name),''),'Name not recorded') name,t.is_test,
  COALESCE((SELECT min(i.accepted_at) FROM tinv i WHERE i.email=lower(btrim(t.email)) AND i.accepted_at<_as_of),p.created_at) registered_at,
  (SELECT max(e.created_at) FROM logins e WHERE e.actor_id=t.user_id AND e.created_at<_as_of) last_sign_in
 FROM public.talent_profiles t JOIN public.profiles p ON p.id=t.user_id
 WHERE t.deleted_at IS NULL AND t.created_at<_as_of AND NOT EXISTS(SELECT 1 FROM admin_ids x WHERE x.user_id=t.user_id) AND NOT EXISTS(SELECT 1 FROM public.agency_members m WHERE m.user_id=t.user_id)
 UNION ALL
 SELECT 'agency',a.id::text,btrim(a.name),a.is_test,
  COALESCE((SELECT min(i.accepted_at) FROM public.agency_invitations i WHERE i.agency_id=a.id AND i.kind='agency_onboarding'),(SELECT min(m.created_at) FROM public.agency_members m WHERE m.agency_id=a.id),a.created_at),
  (SELECT max(e.created_at) FROM logins e JOIN public.agency_members m ON m.user_id=e.actor_id WHERE m.agency_id=a.id AND e.created_at<_as_of)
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
FROM people p ORDER BY p.person_id,(p.grp<>'none') DESC,p.place NULLS LAST,p.registered_at,p.account_id;
END $function$;
