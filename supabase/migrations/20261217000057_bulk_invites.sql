-- Guarded copy of drizzle/migrations/0056_bulk_invites: IF NOT EXISTS / CREATE OR REPLACE / DROP IF EXISTS throughout, so re-running is a no-op.
-- Rollback: restore public.reports_people_rows and public.reports_history_snapshot from 20261217000055_talent_quotes_invoices.sql (and the earlier history file), then
--   DROP FUNCTION public.bulk_invite_create(text,text,uuid,uuid,text,text,jsonb,jsonb,integer,text,jsonb); DROP FUNCTION public.bulk_invite_facts(text,text,uuid,text[]);
--   DROP FUNCTION public.invitation_method(uuid); DROP FUNCTION public.invitation_method_for(text);
--   ALTER TABLE public.talent_invitations DROP COLUMN batch_id, DROP COLUMN source; ALTER TABLE public.agency_invitations DROP COLUMN batch_id; ALTER TABLE public.independent_talent_invitations DROP COLUMN batch_id;
--   DROP TABLE public.invitation_batch_items; DROP TABLE public.invitation_batches;
-- Bulk invite ("Upload a list" under Invite). `source` keeps its meaning (who invited: admin / agency / waiting list / launch sign-up sheet);
-- an invitation made from a list is the one with a batch_id, so existing Source figures do not change.

CREATE TABLE IF NOT EXISTS public.invitation_batches (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 portal text NOT NULL CHECK (portal IN ('admin','agency')),
 kind text NOT NULL CHECK (kind IN ('talent','agency')),
 agency_id uuid REFERENCES public.agencies(id) ON DELETE CASCADE,
 uploaded_by uuid NOT NULL,
 file_name text NOT NULL,
 counts jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT invitation_batches_agency_scope CHECK ((portal = 'agency') = (agency_id IS NOT NULL)),
 CONSTRAINT invitation_batches_agency_lists_admin_only CHECK (portal = 'admin' OR kind = 'talent'));
CREATE INDEX IF NOT EXISTS invitation_batches_agency_idx ON public.invitation_batches (agency_id, created_at DESC);
CREATE TABLE IF NOT EXISTS public.invitation_batch_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 batch_id uuid NOT NULL REFERENCES public.invitation_batches(id) ON DELETE CASCADE,
 row_no integer NOT NULL,
 name text NOT NULL DEFAULT '',
 email text NOT NULL DEFAULT '',
 result text NOT NULL,
 outcome text NOT NULL DEFAULT 'pending' CHECK (outcome IN ('pending','sent','skipped','failed','documents_needed')),
 reason text,
 invitation_id uuid,
 updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS invitation_batch_items_batch_idx ON public.invitation_batch_items (batch_id, row_no);
ALTER TABLE public.invitation_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invitation_batch_items ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.invitation_batches, public.invitation_batch_items TO authenticated;
GRANT ALL ON public.invitation_batches, public.invitation_batch_items TO service_role;
DROP POLICY IF EXISTS "Admins and own agency read batches" ON public.invitation_batches;
CREATE POLICY "Admins and own agency read batches" ON public.invitation_batches FOR SELECT TO authenticated
 USING ((portal = 'admin' AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
     OR (portal = 'agency' AND public.is_agency_member((SELECT auth.uid()), agency_id)));
DROP POLICY IF EXISTS "Read items of readable batches" ON public.invitation_batch_items;
CREATE POLICY "Read items of readable batches" ON public.invitation_batch_items FOR SELECT TO authenticated
 USING (batch_id IN (SELECT b.id FROM public.invitation_batches b));
DROP POLICY IF EXISTS "Paused account blocked" ON public.invitation_batches;
CREATE POLICY "Paused account blocked" ON public.invitation_batches AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT public.account_read_allowed((SELECT auth.uid()))));
DROP POLICY IF EXISTS "Paused account blocked" ON public.invitation_batch_items;
CREATE POLICY "Paused account blocked" ON public.invitation_batch_items AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT public.account_read_allowed((SELECT auth.uid()))));
DROP POLICY IF EXISTS "Two-step verification required" ON public.invitation_batches;
CREATE POLICY "Two-step verification required" ON public.invitation_batches AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT public.mfa_session_ok()));
DROP POLICY IF EXISTS "Two-step verification required" ON public.invitation_batch_items;
CREATE POLICY "Two-step verification required" ON public.invitation_batch_items AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT public.mfa_session_ok()));

