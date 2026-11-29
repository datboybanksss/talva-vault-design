-- Email centre: automated emails, versioned wording with second-admin approval, pause-all switch.
-- Rollback: DROP FUNCTION public.email_centre_save_version(text,jsonb), public.email_centre_decide(uuid,boolean),
--   public.email_centre_set_paused(boolean), public.email_centre_set_state(text,text);
--   DROP TABLE public.email_centre_versions, public.email_centre_templates, public.email_centre_settings;
CREATE TABLE IF NOT EXISTS public.email_centre_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  paused_all boolean NOT NULL DEFAULT false,
  sending_domain text NOT NULL,
  domain_verified boolean NOT NULL DEFAULT false,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.email_centre_templates (
  key text PRIMARY KEY,
  name text NOT NULL,
  audience text NOT NULL CHECK (audience IN ('talent','agency','everyone')),
  kind text NOT NULL CHECK (kind IN ('welcome','nudge')),
  message_type text NOT NULL CHECK (message_type IN ('service','marketing')),
  state text NOT NULL CHECK (state IN ('live','draft','paused')),
  locked_reason text,
  rules jsonb NOT NULL,
  live_version_id uuid,
  sort integer NOT NULL
);
CREATE TABLE IF NOT EXISTS public.email_centre_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_key text NOT NULL REFERENCES public.email_centre_templates(key),
  version integer NOT NULL,
  content jsonb NOT NULL,
  status text NOT NULL CHECK (status IN ('pending','live','superseded','rejected')),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_by uuid,
  decided_at timestamptz,
  UNIQUE (template_key, version)
);
CREATE INDEX IF NOT EXISTS email_centre_versions_template_idx ON public.email_centre_versions (template_key, version DESC);
GRANT SELECT ON public.email_centre_settings, public.email_centre_templates, public.email_centre_versions TO authenticated;
GRANT ALL ON public.email_centre_settings, public.email_centre_templates, public.email_centre_versions TO service_role;
ALTER TABLE public.email_centre_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_centre_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_centre_versions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Email centre settings readable with Reports access" ON public.email_centre_settings;
CREATE POLICY "Email centre settings readable with Reports access" ON public.email_centre_settings FOR SELECT TO authenticated USING (public.reports_can('view_reports'));
DROP POLICY IF EXISTS "Email centre emails readable with Reports access" ON public.email_centre_templates;
CREATE POLICY "Email centre emails readable with Reports access" ON public.email_centre_templates FOR SELECT TO authenticated USING (public.reports_can('view_reports'));
DROP POLICY IF EXISTS "Email centre versions readable with Reports access" ON public.email_centre_versions;
CREATE POLICY "Email centre versions readable with Reports access" ON public.email_centre_versions FOR SELECT TO authenticated USING (public.reports_can('view_reports'));

INSERT INTO public.email_centre_settings(id,sending_domain,domain_verified) VALUES(true,'notify.talvault.com',false) ON CONFLICT (id) DO NOTHING;

