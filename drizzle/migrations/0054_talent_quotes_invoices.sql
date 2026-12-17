-- Guarded copy of drizzle/migrations/0054_talent_quotes_invoices: every statement is CREATE ... IF NOT EXISTS / CREATE OR REPLACE / DROP IF EXISTS, so re-running is a no-op.
-- Rollback: DROP TABLE public.talent_invoice_payments, public.talent_billing_doc_lines, public.talent_billing_docs, public.talent_clients,
--   public.talent_billing_counters, public.talent_billing_settings (this deletes talent quotes, invoices and clients: export them first);
--   DROP FUNCTION public.my_billing_plan(), public.talent_billing_send_check(uuid), public.talent_mint_billing_doc_number(text), public.plan_billing_rows(timestamptz,uuid),
--   public.talent_billing_access(uuid), public.talent_billing_branding(uuid), public.talent_billing_limit_text(text,integer,timestamptz) and the talent_billing_* trigger functions;
--   restore plan_usage_events_kind_check without quote_sent / invoice_sent / limit_quotes / limit_invoices; cancel the plan_allowance_versions row noted
--   'Quotes and invoices for independent talent'; restore plan_allowances_schedule, sweep_overdue_invoices, reports_allowance_history and reports_people_rows from migration 0053 and earlier;
--   drop the four "Talent ... own branding" policies on storage.objects.
-- Quotes and invoices for independent talent (decision of 17 Dec 2026). Agency quotes and invoices are untouched and stay separate.