ALTER TABLE public.talent_invitations ADD COLUMN IF NOT EXISTS source text;
ALTER TABLE public.talent_invitations ADD COLUMN IF NOT EXISTS batch_id uuid REFERENCES public.invitation_batches(id) ON DELETE SET NULL;
ALTER TABLE public.agency_invitations ADD COLUMN IF NOT EXISTS batch_id uuid REFERENCES public.invitation_batches(id) ON DELETE SET NULL;
ALTER TABLE public.independent_talent_invitations ADD COLUMN IF NOT EXISTS batch_id uuid REFERENCES public.invitation_batches(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS talent_invitations_batch_idx ON public.talent_invitations (batch_id) WHERE batch_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS agency_invitations_batch_idx ON public.agency_invitations (batch_id) WHERE batch_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS independent_talent_invitations_batch_idx ON public.independent_talent_invitations (batch_id) WHERE batch_id IS NOT NULL;

-- What the database knows about each address in a list. The decision (which result a row gets) stays in src/lib/bulk-invite.ts.
-- An agency is never told whether an address has an account (Agency T&C 6.3): for the agency portal `account` is always false and
-- `linked` looks only at the agency's own accepted invitations.
CREATE OR REPLACE FUNCTION public.bulk_invite_facts(_portal text, _kind text, _agency uuid, _emails text[])
RETURNS TABLE(email text, account boolean, invited boolean, linked boolean, test boolean)
LANGUAGE sql STABLE SET search_path TO 'public' AS $$
 SELECT e.email,
  (_portal = 'admin' AND (EXISTS (SELECT 1 FROM public.profiles p WHERE lower(btrim(p.email)) = e.email)
     OR (_kind = 'agency' AND EXISTS (SELECT 1 FROM public.agencies a WHERE lower(btrim(a.contact_email)) = e.email AND a.status = 'accepted')))),
  CASE WHEN _portal = 'agency' THEN EXISTS (SELECT 1 FROM public.talent_invitations i WHERE i.agency_id = _agency AND lower(btrim(i.email)) = e.email AND i.status = 'pending' AND i.expires_at > now())
   ELSE EXISTS (SELECT 1 FROM public.admin_invitations i WHERE lower(btrim(i.email)) = e.email AND i.status = 'pending' AND i.expires_at > now())
     OR EXISTS (SELECT 1 FROM public.agency_invitations i WHERE lower(btrim(i.email)) = e.email AND i.status = 'pending' AND i.expires_at > now())
     OR EXISTS (SELECT 1 FROM public.independent_talent_invitations i WHERE lower(btrim(i.email)) = e.email AND i.status = 'pending' AND i.expires_at > now())
     OR EXISTS (SELECT 1 FROM public.talent_invitations i WHERE lower(btrim(i.email)) = e.email AND i.status = 'pending' AND i.expires_at > now()) END,
  (_portal = 'agency' AND EXISTS (SELECT 1 FROM public.agency_talent_links l JOIN public.talent_invitations i ON i.id = l.talent_invitation_id
     WHERE l.agency_id = _agency AND l.status IN ('active','needs_review','read_only') AND lower(btrim(i.email)) = e.email)),
  public.is_test_email(e.email)
 FROM (SELECT DISTINCT lower(btrim(x)) email FROM unnest(_emails) x) e
$$;

-- Creates the whole list in one transaction: the batch, one line per row of the file and the same records a single invitation makes.
CREATE OR REPLACE FUNCTION public.bulk_invite_create(_portal text, _kind text, _agency uuid, _actor uuid, _actor_email text, _file text, _counts jsonb, _rows jsonb,
 _expiry_days integer DEFAULT 14, _folder_mode text DEFAULT 'standard', _folder_selection jsonb DEFAULT '[]'::jsonb)
RETURNS uuid LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE b uuid; r jsonb; inv uuid; ag uuid; bt text; exp timestamptz := now() + make_interval(days => _expiry_days);
BEGIN
 IF _portal NOT IN ('admin','agency') OR _kind NOT IN ('talent','agency') OR (_portal = 'agency') <> (_agency IS NOT NULL) OR (_portal = 'agency' AND _kind <> 'talent') THEN
  RAISE EXCEPTION 'BULK_NOT_ALLOWED: This list cannot be uploaded here.' USING ERRCODE = 'P0001';
 END IF;
 IF (_kind = 'talent' AND jsonb_array_length(_rows) > 500) OR (_kind = 'agency' AND jsonb_array_length(_rows) > 100) THEN
  RAISE EXCEPTION 'BULK_TOO_MANY: This list has too many rows.' USING ERRCODE = 'P0001';
 END IF;
 INSERT INTO public.invitation_batches (portal, kind, agency_id, uploaded_by, file_name, counts) VALUES (_portal, _kind, _agency, _actor, _file, _counts) RETURNING id INTO b;
 FOR r IN SELECT * FROM jsonb_array_elements(_rows) LOOP
  inv := NULL;
  IF COALESCE((r->>'create')::boolean, false) THEN
   IF _portal = 'admin' AND _kind = 'talent' THEN
    INSERT INTO public.independent_talent_invitations (talent_name, email, status, invited_by, batch_id)
    VALUES (r->>'name', lower(btrim(r->>'email')), 'draft', _actor, b) RETURNING id INTO inv;
   ELSIF _portal = 'agency' THEN
    INSERT INTO public.talent_invitations (agency_id, talent_name, email, expires_at, invited_by, folder_mode, folder_selection, source, batch_id)
    VALUES (_agency, r->>'name', btrim(r->>'email'), exp, _actor, _folder_mode, _folder_selection, 'agency', b) RETURNING id INTO inv;
    INSERT INTO public.agency_talent_links (agency_id, talent_invitation_id, display_name, status) VALUES (_agency, inv, r->>'name', 'invited');
    PERFORM public.attach_talent_invite_private(inv, _actor, _actor_email);
   ELSE
    bt := r->>'business_type';
    INSERT INTO public.agencies (name, contact_email, contact_person, business_type, status, created_by)
    VALUES (r->>'name', btrim(r->>'email'), NULLIF(r->>'contact_person',''), bt, 'invited', _actor) RETURNING id INTO ag;
    INSERT INTO public.agency_invitations (agency_id, agency_name, contact_person, email, expires_at, business_type, status, invited_by, batch_id, registered_contact_number, registered_mobile_number)
    VALUES (ag, r->>'name', NULLIF(r->>'contact_person',''), btrim(r->>'email'), exp, bt, 'draft', _actor, b,
            CASE WHEN bt = 'formal' THEN NULLIF(r->>'phone','') END, CASE WHEN bt = 'informal' THEN NULLIF(r->>'phone','') END) RETURNING id INTO inv;
   END IF;
  END IF;
  INSERT INTO public.invitation_batch_items (batch_id, row_no, name, email, result, outcome, reason, invitation_id)
  VALUES (b, (r->>'row_no')::integer, COALESCE(r->>'name',''), COALESCE(r->>'email',''), r->>'result',
          CASE WHEN inv IS NULL THEN 'skipped' WHEN COALESCE((r->>'needs_documents')::boolean, false) THEN 'documents_needed' ELSE 'pending' END, r->>'reason', inv);
 END LOOP;
 RETURN b;
END $$;

-- How a person was invited, for the Reports "How invited" filter.
CREATE OR REPLACE FUNCTION public.invitation_method(_id uuid) RETURNS text LANGUAGE sql STABLE SET search_path TO 'public' AS $$
 SELECT COALESCE((SELECT CASE WHEN x.source='launch_signup_sheet' THEN 'launch_signup_sheet' WHEN x.batch_id IS NOT NULL THEN 'bulk_upload' ELSE 'single' END FROM (
   SELECT source, batch_id FROM public.agency_invitations WHERE id = _id
   UNION ALL SELECT source, batch_id FROM public.independent_talent_invitations WHERE id = _id
   UNION ALL SELECT source, batch_id FROM public.talent_invitations WHERE id = _id) x LIMIT 1), 'single')
$$;
CREATE OR REPLACE FUNCTION public.invitation_method_for(_email text) RETURNS text LANGUAGE sql STABLE SET search_path TO 'public' AS $$
 SELECT COALESCE((SELECT CASE WHEN x.source='launch_signup_sheet' THEN 'launch_signup_sheet' WHEN x.batch_id IS NOT NULL THEN 'bulk_upload' ELSE 'single' END FROM (
   SELECT source, batch_id, accepted_at, created_at FROM public.agency_invitations WHERE lower(btrim(email)) = lower(btrim(_email))
   UNION ALL SELECT source, batch_id, accepted_at, created_at FROM public.independent_talent_invitations WHERE lower(btrim(email)) = lower(btrim(_email))
   UNION ALL SELECT source, batch_id, accepted_at, created_at FROM public.talent_invitations WHERE lower(btrim(email)) = lower(btrim(_email))) x
  ORDER BY (x.accepted_at IS NULL), x.accepted_at, x.created_at LIMIT 1), 'single')
$$;
REVOKE ALL ON FUNCTION public.bulk_invite_facts(text,text,uuid,text[]), public.bulk_invite_create(text,text,uuid,uuid,text,text,jsonb,jsonb,integer,text,jsonb), public.invitation_method(uuid), public.invitation_method_for(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bulk_invite_facts(text,text,uuid,text[]), public.bulk_invite_create(text,text,uuid,uuid,text,text,jsonb,jsonb,integer,text,jsonb), public.invitation_method(uuid), public.invitation_method_for(text) TO service_role;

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
SELECT r.*,count(e.occurred_at) FILTER(WHERE e.occurred_at>=b.start_at) sign_ins,count(DISTINCT (e.occurred_at AT TIME ZONE 'Africa/Johannesburg')::date) FILTER(WHERE e.occurred_at>=b.start_at) active_days,min(e.occurred_at) first_sign_in,max(e.occurred_at) last_sign_in,count(DISTINCT (e.occurred_at AT TIME ZONE 'Africa/Johannesburg')::date) lifetime_days,b.cutoff,b.start_at FROM roster r CROSS JOIN bounds b LEFT JOIN events e USING(person_id) GROUP BY r.person_id,r.name,r.email,r.account_type,r.agency_ids,r.agency_names,r.status,r.registered,r.registered_at,r.onboarded_at,r.source,r.existed_at,b.cutoff,b.start_at), leaving AS (SELECT * FROM public.plan_leaving_rows(LEAST(_as_of,now()))), plans AS (SELECT * FROM public.plan_allowance_rows(LEAST(_as_of,now()))), billing AS (SELECT * FROM public.plan_billing_rows(LEAST(_as_of,now()))), sends AS (SELECT e.user_id::text person_id,count(*) FILTER(WHERE e.kind='quote_sent') quotes_sent,count(*) FILTER(WHERE e.kind='invoice_sent') invoices_sent FROM public.plan_usage_events e CROSS JOIN bounds b WHERE e.kind IN ('quote_sent','invoice_sent') AND e.occurred_at>=b.start_at AND e.occurred_at<b.end_at GROUP BY e.user_id), enriched AS (
SELECT a.person_id,a.name,a.email,a.account_type,a.agency_ids,a.agency_names,a.status,a.registered,a.registered_at,a.onboarded_at,a.source,CASE WHEN a.account_type='trusted_contact' THEN 'recipient' WHEN NOT a.registered THEN 'invited' WHEN a.lifetime_days>=2 THEN 'returned' WHEN a.onboarded_at IS NOT NULL THEN 'onboarded' ELSE 'registered' END stage,a.sign_ins,a.active_days,round(a.sign_ins*7.0/GREATEST(1,_to-_from+1),2) average_per_week,a.first_sign_in,a.last_sign_in,CASE WHEN a.last_sign_in IS NOT NULL THEN a.cutoff-(a.last_sign_in AT TIME ZONE 'Africa/Johannesburg')::date END days_since_last,CASE WHEN a.registered_at IS NULL OR NOT public.reports_login_range_complete(a.cutoff-29,a.cutoff) THEN NULL ELSE a.cutoff-(COALESCE(a.last_sign_in,a.registered_at) AT TIME ZONE 'Africa/Johannesburg')::date>=30 END dormant,COALESCE(d.documents,0) documents,public.reports_login_range_complete(_from,a.cutoff) capture_complete,o.discount_status launch_discount_status,o.keep_by,CASE WHEN a.registered THEN COALESCE(o.offer_group,'none') END offer_group,o.offer_place,o.account_kind offer_account_kind,o.account_id offer_account_id,o.account_name offer_account_name,o.account_registered_at offer_registered_at,o.free_start,o.free_end,CASE WHEN o.free_end IS NOT NULL THEN (o.free_end AT TIME ZONE 'Africa/Johannesburg')::date-(LEAST(_as_of,now()) AT TIME ZONE 'Africa/Johannesburg')::date END free_days_left,CASE WHEN a.registered THEN pr.ai_filing_enabled END ai_enabled,CASE WHEN a.registered THEN COALESCE(u.analyses,0) END ai_analyses,u.last_use last_ai_use,CASE WHEN NOT a.registered THEN NULL WHEN a.account_type='talent' THEN pa.plan WHEN a.account_type='agency_staff' THEN 'agency' END plan,CASE WHEN a.account_type='talent' THEN pa.plus_source END plan_source,CASE WHEN a.account_type='talent' AND pa.plus_source='launch' THEN 'plus' WHEN a.account_type='agency_staff' AND a.registered AND o.free_end>LEAST(_as_of,now()) THEN 'agency' END plan_free_period,CASE WHEN a.account_type='talent' THEN pa.next_plan WHEN a.account_type='agency_staff' AND a.registered AND o.free_end IS NOT NULL THEN 'view_only' END plan_next,CASE WHEN a.account_type='talent' AND pa.next_plan IS NOT NULL THEN pa.free_end WHEN a.account_type='agency_staff' AND a.registered THEN o.free_end END plan_changes_on,pa.cycle_start,pa.cycle_end,pa.storage_used,pa.storage_limit,pa.storage_flagged,pa.shares_used,pa.shares_limit,pa.ai_used ai_cycle_used,pa.ai_limit,pa.ai_fair_use,COALESCE(pa.near,ARRAY[]::text[])||COALESCE(bl.near,ARRAY[]::text[]) allowance_near,COALESCE(pa.at_limit,ARRAY[]::text[])||COALESCE(bl.at_limit,ARRAY[]::text[]) allowance_at,CASE WHEN pa.user_id IS NOT NULL THEN COALESCE(sd.quotes_sent,0) END quotes_sent,CASE WHEN pa.user_id IS NOT NULL THEN COALESCE(sd.invoices_sent,0) END invoices_sent,bl.quotes_used quotes_cycle_used,bl.quotes_limit,bl.invoices_used invoices_cycle_used,bl.invoices_limit,lv.left_agency_on,lv.moved_to_free_on,(pa.storage_limit IS NOT NULL AND pa.storage_used>=pa.storage_limit) uploads_paused,CASE WHEN a.registered THEN NOT EXISTS(SELECT 1 FROM public.email_centre_preferences ep WHERE ep.user_id::text=a.person_id AND ep.reminders_stopped_at IS NOT NULL) END email_reminders,CASE WHEN a.registered THEN EXISTS(SELECT 1 FROM public.email_centre_preferences ep WHERE ep.user_id::text=a.person_id AND ep.marketing_opt_in_at IS NOT NULL) END email_marketing FROM aggregate a LEFT JOIN document_counts d USING(person_id) LEFT JOIN offers o USING(person_id) LEFT JOIN ai_use u USING(person_id) LEFT JOIN public.profiles pr ON pr.id::text=a.person_id LEFT JOIN plans pa ON pa.user_id::text=a.person_id AND a.account_type='talent' AND a.registered LEFT JOIN billing bl ON bl.user_id::text=a.person_id AND a.account_type='talent' AND a.registered LEFT JOIN sends sd ON sd.person_id=a.person_id LEFT JOIN leaving lv ON lv.user_id::text=a.person_id AND a.account_type='talent' AND a.registered), filtered AS (
SELECT e.* FROM enriched e WHERE (COALESCE(_filters->>'method','all')='all' OR (e.account_type<>'trusted_contact' AND public.invitation_method_for(e.email)=_filters->>'method')) AND (_filters->>'account_type'='all' OR e.account_type=_filters->>'account_type') AND (e.account_type='trusted_contact' OR ((_filters->>'talent'='all' OR e.account_type<>'talent' OR (_filters->>'talent'='agency_linked')=(cardinality(e.agency_ids)>0)) AND (_filters->>'source'='all' OR e.source=_filters->>'source') AND (_filters->>'status'='any' OR e.status=_filters->>'status') AND (jsonb_array_length(COALESCE(_filters->'agencies','[]'::jsonb))=0 OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(_filters->'agencies') a WHERE a.value::uuid=ANY(e.agency_ids))))) AND (COALESCE(_filters->>'joined','')='' OR to_char(e.registered_at AT TIME ZONE 'Africa/Johannesburg','YYYY-MM')=_filters->>'joined') AND (COALESCE(_filters->>'search','')='' OR position(lower(_filters->>'search') in lower(e.name))>0) AND (_filters->>'stage'='all' OR e.stage=_filters->>'stage') AND (COALESCE(_filters->>'offer','all')='all' OR e.offer_group=_filters->>'offer') AND (COALESCE(_filters->>'allowance','all')='all' OR (_filters->>'allowance'='near' AND cardinality(e.allowance_near)>0) OR (_filters->>'allowance'='at' AND cardinality(e.allowance_at)>0) OR (_filters->>'allowance'='paused' AND e.uploads_paused IS TRUE) OR (_filters->>'allowance'='left' AND e.left_agency_on IS NOT NULL)) AND (COALESCE(_filters->>'ending','all')='all' OR (e.offer_group IN ('founding','launch_event') AND e.free_days_left BETWEEN 0 AND 30)) AND (COALESCE(_filters->>'reminders','all')='all' OR e.email_reminders=(_filters->>'reminders'='on')) AND (COALESCE(_filters->>'marketing','all')='all' OR e.email_marketing=(_filters->>'marketing'='in')) AND (_filters->>'activity'='all' OR (_filters->>'activity'='active' AND e.sign_ins>0) OR (_filters->>'activity'='returning' AND e.active_days>=2) OR (_filters->>'activity'='dormant' AND e.dormant IS TRUE) OR (_filters->>'activity'='never' AND e.last_sign_in IS NULL AND e.capture_complete))) SELECT to_jsonb(f) FROM filtered f WHERE jsonb_array_length(COALESCE(_filters->'people','[]'::jsonb))=0 OR f.person_id IN (SELECT jsonb_array_elements_text(_filters->'people'));
$function$;