WITH seed AS (
 SELECT * FROM jsonb_to_recordset($seed$[
 {"key":"welcome_talent","name":"Welcome (talent)","audience":"talent","kind":"welcome","message_type":"service","state":"live","sort":1,
  "rules":{"who":"Talent who register","when":"Straight after registering","repeats":"Once","stops":"Does not repeat","button_target":"Talent Private Vault"},
  "content":{"subject":"You're in. Let's get the paperwork off your mind","preview":"Your private vault is ready.","eyebrow":"Welcome","headline":"Paperwork sorted. Spotlight on you.",
   "body":"Hi {{first_name}},\n\nWelcome to TalVault. Your vault is ready, and it is yours alone: a private place for the contracts, certificates and paperwork that tend to go missing five minutes before a casting.\n\nStart by opening your vault and having a look around. It takes less time than a costume change.",
   "button_text":"Open my vault","privacy_note":"Everything you upload stays private until you choose to share it.",
   "goodbye":["Digging through old emails for one document","Resending the same files again and again","Finding out something expired after the deadline"],
   "hello":["One private home for your paperwork","Folders arranged the way you work","Reminders before anything expires"],
   "benefits":[{"title":"Private by default","text":"Only you can see your vault until you choose to share."},{"title":"Organised your way","text":"Folders that match how your career actually runs."},{"title":"Always up to date","text":"Reminders before documents expire, so nothing catches you out."}]}},
 {"key":"first_document","name":"Start organising your documents","audience":"talent","kind":"nudge","message_type":"service","state":"live","sort":2,
  "rules":{"who":"Talent with no documents","when":"2 days after registering","repeats":"Every 7 days, up to 3 times","stops":"First document uploaded","button_target":"Private Vault with the upload panel open"},
  "content":{"subject":"Your vault's ready for its first headliner","preview":"Add one document and it is there whenever you need it.","eyebrow":"Your vault","headline":"One document in. Zero digging later.",
   "body":"Hi {{first_name}},\n\nYour vault is set up and waiting for its opening act. Add one document today, such as a certificate, a contract or your proof of banking, and it will be there whenever someone asks for it.\n\nIt takes about a minute.",
   "button_text":"Add my first document","privacy_note":"Everything you upload stays private until you choose to share it."}},
 {"key":"next_document","name":"Add your next document","audience":"talent","kind":"nudge","message_type":"service","state":"live","sort":3,
  "rules":{"who":"Talent with 1 document","when":"7 days after the first upload","repeats":"Once","stops":"Second document uploaded","button_target":"Private Vault with the upload panel open"},
  "content":{"subject":"One down. What else do agents keep asking you for?","preview":"Your first document is in. Add the next one.","eyebrow":"Next step","headline":"One down. Let's finish the set.",
   "body":"Hi {{first_name}},\n\nYour first document is safely in your vault. Nicely done. Most people find the second one is the document they are asked for most often, so it is worth adding next.\n\nAdd it now and save yourself the search later.",
   "button_text":"Add another document","privacy_note":"Everything you upload stays private until you choose to share it."}},
 {"key":"share_with_agency","name":"Share with your agency","audience":"talent","kind":"nudge","message_type":"service","state":"draft","sort":4,
  "rules":{"who":"Agency-linked talent with nothing shared","when":"5 days after the first upload","repeats":"Once","stops":"First document shared","button_target":"Shared folder with that agency"},
  "content":{"subject":"Make your agent's life easier (and yours)","preview":"Share a document once and stop resending it.","eyebrow":"Sharing","headline":"Share once. Stop resending.",
   "body":"Hi {{first_name}},\n\nYou are connected to {{agency_name}} on TalVault. Sharing a document with them once means they always have the current version, and you stop getting the \"could you send that again?\" messages.\n\nYou choose exactly what to share, and you can stop sharing at any time.",
   "button_text":"Open my shared folder","privacy_note":"Everything you upload stays private until you choose to share it."}},
 {"key":"welcome_agency","name":"Welcome (agencies)","audience":"agency","kind":"welcome","message_type":"service","state":"live","sort":5,
  "rules":{"who":"Agency staff who register","when":"Straight after registering","repeats":"Once","stops":"Does not repeat","button_target":"Agency dashboard"},
  "content":{"subject":"Welcome to TalVault, {{agency_name}}","preview":"Your workspace is ready.","eyebrow":"Welcome","headline":"Your roster, organised. Your admin, simplified.",
   "body":"Hi {{first_name}},\n\nWelcome to TalVault, and to the new workspace for {{agency_name}}. It brings your talent's documents, your requests and your quotes and invoices into one place, so less of your day goes on chasing paperwork.\n\nOpen your workspace to get started.",
   "button_text":"Open my workspace","privacy_note":"",
   "goodbye":["Chasing talent for the same documents","Expired paperwork discovered on the day","Quotes and invoices in scattered files"],
   "hello":["Every talent's documents in one place","Reminders before anything expires","Quotes that become invoices in a click"],
   "benefits":[{"title":"Your talent, together","text":"One view of everyone you represent and what they have shared."},{"title":"Quotes to invoices","text":"Create a quote, then turn it into an invoice when the job is confirmed."},{"title":"Rules that protect you","text":"Retention and access rules keep records safe and in order."}]}},
 {"key":"invite_first_talent","name":"Invite your first talent","audience":"agency","kind":"nudge","message_type":"service","state":"live","sort":6,
  "rules":{"who":"Agencies with no talent invited","when":"2 days after registering","repeats":"Every 7 days, up to 3 times","stops":"First talent invited","button_target":"Invite-talent form open"},
  "content":{"subject":"Your roster's looking a little quiet","preview":"Invite your first talent in under a minute.","eyebrow":"Your roster","headline":"Great agencies start with great talent.",
   "body":"Hi {{first_name}},\n\nThe workspace for {{agency_name}} is ready, but the roster is still empty. Invite your first talent and they can start sharing the documents you need, without the email chase.\n\nIt takes a name and an email address.",
   "button_text":"Invite a talent","privacy_note":""}},
 {"key":"we_miss_you","name":"We miss you","audience":"everyone","kind":"nudge","message_type":"marketing","state":"paused","sort":7,
  "locked_reason":"Paused until a dedicated email service with opt-in records is connected. It is never sent through the built-in service.",
  "rules":{"who":"People with no sign-in for 30 days","when":"Day 30","repeats":"Every 30 days, up to 2 times","stops":"The person signs in","button_target":"Sign-in, then their own dashboard"},
  "content":{"subject":"Your documents haven't gone anywhere","preview":"Everything is where you left it.","eyebrow":"Your account","headline":"Still safe. Still sorted. Still yours.",
   "body":"Hi {{first_name}},\n\nIt has been a little while since you signed in. Nothing has moved: your documents are exactly where you left them, private and in order.\n\nSign in when you are ready, and pick up where you left off.",
   "button_text":"Sign in to TalVault","privacy_note":""}},
 {"key":"keep_discount","name":"Keep your launch discount","audience":"everyone","kind":"nudge","message_type":"service","state":"live","sort":8,
  "rules":{"who":"Launch-event members","when":"30 and 7 days before the keep-by date","repeats":"Twice","stops":"The person signs in","button_target":"Sign-in, then their dashboard (signing in moves the keep-by date on)"},
  "content":{"subject":"Don't let your founding discount slip away","preview":"One sign-in keeps your 20% off.","eyebrow":"Launch discount","headline":"Sign in. Keep your 20%.",
   "body":"Hi {{first_name}},\n\nAs a launch-event member you have 20% off TalVault for life. To keep it, you only need to sign in once before {{keep_by_date}}.\n\nThat is all it takes: one sign-in, and the date moves on another six months.",
   "button_text":"Sign in and keep my discount","privacy_note":""}},
 {"key":"documents_expiring","name":"Your documents are expiring","audience":"talent","kind":"nudge","message_type":"service","state":"live","sort":9,
  "rules":{"who":"Talent with a document expiring","when":"30 days before expiry","repeats":"Once per document","stops":"A new version is uploaded","button_target":"That document, ready to upload a new version"},
  "content":{"subject":"Heads up: your {{document_name}} expires on {{expiry_date}}","preview":"Upload the new version before it expires.","eyebrow":"Reminder","headline":"Renew it now. Relax later.",
   "body":"Hi {{first_name}},\n\nYour {{document_name}} expires on {{expiry_date}}. Upload the new version now and it will be ready the next time someone asks for it.\n\nA minute today saves a scramble on the day.",
   "button_text":"Update this document","privacy_note":"Everything you upload stays private until you choose to share it."}}
 ]$seed$::jsonb) AS x(key text,name text,audience text,kind text,message_type text,state text,sort int,locked_reason text,rules jsonb,content jsonb)),