-- 1. Tables ---------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.talent_billing_settings (
 user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
 is_vat_registered boolean NOT NULL DEFAULT false,
 vat_number text,
 default_vat_rate_bp integer NOT NULL DEFAULT 0 CHECK (default_vat_rate_bp BETWEEN 0 AND 10000),
 default_quote_acceptance_days integer NOT NULL DEFAULT 14 CHECK (default_quote_acceptance_days BETWEEN 1 AND 365),
 default_invoice_payment_days integer NOT NULL DEFAULT 30 CHECK (default_invoice_payment_days BETWEEN 1 AND 365),
 bank_name text, bank_account_holder text, bank_account_number text, bank_branch_code text, payment_instructions text,
 logo_path text,
 accent_color text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.talent_clients (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 name text NOT NULL,
 trading_name text, client_type text, contact_person text, contact_title text,
 emails text[] NOT NULL DEFAULT '{}',
 phone text, address text, address_suburb text, city text, province text, postal_code text,
 country text DEFAULT 'South Africa',
 vat_number text, company_registration_number text, payment_terms_days integer, notes text,
 archived_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS talent_clients_user_idx ON public.talent_clients (user_id, name);
CREATE TABLE IF NOT EXISTS public.talent_billing_docs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 kind public.doc_kind NOT NULL,
 number text NOT NULL,
 client_id uuid REFERENCES public.talent_clients(id) ON DELETE SET NULL,
 client_name text, recipient_contact_person text, recipient_address text, recipient_vat_number text, recipient_email text,
 recipient_emails text[] NOT NULL DEFAULT '{}',
 client_snapshot jsonb, client_snapshot_at timestamptz,
 description text,
 issued_at date NOT NULL DEFAULT CURRENT_DATE,
 due_date date,
 currency text NOT NULL DEFAULT 'ZAR',
 subtotal_cents bigint NOT NULL DEFAULT 0, vat_cents bigint NOT NULL DEFAULT 0, vat_rate_bp integer NOT NULL DEFAULT 0, total_cents bigint NOT NULL DEFAULT 0,
 is_vat_invoice boolean NOT NULL DEFAULT false,
 status public.doc_status NOT NULL DEFAULT 'draft',
 notes text,
 allow_partial_payment boolean NOT NULL DEFAULT false,
 acceptance_window_days integer, payment_terms_days integer,
 sent_at timestamptz, accepted_at timestamptz, paid_at timestamptz,
 last_sent_to text[],
 converted_from_quote_id uuid REFERENCES public.talent_billing_docs(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS talent_billing_docs_user_issued_idx ON public.talent_billing_docs (user_id, issued_at DESC);
CREATE INDEX IF NOT EXISTS talent_billing_docs_client_idx ON public.talent_billing_docs (client_id);
CREATE INDEX IF NOT EXISTS talent_billing_docs_converted_idx ON public.talent_billing_docs (converted_from_quote_id);
-- Invoice numbers are unique per talent, ignoring case and surrounding spaces (the agency rule).
CREATE UNIQUE INDEX IF NOT EXISTS talent_billing_docs_invoice_number_unique ON public.talent_billing_docs (user_id, lower(btrim(number))) WHERE kind = 'invoice';
CREATE TABLE IF NOT EXISTS public.talent_billing_doc_lines (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 doc_id uuid NOT NULL REFERENCES public.talent_billing_docs(id) ON DELETE CASCADE,
 description text NOT NULL DEFAULT '',
 quantity numeric NOT NULL DEFAULT 1,
 unit_price_cents bigint NOT NULL DEFAULT 0,
 vat_rate_bp integer NOT NULL DEFAULT 0,
 sort_order integer NOT NULL DEFAULT 0,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS talent_billing_doc_lines_doc_idx ON public.talent_billing_doc_lines (doc_id, sort_order);
CREATE TABLE IF NOT EXISTS public.talent_invoice_payments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 doc_id uuid NOT NULL REFERENCES public.talent_billing_docs(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 amount_cents bigint NOT NULL CHECK (amount_cents > 0),
 paid_on date NOT NULL DEFAULT CURRENT_DATE,
 method text, reference text, notes text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS talent_invoice_payments_doc_idx ON public.talent_invoice_payments (doc_id);
CREATE INDEX IF NOT EXISTS talent_invoice_payments_user_idx ON public.talent_invoice_payments (user_id);
CREATE TABLE IF NOT EXISTS public.talent_billing_counters (
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 kind text NOT NULL, year integer NOT NULL, next_value integer NOT NULL DEFAULT 1,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (user_id, kind, year)
);
GRANT SELECT, INSERT, UPDATE ON public.talent_billing_settings, public.talent_clients TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.talent_billing_docs, public.talent_billing_doc_lines, public.talent_invoice_payments TO authenticated;
GRANT SELECT ON public.talent_billing_counters TO authenticated;
GRANT ALL ON public.talent_billing_settings, public.talent_clients, public.talent_billing_docs, public.talent_billing_doc_lines, public.talent_invoice_payments, public.talent_billing_counters TO service_role;

-- 2. New allowance kinds and values ------------------------------------------------------------------
ALTER TABLE public.plan_usage_events DROP CONSTRAINT IF EXISTS plan_usage_events_kind_check;
ALTER TABLE public.plan_usage_events ADD CONSTRAINT plan_usage_events_kind_check CHECK (kind = ANY (ARRAY['personal_share','ai_document','quote_sent','invoice_sent','limit_personal_shares','limit_ai','limit_storage','limit_size','limit_quotes','limit_invoices']));
-- A new allowance, not a change to an existing one, so it starts today; later changes go through Plan settings with one month's notice.
INSERT INTO public.plan_allowance_versions(effective_from,allowances,note)
SELECT (now() AT TIME ZONE 'Africa/Johannesburg')::date,
 x.a || jsonb_build_object(
  'free',x.a->'free'||'{"quotes_sent":2,"invoices_sent":2,"billing_branding":false}'::jsonb,
  'linked',x.a->'linked'||'{"quotes_sent":2,"invoices_sent":2,"billing_branding":false}'::jsonb,
  'plus',x.a->'plus'||'{"quotes_sent":null,"invoices_sent":null,"billing_branding":true}'::jsonb),
 'Quotes and invoices for independent talent (17 Dec 2026): new allowance'
FROM (SELECT public.plan_allowances_at(now()) a) x
WHERE x.a IS NOT NULL AND NOT (x.a->'free' ? 'quotes_sent');

-- 3. Plan resolution for quotes and invoices (plan and cycle come from plan_allowance_rows) ------------
CREATE OR REPLACE FUNCTION public.plan_billing_rows(_as_of timestamptz DEFAULT now(), _only uuid DEFAULT NULL)
RETURNS TABLE(user_id uuid, plan text, cycle_start timestamptz, cycle_end timestamptz, quotes_used integer, quotes_limit integer, invoices_used integer, invoices_limit integer, branding boolean, near text[], at_limit text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog','public' AS $$
WITH cfg AS (SELECT public.plan_allowances_at(_as_of) a),
r AS (SELECT p.user_id,p.plan,p.cycle_start,p.cycle_end FROM public.plan_allowance_rows(_as_of,_only) p),
u AS (
 SELECT r.*,
  (SELECT count(*)::int FROM public.plan_usage_events e WHERE e.user_id=r.user_id AND e.kind='quote_sent' AND e.occurred_at>=r.cycle_start AND e.occurred_at<r.cycle_end AND e.occurred_at<=_as_of) quotes_used,
  (SELECT count(*)::int FROM public.plan_usage_events e WHERE e.user_id=r.user_id AND e.kind='invoice_sent' AND e.occurred_at>=r.cycle_start AND e.occurred_at<r.cycle_end AND e.occurred_at<=_as_of) invoices_used,
  (c.a->r.plan->>'quotes_sent')::int quotes_limit,
  (c.a->r.plan->>'invoices_sent')::int invoices_limit,
  COALESCE((c.a->r.plan->>'billing_branding')::boolean,false) branding
 FROM r CROSS JOIN cfg c)
SELECT u.user_id,u.plan,u.cycle_start,u.cycle_end,u.quotes_used,u.quotes_limit,u.invoices_used,u.invoices_limit,u.branding,
 ARRAY(SELECT x.k FROM (VALUES ('quotes',u.quotes_used,u.quotes_limit),('invoices',u.invoices_used,u.invoices_limit)) x(k,used,lim) WHERE x.lim IS NOT NULL AND x.lim>0 AND x.used*5>=x.lim*4 AND x.used<x.lim),
 ARRAY(SELECT x.k FROM (VALUES ('quotes',u.quotes_used,u.quotes_limit),('invoices',u.invoices_used,u.invoices_limit)) x(k,used,lim) WHERE x.lim IS NOT NULL AND x.lim>0 AND x.used>=x.lim)
FROM u
$$;
REVOKE ALL ON FUNCTION public.plan_billing_rows(timestamptz,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.plan_billing_rows(timestamptz,uuid) TO service_role;

-- The one wording for a refused send.
CREATE OR REPLACE FUNCTION public.talent_billing_limit_text(_kind text, _limit integer, _cycle_end timestamptz)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'pg_catalog','public' AS $$
 SELECT CASE WHEN _limit = 0 THEN 'Sending ' || _kind || 's is not included in your plan.'
  ELSE 'You''ve sent your ' || _limit || ' ' || _kind || CASE WHEN _limit = 1 THEN '' ELSE 's' END || ' for this cycle. Your allowance resets on '
   || to_char(_cycle_end AT TIME ZONE 'Africa/Johannesburg','FMDD Mon YYYY') || '.' END
$$;

-- Who has Quotes & invoices: a talent with no agency, or one who already started using it (kept after linking).
CREATE OR REPLACE FUNCTION public.talent_billing_access(_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog','public' AS $$
 SELECT (auth.uid() IS NULL OR _user = auth.uid())
  AND EXISTS(SELECT 1 FROM public.talent_profiles t WHERE t.user_id=_user AND t.deleted_at IS NULL)
  AND (EXISTS(SELECT 1 FROM public.talent_billing_settings s WHERE s.user_id=_user)
   OR NOT EXISTS(SELECT 1 FROM public.agency_talent_links l WHERE l.talent_user_id=_user AND l.status='active' AND l.ended_at IS NULL))
$$;
CREATE OR REPLACE FUNCTION public.talent_billing_branding(_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog','public' AS $$
 SELECT (auth.uid() IS NULL OR _user = auth.uid()) AND COALESCE((SELECT r.branding FROM public.plan_billing_rows(now(),_user) r),false)
$$;
REVOKE ALL ON FUNCTION public.talent_billing_access(uuid), public.talent_billing_branding(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.talent_billing_access(uuid), public.talent_billing_branding(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.my_billing_plan()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog','public' AS $$
 SELECT jsonb_build_object('access',public.talent_billing_access(auth.uid())) || COALESCE((
  SELECT to_jsonb(r) || jsonb_build_object(
   'quotes_message',CASE WHEN r.quotes_limit IS NOT NULL AND r.quotes_used>=r.quotes_limit THEN public.talent_billing_limit_text('quote',r.quotes_limit,r.cycle_end) END,
   'invoices_message',CASE WHEN r.invoices_limit IS NOT NULL AND r.invoices_used>=r.invoices_limit THEN public.talent_billing_limit_text('invoice',r.invoices_limit,r.cycle_end) END)
  FROM public.plan_billing_rows(now(),auth.uid()) r),'{}'::jsonb)
$$;
REVOKE ALL ON FUNCTION public.my_billing_plan() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_billing_plan() TO authenticated, service_role;

-- Asked before a send: allowed, or refused in plain words and recorded as a limit reached. A resend is always allowed.
CREATE OR REPLACE FUNCTION public.talent_billing_send_check(_doc uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog','public' AS $$
DECLARE d record; r record; lim int; used int;
BEGIN
 SELECT b.id,b.kind::text kind,b.user_id INTO d FROM public.talent_billing_docs b WHERE b.id=_doc AND b.user_id=auth.uid();
 IF d.id IS NULL THEN RETURN jsonb_build_object('allowed',false,'message','That quote or invoice could not be found.'); END IF;
 IF EXISTS(SELECT 1 FROM public.plan_usage_events e WHERE e.user_id=d.user_id AND e.kind=d.kind||'_sent' AND e.ref=d.id::text) THEN
  RETURN jsonb_build_object('allowed',true,'counted',true);
 END IF;
 SELECT * INTO r FROM public.plan_billing_rows(now(),d.user_id);
 IF r.user_id IS NULL THEN RETURN jsonb_build_object('allowed',true,'counted',false); END IF;
 IF d.kind='quote' THEN lim:=r.quotes_limit; used:=r.quotes_used; ELSE lim:=r.invoices_limit; used:=r.invoices_used; END IF;
 IF lim IS NOT NULL AND used>=lim THEN
  PERFORM public.plan_note_limit(d.user_id,'limit_'||d.kind||'s');
  RETURN jsonb_build_object('allowed',false,'message',public.talent_billing_limit_text(d.kind,lim,r.cycle_end));
 END IF;
 RETURN jsonb_build_object('allowed',true,'counted',false);
END $$;
REVOKE ALL ON FUNCTION public.talent_billing_send_check(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.talent_billing_send_check(uuid) TO authenticated, service_role;

-- 4. Triggers ------------------------------------------------------------------------------------------
-- The database backstop: the first time a quote or invoice is issued it must fit the allowance, and it is counted once.
CREATE OR REPLACE FUNCTION public.talent_billing_send_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog','public' AS $$
DECLARE r record; lim int; used int;
BEGIN
 IF NEW.status NOT IN ('sent','accepted','partial','paid','overdue') THEN RETURN NEW; END IF;
 IF EXISTS(SELECT 1 FROM public.plan_usage_events e WHERE e.user_id=NEW.user_id AND e.kind=NEW.kind::text||'_sent' AND e.ref=NEW.id::text) THEN RETURN NEW; END IF;
 SELECT * INTO r FROM public.plan_billing_rows(now(),NEW.user_id);
 IF r.user_id IS NULL THEN RETURN NEW; END IF;
 IF NEW.kind='quote' THEN lim:=r.quotes_limit; used:=r.quotes_used; ELSE lim:=r.invoices_limit; used:=r.invoices_used; END IF;
 IF lim IS NOT NULL AND used>=lim THEN
  RAISE EXCEPTION '%', 'PLAN_LIMIT_'||upper(NEW.kind::text)||'S: '||public.talent_billing_limit_text(NEW.kind::text,lim,r.cycle_end) USING ERRCODE='P0001';
 END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.talent_billing_send_count()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog','public' AS $$
DECLARE r record; lim int; used int; fresh int;
BEGIN
 IF NEW.status NOT IN ('sent','accepted','partial','paid','overdue') THEN RETURN NEW; END IF;
 SELECT * INTO r FROM public.plan_billing_rows(now(),NEW.user_id);
 IF r.user_id IS NULL THEN RETURN NEW; END IF;
 INSERT INTO public.plan_usage_events(user_id,kind,ref,plan) VALUES(NEW.user_id,NEW.kind::text||'_sent',NEW.id::text,r.plan) ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS fresh = ROW_COUNT;
 IF fresh = 0 THEN RETURN NEW; END IF;
 IF NEW.kind='quote' THEN lim:=r.quotes_limit; used:=r.quotes_used; ELSE lim:=r.invoices_limit; used:=r.invoices_used; END IF;
 IF lim IS NOT NULL AND used+1>=lim THEN PERFORM public.plan_note_limit(NEW.user_id,'limit_'||NEW.kind::text||'s'); END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.talent_billing_send_guard(), public.talent_billing_send_count() FROM PUBLIC, anon, authenticated;

-- Drafts mirror the saved client; leaving draft needs a client and freezes a copy (the agency rule).
CREATE OR REPLACE FUNCTION public.talent_billing_doc_client_sync()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE c public.talent_clients; was_draft boolean := (TG_OP = 'INSERT') OR (OLD.status = 'draft');
BEGIN
 IF NOT was_draft THEN
  NEW.client_id := OLD.client_id; NEW.client_snapshot := OLD.client_snapshot; NEW.client_snapshot_at := OLD.client_snapshot_at;
  NEW.client_name := OLD.client_name; NEW.recipient_contact_person := OLD.recipient_contact_person; NEW.recipient_address := OLD.recipient_address;
  NEW.recipient_vat_number := OLD.recipient_vat_number; NEW.recipient_email := OLD.recipient_email; NEW.recipient_emails := OLD.recipient_emails;
  RETURN NEW;
 END IF;
 IF NEW.client_id IS NULL THEN
  IF NEW.status <> 'draft' THEN RAISE EXCEPTION 'CLIENT_REQUIRED: choose a client before sending this %.', NEW.kind; END IF;
  RETURN NEW;
 END IF;
 SELECT * INTO c FROM public.talent_clients WHERE id = NEW.client_id AND user_id = NEW.user_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'CLIENT_MISSING: That client could not be found in your client book.'; END IF;
 IF c.archived_at IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.client_id IS DISTINCT FROM OLD.client_id) THEN
  RAISE EXCEPTION 'CLIENT_ARCHIVED: That client has been archived. Restore them first, or choose another client.';
 END IF;
 NEW.client_name := c.name; NEW.recipient_contact_person := c.contact_person;
 NEW.recipient_address := NULLIF(concat_ws(', ', NULLIF(btrim(c.address), ''), NULLIF(btrim(c.address_suburb), ''), NULLIF(btrim(c.city), ''), NULLIF(btrim(c.province), ''), NULLIF(btrim(c.postal_code), ''), NULLIF(btrim(c.country), '')), '');
 NEW.recipient_vat_number := c.vat_number; NEW.recipient_emails := COALESCE(c.emails, '{}'); NEW.recipient_email := c.emails[1];
 IF NEW.status <> 'draft' THEN
  NEW.client_snapshot := jsonb_build_object('name', c.name, 'trading_name', c.trading_name, 'company_registration_number', c.company_registration_number,
   'vat_number', c.vat_number, 'contact_person', c.contact_person, 'emails', to_jsonb(COALESCE(c.emails, '{}')), 'phone', c.phone,
   'address', c.address, 'address_suburb', c.address_suburb, 'city', c.city, 'province', c.province, 'postal_code', c.postal_code, 'country', c.country,
   'payment_terms_days', c.payment_terms_days);
  NEW.client_snapshot_at := now();
 ELSE NEW.client_snapshot := NULL; NEW.client_snapshot_at := NULL; END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.talent_client_refresh_drafts()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
 UPDATE public.talent_billing_docs SET client_id = client_id WHERE client_id = NEW.id AND user_id = NEW.user_id AND status = 'draft';
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.talent_billing_doc_lines_lock()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE st public.doc_status; num text;
BEGIN
 SELECT status, number INTO st, num FROM public.talent_billing_docs WHERE id = COALESCE(NEW.doc_id, OLD.doc_id);
 IF st IS NOT NULL AND st <> 'draft' THEN RAISE EXCEPTION 'BILLING_LOCKED: % has been issued — its line items can no longer be changed.', num; END IF;
 RETURN COALESCE(NEW, OLD);
END $$;
CREATE OR REPLACE FUNCTION public.talent_billing_doc_block_delete_with_payments()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE n int;
BEGIN
 SELECT count(*) INTO n FROM public.talent_invoice_payments WHERE doc_id = OLD.id;
 IF n > 0 THEN RAISE EXCEPTION 'BILLING_HAS_PAYMENTS: % has % recorded payment(s). Remove the payments first, or cancel the invoice instead of deleting it.', OLD.number, n; END IF;
 RETURN OLD;
END $$;
CREATE OR REPLACE FUNCTION public.talent_invoice_payments_sync_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE d record; received bigint; last_paid date; doc uuid := COALESCE(NEW.doc_id, OLD.doc_id);
BEGIN
 SELECT * INTO d FROM public.talent_billing_docs WHERE id = doc;
 IF d.id IS NULL OR d.kind <> 'invoice' OR d.status IN ('draft','cancelled') THEN RETURN COALESCE(NEW, OLD); END IF;
 SELECT COALESCE(SUM(amount_cents), 0), MAX(paid_on) INTO received, last_paid FROM public.talent_invoice_payments WHERE doc_id = doc;
 IF received >= d.total_cents AND d.total_cents > 0 THEN
  UPDATE public.talent_billing_docs SET status = 'paid', paid_at = COALESCE(last_paid::timestamptz, now()) WHERE id = doc;
 ELSE
  UPDATE public.talent_billing_docs SET status = CASE WHEN d.due_date IS NOT NULL AND d.due_date < CURRENT_DATE THEN 'overdue'::public.doc_status WHEN received > 0 THEN 'partial'::public.doc_status ELSE 'sent'::public.doc_status END, paid_at = NULL WHERE id = doc;
 END IF;
 RETURN COALESCE(NEW, OLD);
END $$;
-- A logo or brand colour can only be saved on a plan that includes them.
CREATE OR REPLACE FUNCTION public.talent_billing_branding_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog','public' AS $$
BEGIN
 IF (NEW.logo_path IS NOT NULL AND (TG_OP='INSERT' OR NEW.logo_path IS DISTINCT FROM OLD.logo_path))
  OR (NEW.accent_color IS NOT NULL AND (TG_OP='INSERT' OR NEW.accent_color IS DISTINCT FROM OLD.accent_color)) THEN
  IF NOT COALESCE((SELECT r.branding FROM public.plan_billing_rows(now(),NEW.user_id) r),false) THEN
   RAISE EXCEPTION 'BILLING_BRANDING: Your quotes and invoices use the standard TalVault layout, so a logo or brand colour cannot be saved.' USING ERRCODE='P0001';
  END IF;
  IF NEW.accent_color IS NOT NULL AND NEW.accent_color !~ '^#[0-9a-fA-F]{6}$' THEN
   RAISE EXCEPTION 'BILLING_BRANDING: Choose a valid brand colour.' USING ERRCODE='P0001';
  END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.talent_billing_branding_guard(), public.talent_invoice_payments_sync_status() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.talent_mint_billing_doc_number(_kind text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE y int := EXTRACT(YEAR FROM now())::int; n int; prefix text; candidate text; me uuid := auth.uid();
BEGIN
 IF _kind NOT IN ('quote','invoice') THEN RAISE EXCEPTION 'invalid kind: %', _kind; END IF;
 IF me IS NULL OR NOT public.talent_billing_access(me) OR NOT public.talent_account_writable(me) THEN RAISE EXCEPTION 'forbidden'; END IF;
 prefix := CASE _kind WHEN 'invoice' THEN 'INV' ELSE 'QT' END;
 LOOP
  INSERT INTO public.talent_billing_counters (user_id, kind, year, next_value) VALUES (me, _kind, y, 2)
  ON CONFLICT (user_id, kind, year) DO UPDATE SET next_value = public.talent_billing_counters.next_value + 1, updated_at = now()
  RETURNING next_value - 1 INTO n;
  candidate := prefix || '-' || y::text || '-' || lpad(n::text, greatest(4, length(n::text)), '0');
  IF _kind = 'quote' OR NOT EXISTS (SELECT 1 FROM public.talent_billing_docs WHERE user_id = me AND kind = 'invoice' AND lower(btrim(number)) = lower(btrim(candidate))) THEN
   RETURN candidate;
  END IF;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.talent_mint_billing_doc_number(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.talent_mint_billing_doc_number(text) TO authenticated, service_role;

DROP TRIGGER IF EXISTS talent_billing_settings_touch ON public.talent_billing_settings;
CREATE TRIGGER talent_billing_settings_touch BEFORE UPDATE ON public.talent_billing_settings FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
DROP TRIGGER IF EXISTS talent_billing_branding_guard ON public.talent_billing_settings;
CREATE TRIGGER talent_billing_branding_guard BEFORE INSERT OR UPDATE ON public.talent_billing_settings FOR EACH ROW EXECUTE FUNCTION public.talent_billing_branding_guard();
DROP TRIGGER IF EXISTS talent_clients_touch ON public.talent_clients;
CREATE TRIGGER talent_clients_touch BEFORE UPDATE ON public.talent_clients FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
DROP TRIGGER IF EXISTS talent_client_refresh_drafts ON public.talent_clients;
CREATE TRIGGER talent_client_refresh_drafts AFTER UPDATE ON public.talent_clients FOR EACH ROW EXECUTE FUNCTION public.talent_client_refresh_drafts();
DROP TRIGGER IF EXISTS talent_billing_docs_touch ON public.talent_billing_docs;
CREATE TRIGGER talent_billing_docs_touch BEFORE UPDATE ON public.talent_billing_docs FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
DROP TRIGGER IF EXISTS talent_billing_doc_lock_financials ON public.talent_billing_docs;
CREATE TRIGGER talent_billing_doc_lock_financials BEFORE UPDATE ON public.talent_billing_docs FOR EACH ROW EXECUTE FUNCTION public.billing_doc_lock_financials();
DROP TRIGGER IF EXISTS talent_billing_doc_client_sync ON public.talent_billing_docs;
CREATE TRIGGER talent_billing_doc_client_sync BEFORE INSERT OR UPDATE ON public.talent_billing_docs FOR EACH ROW EXECUTE FUNCTION public.talent_billing_doc_client_sync();
DROP TRIGGER IF EXISTS talent_billing_send_guard ON public.talent_billing_docs;
CREATE TRIGGER talent_billing_send_guard BEFORE INSERT OR UPDATE ON public.talent_billing_docs FOR EACH ROW EXECUTE FUNCTION public.talent_billing_send_guard();
DROP TRIGGER IF EXISTS talent_billing_send_count ON public.talent_billing_docs;
CREATE TRIGGER talent_billing_send_count AFTER INSERT OR UPDATE ON public.talent_billing_docs FOR EACH ROW EXECUTE FUNCTION public.talent_billing_send_count();
DROP TRIGGER IF EXISTS talent_billing_doc_block_delete_with_payments ON public.talent_billing_docs;
CREATE TRIGGER talent_billing_doc_block_delete_with_payments BEFORE DELETE ON public.talent_billing_docs FOR EACH ROW EXECUTE FUNCTION public.talent_billing_doc_block_delete_with_payments();
DROP TRIGGER IF EXISTS talent_billing_doc_lines_touch ON public.talent_billing_doc_lines;
CREATE TRIGGER talent_billing_doc_lines_touch BEFORE UPDATE ON public.talent_billing_doc_lines FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
DROP TRIGGER IF EXISTS talent_billing_doc_lines_lock ON public.talent_billing_doc_lines;
CREATE TRIGGER talent_billing_doc_lines_lock BEFORE INSERT OR DELETE OR UPDATE ON public.talent_billing_doc_lines FOR EACH ROW EXECUTE FUNCTION public.talent_billing_doc_lines_lock();
DROP TRIGGER IF EXISTS talent_invoice_payments_touch ON public.talent_invoice_payments;
CREATE TRIGGER talent_invoice_payments_touch BEFORE UPDATE ON public.talent_invoice_payments FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
DROP TRIGGER IF EXISTS talent_invoice_payments_sync ON public.talent_invoice_payments;
CREATE TRIGGER talent_invoice_payments_sync AFTER INSERT OR DELETE OR UPDATE ON public.talent_invoice_payments FOR EACH ROW EXECUTE FUNCTION public.talent_invoice_payments_sync_status();

-- 5. Access: each talent sees and changes only their own records ------------------------------------------
ALTER TABLE public.talent_billing_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.talent_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.talent_billing_docs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.talent_billing_doc_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.talent_invoice_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.talent_billing_counters ENABLE ROW LEVEL SECURITY;
DO $do$
DECLARE t text; owner_check text;
BEGIN
 FOREACH t IN ARRAY ARRAY['talent_billing_settings','talent_clients','talent_billing_docs','talent_billing_doc_lines','talent_invoice_payments','talent_billing_counters'] LOOP
  owner_check := CASE WHEN t='talent_billing_doc_lines'
   THEN 'EXISTS (SELECT 1 FROM public.talent_billing_docs d WHERE d.id = doc_id AND d.user_id = (SELECT auth.uid()))'
   ELSE 'user_id = (SELECT auth.uid())' END;
  EXECUTE format('DROP POLICY IF EXISTS "Talent reads own records" ON public.%I', t);
  EXECUTE format('CREATE POLICY "Talent reads own records" ON public.%I FOR SELECT TO authenticated USING (%s)', t, owner_check);
  IF t <> 'talent_billing_counters' THEN
   EXECUTE format('DROP POLICY IF EXISTS "Talent adds own records" ON public.%I', t);
   EXECUTE format('CREATE POLICY "Talent adds own records" ON public.%I FOR INSERT TO authenticated WITH CHECK (%s AND (SELECT public.talent_billing_access((SELECT auth.uid()))))', t, owner_check);
   EXECUTE format('DROP POLICY IF EXISTS "Talent changes own records" ON public.%I', t);
   EXECUTE format('CREATE POLICY "Talent changes own records" ON public.%I FOR UPDATE TO authenticated USING (%s) WITH CHECK (%s)', t, owner_check, owner_check);
  END IF;
  IF t IN ('talent_billing_docs','talent_billing_doc_lines','talent_invoice_payments') THEN
   EXECUTE format('DROP POLICY IF EXISTS "Talent removes own records" ON public.%I', t);
   EXECUTE format('CREATE POLICY "Talent removes own records" ON public.%I FOR DELETE TO authenticated USING (%s)', t, owner_check);
  END IF;
  EXECUTE format('DROP POLICY IF EXISTS "Paused account blocked" ON public.%I', t);
  EXECUTE format('CREATE POLICY "Paused account blocked" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT public.account_read_allowed(auth.uid()))) WITH CHECK ((SELECT public.account_read_allowed(auth.uid())))', t);
  EXECUTE format('DROP POLICY IF EXISTS "Two-step verification required" ON public.%I', t);
  EXECUTE format('CREATE POLICY "Two-step verification required" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (public.mfa_session_ok()) WITH CHECK (public.mfa_session_ok())', t);
  EXECUTE format('DROP POLICY IF EXISTS "Suspended talent read-only insert" ON public.%I', t);
  EXECUTE format('CREATE POLICY "Suspended talent read-only insert" ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK ((SELECT public.talent_account_writable(auth.uid())) AND public.terms_write_allowed(auth.uid()))', t);
  EXECUTE format('DROP POLICY IF EXISTS "Suspended talent read-only update" ON public.%I', t);
  EXECUTE format('CREATE POLICY "Suspended talent read-only update" ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated USING ((SELECT public.talent_account_writable(auth.uid())) AND public.terms_write_allowed(auth.uid())) WITH CHECK ((SELECT public.talent_account_writable(auth.uid())) AND public.terms_write_allowed(auth.uid()))', t);
  EXECUTE format('DROP POLICY IF EXISTS "Suspended talent read-only delete" ON public.%I', t);
  EXECUTE format('CREATE POLICY "Suspended talent read-only delete" ON public.%I AS RESTRICTIVE FOR DELETE TO authenticated USING ((SELECT public.talent_account_writable(auth.uid())) AND public.terms_write_allowed(auth.uid()))', t);
 END LOOP;
END $do$;

-- Logo files: a talent's own folder in the private talent-branding bucket; adding one needs a plan that includes branding.
DROP POLICY IF EXISTS "Talent reads own branding" ON storage.objects;
CREATE POLICY "Talent reads own branding" ON storage.objects FOR SELECT TO authenticated
 USING (bucket_id = 'talent-branding' AND split_part(name,'/',1) = (SELECT auth.uid())::text AND public.mfa_session_ok());
DROP POLICY IF EXISTS "Talent adds own branding" ON storage.objects;
CREATE POLICY "Talent adds own branding" ON storage.objects FOR INSERT TO authenticated
 WITH CHECK (bucket_id = 'talent-branding' AND split_part(name,'/',1) = (SELECT auth.uid())::text AND public.mfa_session_ok()
  AND public.terms_write_allowed(auth.uid()) AND public.talent_account_writable(auth.uid()) AND public.talent_billing_branding(auth.uid()));
DROP POLICY IF EXISTS "Talent changes own branding" ON storage.objects;
CREATE POLICY "Talent changes own branding" ON storage.objects FOR UPDATE TO authenticated
 USING (bucket_id = 'talent-branding' AND split_part(name,'/',1) = (SELECT auth.uid())::text AND public.mfa_session_ok() AND public.talent_billing_branding(auth.uid()))
 WITH CHECK (bucket_id = 'talent-branding' AND split_part(name,'/',1) = (SELECT auth.uid())::text AND public.talent_billing_branding(auth.uid()));
DROP POLICY IF EXISTS "Talent removes own branding" ON storage.objects;
CREATE POLICY "Talent removes own branding" ON storage.objects FOR DELETE TO authenticated
 USING (bucket_id = 'talent-branding' AND split_part(name,'/',1) = (SELECT auth.uid())::text AND public.mfa_session_ok());

-- 6. Existing functions that must know the new allowance -------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sweep_overdue_invoices()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE n int; m int;
BEGIN
 UPDATE public.agency_billing_docs d SET status = 'overdue'
 WHERE d.kind = 'invoice' AND d.status IN ('sent', 'accepted', 'partial') AND d.due_date IS NOT NULL AND d.due_date < CURRENT_DATE AND d.total_cents > COALESCE((SELECT SUM(p.amount_cents) FROM public.agency_invoice_payments p WHERE p.doc_id = d.id), 0);
 GET DIAGNOSTICS n = ROW_COUNT;
 UPDATE public.talent_billing_docs d SET status = 'overdue'
 WHERE d.kind = 'invoice' AND d.status IN ('sent', 'accepted', 'partial') AND d.due_date IS NOT NULL AND d.due_date < CURRENT_DATE AND d.total_cents > COALESCE((SELECT SUM(p.amount_cents) FROM public.talent_invoice_payments p WHERE p.doc_id = d.id), 0);
 GET DIAGNOSTICS m = ROW_COUNT;
 RETURN n + m;
END; $function$;
CREATE OR REPLACE FUNCTION public.plan_allowances_schedule(_allowances jsonb, _effective_from date, _note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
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
  FOREACH k IN ARRAY ARRAY['storage_mb','storage_flag_mb','max_file_mb','personal_shares','ai_documents','quotes_sent','invoices_sent'] LOOP
   v := _allowances->p->k;
   IF v IS NULL OR jsonb_typeof(v) NOT IN ('number','null') OR (jsonb_typeof(v)='number' AND ((v#>>'{}')::numeric < 0 OR (v#>>'{}')::numeric > 100000000 OR (v#>>'{}')::numeric <> floor((v#>>'{}')::numeric))) THEN
    RAISE EXCEPTION 'REPORT_FILTER_INVALID: Each allowance must be a whole number, or left empty for unlimited.';
   END IF;
  END LOOP;
  IF jsonb_typeof(_allowances->p->'max_file_mb') <> 'number' OR (_allowances->p->>'max_file_mb')::int < 1 OR (_allowances->p->>'max_file_mb')::int > 150 THEN
   RAISE EXCEPTION 'REPORT_FILTER_INVALID: The largest document size must be between 1 MB and 150 MB.';
  END IF;
  IF jsonb_typeof(_allowances->p->'ai_fair_use') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: Say whether AI is under fair use for every plan.'; END IF;
  IF jsonb_typeof(_allowances->p->'billing_branding') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'REPORT_FILTER_INVALID: Say whether a logo and brand colour are included for every plan.'; END IF;
 END LOOP;
 INSERT INTO public.plan_allowance_versions(effective_from,allowances,note,created_by) VALUES(_effective_from,_allowances,NULLIF(btrim(COALESCE(_note,'')),''),auth.uid()) RETURNING id INTO new_id;
 INSERT INTO public.admin_audit_log(actor_id,actor_email,action,target_type,target_id,target_label,detail)
 VALUES(auth.uid(),(SELECT email FROM public.profiles WHERE id=auth.uid()),'schedule_plan_allowances','plan_settings',new_id::text,'Plan allowances',
  jsonb_build_object('effective_from',_effective_from,'previous',public.plan_allowances_at(_effective_from::timestamp AT TIME ZONE 'Africa/Johannesburg'),'allowances',_allowances,'note',_note));
 RETURN new_id;
END $function$;
CREATE OR REPLACE FUNCTION public.reports_allowance_history(_as_of timestamp with time zone DEFAULT now())
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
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
 'usage',COALESCE((SELECT jsonb_agg(jsonb_build_object('person_id',e.user_id::text,'kind',e.kind,'plan',e.plan,'at',e.occurred_at) ORDER BY e.occurred_at) FROM public.plan_usage_events e WHERE e.kind IN ('personal_share','ai_document','quote_sent','invoice_sent') AND e.occurred_at<=_as_of),'[]'::jsonb))
$function$;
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
SELECT e.* FROM enriched e WHERE (_filters->>'account_type'='all' OR e.account_type=_filters->>'account_type') AND (e.account_type='trusted_contact' OR ((_filters->>'talent'='all' OR e.account_type<>'talent' OR (_filters->>'talent'='agency_linked')=(cardinality(e.agency_ids)>0)) AND (_filters->>'source'='all' OR e.source=_filters->>'source') AND (_filters->>'status'='any' OR e.status=_filters->>'status') AND (jsonb_array_length(COALESCE(_filters->'agencies','[]'::jsonb))=0 OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(_filters->'agencies') a WHERE a.value::uuid=ANY(e.agency_ids))))) AND (COALESCE(_filters->>'joined','')='' OR to_char(e.registered_at AT TIME ZONE 'Africa/Johannesburg','YYYY-MM')=_filters->>'joined') AND (COALESCE(_filters->>'search','')='' OR position(lower(_filters->>'search') in lower(e.name))>0) AND (_filters->>'stage'='all' OR e.stage=_filters->>'stage') AND (COALESCE(_filters->>'offer','all')='all' OR e.offer_group=_filters->>'offer') AND (COALESCE(_filters->>'allowance','all')='all' OR (_filters->>'allowance'='near' AND cardinality(e.allowance_near)>0) OR (_filters->>'allowance'='at' AND cardinality(e.allowance_at)>0) OR (_filters->>'allowance'='paused' AND e.uploads_paused IS TRUE) OR (_filters->>'allowance'='left' AND e.left_agency_on IS NOT NULL)) AND (COALESCE(_filters->>'ending','all')='all' OR (e.offer_group IN ('founding','launch_event') AND e.free_days_left BETWEEN 0 AND 30)) AND (COALESCE(_filters->>'reminders','all')='all' OR e.email_reminders=(_filters->>'reminders'='on')) AND (COALESCE(_filters->>'marketing','all')='all' OR e.email_marketing=(_filters->>'marketing'='in')) AND (_filters->>'activity'='all' OR (_filters->>'activity'='active' AND e.sign_ins>0) OR (_filters->>'activity'='returning' AND e.active_days>=2) OR (_filters->>'activity'='dormant' AND e.dormant IS TRUE) OR (_filters->>'activity'='never' AND e.last_sign_in IS NULL AND e.capture_complete))) SELECT to_jsonb(f) FROM filtered f WHERE jsonb_array_length(COALESCE(_filters->'people','[]'::jsonb))=0 OR f.person_id IN (SELECT jsonb_array_elements_text(_filters->'people'));
$function$;