CREATE OR REPLACE FUNCTION public.reports_history_snapshot(_from date, _to date, _filters jsonb, _as_of timestamp with time zone DEFAULT now())
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE result jsonb; BEGIN
IF _from IS NULL OR _to IS NULL OR _from>_to OR _as_of IS NULL OR _filters->>'accounts' NOT IN ('real','test','all') THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: Choose valid report filters.'; END IF;
WITH roster AS MATERIALIZED (SELECT r FROM public.reports_people_rows(_from,_to,_filters,_as_of) r),
agency_scope AS MATERIALIZED (SELECT a.* FROM public.agencies a WHERE a.created_at<=_as_of AND (_filters->>'accounts'='all' OR a.is_test=(_filters->>'accounts'='test')) AND (jsonb_array_length(COALESCE(_filters->'agencies','[]'))=0 OR a.id::text IN (SELECT jsonb_array_elements_text(_filters->'agencies'))) AND (COALESCE(_filters->>'status','any')='any' OR (_filters->>'status'='paused' AND a.paused_at IS NOT NULL) OR (_filters->>'status'='suspended' AND a.status='suspended' AND a.paused_at IS NULL) OR (_filters->>'status'='active' AND a.status<>'suspended' AND a.paused_at IS NULL)) AND (COALESCE(_filters->>'joined','')='' OR to_char(a.created_at AT TIME ZONE 'Africa/Johannesburg','YYYY-MM')=_filters->>'joined') AND (COALESCE(_filters->>'account_type','all') IN ('all','agency_staff'))),
invites AS MATERIALIZED (
 SELECT i.id::text id,i.email,i.agency_id,i.created_at,CASE WHEN i.status<>'draft' THEN COALESCE(i.first_sent_at,i.email_sent_at,i.last_sent_at) END first_sent_at,i.accepted_at,i.expires_at,i.status::text status,i.source,'agency_staff'::text typ,CASE WHEN i.kind='agency_onboarding' THEN 'agency' ELSE 'staff' END kind FROM public.agency_invitations i
 UNION ALL SELECT i.id::text,i.email,NULL::uuid,i.created_at,CASE WHEN i.status<>'draft' THEN COALESCE(i.first_sent_at,i.email_sent_at,i.last_sent_at) END first_sent_at,i.accepted_at,i.expires_at,i.status::text,i.source,'talent','talent' FROM public.independent_talent_invitations i
 UNION ALL SELECT i.id::text,i.email,i.agency_id,i.created_at,CASE WHEN i.status<>'draft' THEN COALESCE(i.first_sent_at,i.email_sent_at,i.last_sent_at) END first_sent_at,i.accepted_at,i.expires_at,i.status::text,'agency','talent',CASE WHEN p.kind='link_request' THEN 'connection' WHEN p.kind='inert' THEN 'inert' ELSE 'talent' END FROM public.talent_invitations i LEFT JOIN public.talent_invite_private p ON p.invitation_id=i.id),
