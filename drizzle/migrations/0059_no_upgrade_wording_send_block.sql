-- Guarded copy of the drizzle migration no_upgrade_wording_send_block: every statement is CREATE OR REPLACE / REVOKE / GRANT, so re-running is a no-op.
-- Product owner decisions, 18 Dec 2026.
-- Rollback: restore public.plan_after_link_end() from migration 0049_plan_leaving_agency and public.talent_billing_send_check(uuid)
--   from 0054_talent_quotes_invoices, then DROP FUNCTION public.talent_billing_send_block(uuid);

-- 1. No upgrade wording: the uploads-paused bell notice and its held email say what the person can do, nothing more.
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
  'Your vault holds '||used||' and your plan allows '||allowed||'. Nothing has been removed and every document can still be viewed and downloaded. To upload again, remove documents you no longer need until your vault is under the allowance.',
  'amber','account',NULL)
 ON CONFLICT (user_id,dedupe_key) DO NOTHING;
 INSERT INTO public.email_centre_messages(created_by,template_key,message_type,content,recipients,counts,status,source)
 VALUES(COALESCE(auth.uid(),NEW.talent_user_id),NULL,'service',
  jsonb_build_object('subject','New uploads to your TalVault are paused','preview','Your documents are safe. Here is how to upload again.','eyebrow','Your plan',
   'headline','New uploads are paused',
   'body','Hi {{first_name}},'||E'\n\n'||'Your link with your agency has ended, so your account is now on the Free plan. Your vault holds '||used||' and the Free plan allows '||allowed||'.'||E'\n\n'||'Nothing has been removed. Every document can still be viewed and downloaded, and the shares you already started keep working.'||E'\n\n'||'To upload again, remove documents you no longer need until you are under '||allowed||'.',
   'button_text','Open my vault','privacy_note','','goodbye','[]'::jsonb,'hello','[]'::jsonb,'benefits','[]'::jsonb),
  jsonb_build_array(NEW.talent_user_id::text),
  jsonb_build_object('selected',1,'included',1,'no_account',0,'opted_out',0,'not_opted_in',0),'held','storage_notice');
 RETURN NEW;
END $function$;
REVOKE ALL ON FUNCTION public.plan_after_link_end() FROM PUBLIC, anon, authenticated;

-- 2. Quotes & invoices: one read-only answer to "would sending this document be refused, and in what words?".
--    The screen asks it to dim Send and Mark as sent; the send check below uses the same answer. A document already
--    counted is never blocked (a resend). The trigger talent_billing_send_guard stays the final guard.
CREATE OR REPLACE FUNCTION public.talent_billing_send_block(_doc uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog','public' AS $$
DECLARE d record; r record; lim int; used int;
BEGIN
 SELECT b.id,b.kind::text kind,b.user_id INTO d FROM public.talent_billing_docs b WHERE b.id=_doc AND b.user_id=auth.uid();
 IF d.id IS NULL THEN RETURN NULL; END IF;
 IF EXISTS(SELECT 1 FROM public.plan_usage_events e WHERE e.user_id=d.user_id AND e.kind=d.kind||'_sent' AND e.ref=d.id::text) THEN RETURN NULL; END IF;
 SELECT * INTO r FROM public.plan_billing_rows(now(),d.user_id);
 IF r.user_id IS NULL THEN RETURN NULL; END IF;
 IF d.kind='quote' THEN lim:=r.quotes_limit; used:=r.quotes_used; ELSE lim:=r.invoices_limit; used:=r.invoices_used; END IF;
 IF lim IS NOT NULL AND used>=lim THEN RETURN public.talent_billing_limit_text(d.kind,lim,r.cycle_end); END IF;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.talent_billing_send_block(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.talent_billing_send_block(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.talent_billing_send_check(_doc uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog','public' AS $$
DECLARE d record; refusal text;
BEGIN
 SELECT b.id,b.kind::text kind,b.user_id INTO d FROM public.talent_billing_docs b WHERE b.id=_doc AND b.user_id=auth.uid();
 IF d.id IS NULL THEN RETURN jsonb_build_object('allowed',false,'message','That quote or invoice could not be found.'); END IF;
 refusal := public.talent_billing_send_block(_doc);
 IF refusal IS NOT NULL THEN
  PERFORM public.plan_note_limit(d.user_id,'limit_'||d.kind||'s');
  RETURN jsonb_build_object('allowed',false,'message',refusal);
 END IF;
 RETURN jsonb_build_object('allowed',true,'counted',
  EXISTS(SELECT 1 FROM public.plan_usage_events e WHERE e.user_id=d.user_id AND e.kind=d.kind||'_sent' AND e.ref=d.id::text));
END $$;
REVOKE ALL ON FUNCTION public.talent_billing_send_check(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.talent_billing_send_check(uuid) TO authenticated, service_role;