added AS (
 INSERT INTO public.email_centre_templates(key,name,audience,kind,message_type,state,locked_reason,rules,sort)
 SELECT key,name,audience,kind,message_type,state,locked_reason,rules,sort FROM seed ON CONFLICT (key) DO NOTHING RETURNING key),
versions AS (
 INSERT INTO public.email_centre_versions(template_key,version,content,status)
 SELECT s.key,1,s.content,'live' FROM seed s JOIN added a ON a.key=s.key RETURNING id,template_key)
UPDATE public.email_centre_templates t SET live_version_id=v.id FROM versions v WHERE v.template_key=t.key;

CREATE OR REPLACE FUNCTION public.email_centre_save_version(_key text, _content jsonb)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE new_id uuid; n integer; label text;
BEGIN
 IF NOT public.reports_can('send_messages') THEN RAISE EXCEPTION 'REPORT_ACCESS_DENIED: Only Reports Owners and Operations administrators can edit emails.' USING ERRCODE='42501'; END IF;
 SELECT name INTO label FROM public.email_centre_templates WHERE key=_key;
 IF label IS NULL THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: Choose an email.'; END IF;
 IF btrim(COALESCE(_content->>'subject',''))='' OR btrim(COALESCE(_content->>'headline',''))='' OR btrim(COALESCE(_content->>'body',''))='' OR btrim(COALESCE(_content->>'button_text',''))='' OR length(_content::text)>20000 THEN
  RAISE EXCEPTION 'REPORT_FILTER_INVALID: The subject, headline, message and button text are all needed.';
 END IF;
 SELECT COALESCE(max(version),0)+1 INTO n FROM public.email_centre_versions WHERE template_key=_key;
 INSERT INTO public.email_centre_versions(template_key,version,content,status,created_by) VALUES(_key,n,_content,'pending',auth.uid()) RETURNING id INTO new_id;
 INSERT INTO public.admin_audit_log(actor_id,actor_email,action,target_type,target_id,target_label,detail)
 VALUES(auth.uid(),(SELECT email FROM public.profiles WHERE id=auth.uid()),'save_email_version','email_centre_email',_key,label,jsonb_build_object('version',n,'status','Waiting for a second administrator'));
 RETURN new_id;