scoped_invites AS MATERIALIZED (SELECT i.*,COALESCE((SELECT r.r->>'person_id' FROM roster r WHERE lower(btrim(r.r->>'email'))=lower(btrim(i.email)) LIMIT 1),'prospect:'||md5(lower(btrim(i.email)))) person_id FROM invites i WHERE i.created_at<=_as_of AND (COALESCE(_filters->>'method','all')='all' OR public.invitation_method(i.id::uuid)=_filters->>'method') AND (_filters->>'accounts'='all' OR public.invitation_counts_as_test(i.email,i.agency_id)=(_filters->>'accounts'='test')) AND (_filters->>'account_type'='all' OR i.typ=_filters->>'account_type') AND (_filters->>'source'='all' OR i.source=_filters->>'source') AND (jsonb_array_length(COALESCE(_filters->'agencies','[]'))=0 OR i.agency_id::text IN (SELECT jsonb_array_elements_text(_filters->'agencies'))) AND ((COALESCE(_filters->>'joined','')='' AND COALESCE(_filters->>'status','any')='any' AND COALESCE(_filters->>'talent','all')='all' AND COALESCE(_filters->>'search','')='' AND jsonb_array_length(COALESCE(_filters->'people','[]'))=0) OR EXISTS(SELECT 1 FROM roster r WHERE lower(btrim(r.r->>'email'))=lower(btrim(i.email))))),
shares AS MATERIALIZED (SELECT s.*,t.user_id::text person_id,'recipient:'||md5(lower(btrim(s.loved_one_email))) recipient_id FROM public.loved_one_shares s JOIN public.talent_profiles t ON t.id=s.talent_id WHERE s.created_at<=_as_of AND EXISTS(SELECT 1 FROM roster r WHERE r.r->>'person_id'=t.user_id::text OR (r.r->>'person_id'='recipient:'||md5(lower(btrim(s.loved_one_email))) AND (_filters->>'accounts'='all' OR t.is_test=(_filters->>'accounts'='test'))))),
records AS (
 SELECT jsonb_build_object('id',r.r->>'person_id','person_id',r.r->>'person_id','at',r.r->>'registered_at','kind','registration','type',r.r->>'account_type') r FROM roster r WHERE (r.r->>'registered')::boolean
 UNION ALL SELECT jsonb_build_object('id',r.r->>'person_id','person_id',r.r->>'person_id','at',r.r->>'onboarded_at','kind','onboarding','type',r.r->>'account_type') FROM roster r WHERE r.r->>'onboarded_at' IS NOT NULL
 UNION ALL SELECT jsonb_build_object('id',i.id,'person_id',i.person_id,'agency_id',i.agency_id,'at',i.first_sent_at,'created_at',i.created_at,'accepted_at',i.accepted_at,'expires_at',i.expires_at,'kind','invitation','type',i.kind,'source',i.source,'status',CASE WHEN i.status='pending' AND i.expires_at<=_as_of THEN 'expired' ELSE i.status END) FROM scoped_invites i WHERE i.first_sent_at IS NOT NULL AND i.status<>'draft'
 UNION ALL SELECT jsonb_build_object('id',e.id,'person_id',e.actor_id,'at',e.created_at,'kind','sign_in','device',CASE WHEN COALESCE(e.detail->>'device',e.user_agent,'')~*'(mobile|android|iphone|ipad)' THEN 'mobile' WHEN COALESCE(e.detail->>'device',e.user_agent,'')<>'' THEN 'desktop' ELSE 'unknown' END,'new_device',COALESCE((e.detail->>'new_device')::boolean,false)) FROM public.reports_login_history() e WHERE e.created_at<=_as_of AND EXISTS(SELECT 1 FROM roster r WHERE r.r->>'person_id'=e.actor_id::text)
 UNION ALL SELECT jsonb_build_object('id',d.id,'person_id',d.user_id,'at',d.created_at,'kind','document','type',COALESCE(d.mime_type,'Unspecified'),'visibility','private','expires_at',d.expires_at,'validated',d.validated_at IS NOT NULL AND d.quarantine_reason IS NULL,'own',true) FROM public.talent_private_documents d WHERE d.created_at<=_as_of AND EXISTS(SELECT 1 FROM roster r WHERE r.r->>'person_id'=d.user_id::text)
 UNION ALL SELECT jsonb_build_object('id',d.id,'person_id',l.talent_user_id,'agency_id',d.agency_id,'at',d.created_at,'kind','document','type',COALESCE(d.mime_type,'Unspecified'),'visibility','shared','expires_at',d.validity_expires_at,'validated',d.validated_at IS NOT NULL AND d.quarantine_reason IS NULL,'own',d.uploaded_by=l.talent_user_id AND d.copied_from_vault_at IS NULL,'deleted_at',d.deleted_at) FROM public.talent_shared_documents d JOIN public.agency_talent_links l ON l.id=d.talent_link_id WHERE d.created_at<=_as_of AND (EXISTS(SELECT 1 FROM roster r WHERE r.r->>'person_id'=l.talent_user_id::text) OR (_filters->>'account_type' IN ('all','agency_staff') AND d.agency_id IN (SELECT id FROM agency_scope)))
 UNION ALL SELECT jsonb_build_object('id',s.id,'person_id',s.person_id,'recipient_id',s.recipient_id,'at',s.created_at,'kind','contact_share','expires_at',s.expires_at,'status',CASE WHEN s.revoked_at IS NOT NULL THEN 'revoked' WHEN s.expires_at<=_as_of THEN 'expired' ELSE 'active' END) FROM shares s
 UNION ALL SELECT jsonb_build_object('id',e.id,'person_id',s.recipient_id,'at',e.created_at,'kind',CASE WHEN e.event='successful_code' THEN 'contact_visit' ELSE 'contact_document' END,'type',e.event) FROM public.loved_one_share_access_events e JOIN shares s ON s.id=e.share_id WHERE e.created_at<=_as_of AND e.event IN ('successful_code','document_viewed','document_downloaded','view','download','document_opened')
 UNION ALL SELECT jsonb_build_object('id',l.id,'person_id',l.talent_user_id,'agency_id',l.agency_id,'at',l.created_at,'kind','agency_link','status',l.status,'ended_at',l.ended_at) FROM public.agency_talent_links l WHERE l.created_at<=_as_of AND (EXISTS(SELECT 1 FROM roster r WHERE r.r->>'person_id'=l.talent_user_id::text) OR l.agency_id IN (SELECT id FROM agency_scope))
 UNION ALL SELECT jsonb_build_object('id',d.id,'agency_id',d.agency_id,'person_id',l.talent_user_id,'at',d.issued_at,'kind',d.kind,'status',d.status,'value',d.total_cents,'currency',d.currency) FROM public.agency_billing_docs d LEFT JOIN public.agency_talent_links l ON l.id=d.talent_link_id WHERE d.agency_id IN (SELECT id FROM agency_scope) AND d.status<>'draft' AND d.issued_at IS NOT NULL AND d.issued_at<=(_as_of AT TIME ZONE 'Africa/Johannesburg')::date
 UNION ALL SELECT jsonb_build_object('id',p.id,'agency_id',p.agency_id,'at',p.paid_on,'kind','payment','value',p.amount_cents,'document_id',p.doc_id,'currency',d.currency) FROM public.agency_invoice_payments p JOIN public.agency_billing_docs d ON d.id=p.doc_id WHERE p.agency_id IN (SELECT id FROM agency_scope) AND p.paid_on<=(_as_of AT TIME ZONE 'Africa/Johannesburg')::date
 UNION ALL SELECT jsonb_build_object('id',a.id,'person_id',a.user_id,'agency_id',a.agency_id,'at',a.accepted_at,'kind','terms','type',a.doc_type,'version',a.version) FROM public.legal_acceptances a WHERE a.accepted_at<=_as_of AND EXISTS(SELECT 1 FROM roster r WHERE r.r->>'person_id'=a.user_id::text)
 UNION ALL SELECT jsonb_build_object('id',a.id,'person_id',a.actor_id,'agency_id',a.agency_id,'at',a.created_at,'kind','agency_activity','type',a.action,'target_type',a.target_type,'target_id',a.target_id) FROM public.agency_audit_log a WHERE a.created_at<=_as_of AND a.agency_id IN (SELECT id FROM agency_scope)
 UNION ALL SELECT jsonb_build_object('id',a.id,'person_id',a.actor_id,'at',a.created_at,'kind','vault_activity','type',a.action) FROM public.talent_audit_log a WHERE a.action<>'login' AND a.created_at<=_as_of AND EXISTS(SELECT 1 FROM roster r WHERE r.r->>'person_id'=a.actor_id::text)
)
SELECT jsonb_build_object('people',COALESCE((SELECT jsonb_agg(r) FROM roster),'[]'), 'agencies',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',a.id,'name',a.name,'created_at',a.created_at,'status',a.status,'is_test',a.is_test)) FROM agency_scope a),'[]'),'records',COALESCE((SELECT jsonb_agg(r) FROM records WHERE r->>'at' IS NOT NULL),'[]'),'launch',(SELECT value FROM public.platform_settings WHERE key='launch'),'contact_started_at',public.sign_in_capture_started_at(),'as_of',LEAST(_as_of,now())) INTO result;
RETURN result; END $function$;