END $function$;
REVOKE ALL ON FUNCTION public.email_centre_save_version(text,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.email_centre_save_version(text,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.email_centre_decide(_version uuid, _approve boolean)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE v public.email_centre_versions%ROWTYPE; label text;
BEGIN
 IF NOT public.reports_can('approve_large_sends') THEN RAISE EXCEPTION 'REPORT_ACCESS_DENIED: Only Reports Owners and Operations administrators can approve emails.' USING ERRCODE='42501'; END IF;
 SELECT * INTO v FROM public.email_centre_versions WHERE id=_version FOR UPDATE;
 IF v.id IS NULL OR v.status<>'pending' THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: This version is no longer waiting for approval.'; END IF;
 IF _approve AND v.created_by=auth.uid() THEN RAISE EXCEPTION 'REPORT_ACCESS_DENIED: A second administrator must approve this change. You cannot approve your own.' USING ERRCODE='42501'; END IF;
 SELECT name INTO label FROM public.email_centre_templates WHERE key=v.template_key;
 IF _approve THEN
  UPDATE public.email_centre_versions SET status='superseded' WHERE template_key=v.template_key AND status='live';
  UPDATE public.email_centre_versions SET status='live',decided_by=auth.uid(),decided_at=now() WHERE id=_version;
  UPDATE public.email_centre_templates SET live_version_id=_version WHERE key=v.template_key;
 ELSE
  UPDATE public.email_centre_versions SET status='rejected',decided_by=auth.uid(),decided_at=now() WHERE id=_version;
 END IF;
 INSERT INTO public.admin_audit_log(actor_id,actor_email,action,target_type,target_id,target_label,detail)
 VALUES(auth.uid(),(SELECT email FROM public.profiles WHERE id=auth.uid()),CASE WHEN _approve THEN 'approve_email_version' ELSE 'reject_email_version' END,'email_centre_email',v.template_key,label,jsonb_build_object('version',v.version,'written_by',v.created_by));
END $function$;
REVOKE ALL ON FUNCTION public.email_centre_decide(uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.email_centre_decide(uuid,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.email_centre_set_paused(_paused boolean)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE previous boolean;
BEGIN
 IF NOT public.reports_can('send_messages') THEN RAISE EXCEPTION 'REPORT_ACCESS_DENIED: Only Reports Owners and Operations administrators can pause automated emails.' USING ERRCODE='42501'; END IF;
 SELECT paused_all INTO previous FROM public.email_centre_settings;
 IF previous IS NOT DISTINCT FROM _paused THEN RETURN; END IF;
 UPDATE public.email_centre_settings SET paused_all=COALESCE(_paused,false),updated_by=auth.uid(),updated_at=now() WHERE id;
 INSERT INTO public.admin_audit_log(actor_id,actor_email,action,target_type,target_id,target_label,detail)
 VALUES(auth.uid(),(SELECT email FROM public.profiles WHERE id=auth.uid()),'pause_automated_emails','email_centre','all','All automated emails',jsonb_build_object('previous',previous,'paused',_paused));
END $function$;
REVOKE ALL ON FUNCTION public.email_centre_set_paused(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.email_centre_set_paused(boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.email_centre_set_state(_key text, _state text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE t public.email_centre_templates%ROWTYPE;
BEGIN
 IF NOT public.reports_can('send_messages') THEN RAISE EXCEPTION 'REPORT_ACCESS_DENIED: Only Reports Owners and Operations administrators can switch emails on or off.' USING ERRCODE='42501'; END IF;
 SELECT * INTO t FROM public.email_centre_templates WHERE key=_key;
 IF t.key IS NULL OR _state NOT IN ('live','draft','paused') THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: Choose an email and a valid status.'; END IF;
 IF t.locked_reason IS NOT NULL AND _state='live' THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: This email stays paused until a dedicated email service with opt-in records is connected.'; END IF;
 IF t.state=_state THEN RETURN; END IF;
 UPDATE public.email_centre_templates SET state=_state WHERE key=_key;
 INSERT INTO public.admin_audit_log(actor_id,actor_email,action,target_type,target_id,target_label,detail)
 VALUES(auth.uid(),(SELECT email FROM public.profiles WHERE id=auth.uid()),'set_email_status','email_centre_email',_key,t.name,jsonb_build_object('previous',t.state,'status',_state));
END $function$;
REVOKE ALL ON FUNCTION public.email_centre_set_state(text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.email_centre_set_state(text,text) TO authenticated;
-- The rows above are inserted in the same statement, so the live wording is linked afterwards.
UPDATE public.email_centre_templates t SET live_version_id = v.id FROM public.email_centre_versions v WHERE v.template_key = t.key AND v.status = 'live' AND t.live_version_id IS NULL;
