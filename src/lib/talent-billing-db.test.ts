import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { fmtDate } from "./display-dates";

// The installed rules are copied onto temporary tables and rolled back: no real quote,
// invoice, allowance record or plan is ever read or written.
const FREE = "00000000-0000-4000-8000-0000000000f1";
const LINKED = "00000000-0000-4000-8000-0000000000f2";
const PLUS = "00000000-0000-4000-8000-0000000000f3";
const COPIED = [
  "plan_billing_rows(timestamptz,uuid)",
  "talent_billing_limit_text(text,integer,timestamptz)",
  "talent_billing_access(uuid)",
  "talent_billing_send_block(uuid)",
  "talent_billing_send_check(uuid)",
  "talent_billing_send_guard()",
  "talent_billing_send_count()",
  "talent_billing_branding_guard()",
  "plan_note_limit(uuid,text)",
];
const NAMES = [
  "plan_billing_rows",
  "talent_billing_limit_text",
  "talent_billing_access",
  "talent_billing_send_block",
  "talent_billing_send_check",
  "talent_billing_send_guard",
  "talent_billing_send_count",
  "talent_billing_branding_guard",
  "plan_note_limit",
  "plan_allowance_rows",
  "plan_allowances_at",
  "plan_usage_events",
  "talent_billing_docs",
  "talent_billing_settings",
  "talent_profiles",
  "agency_talent_links",
];
const fixture = `
CREATE TEMP TABLE test_plan(user_id uuid PRIMARY KEY, plan text NOT NULL, registered_at timestamptz NOT NULL);
CREATE TEMP TABLE plan_usage_events(LIKE public.plan_usage_events INCLUDING ALL);
CREATE TEMP TABLE talent_billing_docs(LIKE public.talent_billing_docs INCLUDING DEFAULTS);
CREATE TEMP TABLE talent_billing_settings(LIKE public.talent_billing_settings INCLUDING DEFAULTS);
CREATE TEMP TABLE talent_profiles(user_id uuid, deleted_at timestamptz);
CREATE TEMP TABLE agency_talent_links(talent_user_id uuid, status text, ended_at timestamptz);
INSERT INTO test_plan VALUES ('${FREE}','free',now()-interval '5 days'),('${LINKED}','linked',now()-interval '5 days'),('${PLUS}','plus',now()-interval '5 days');
INSERT INTO talent_profiles SELECT user_id,NULL FROM test_plan;
INSERT INTO agency_talent_links VALUES ('${LINKED}','active',NULL);
CREATE FUNCTION pg_temp.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT NULLIF(current_setting('test.uid',true),'')::uuid $$;
-- The plan and 30-day cycle normally come from plan_allowance_rows; here they are fixed per test person.
CREATE FUNCTION pg_temp.plan_allowance_rows(_as_of timestamptz, _only uuid) RETURNS TABLE(user_id uuid, plan text, cycle_start timestamptz, cycle_end timestamptz) LANGUAGE sql AS $$
 SELECT p.user_id,p.plan,p.registered_at+make_interval(days=>30*n.c),p.registered_at+make_interval(days=>30*(n.c+1))
 FROM pg_temp.test_plan p CROSS JOIN LATERAL (SELECT floor(extract(epoch FROM (_as_of-p.registered_at))/2592000)::int c) n WHERE _only IS NULL OR p.user_id=_only $$;
-- The approved allowance: Free and Linked 2 quotes and 2 invoices a cycle with no personalisation; Plus unlimited with it.
CREATE FUNCTION pg_temp.plan_allowances_at(_at timestamptz) RETURNS jsonb LANGUAGE sql AS $$ SELECT '{"cycle_days":30,
 "free":{"quotes_sent":2,"invoices_sent":2,"billing_branding":false},
 "linked":{"quotes_sent":2,"invoices_sent":2,"billing_branding":false},
 "plus":{"quotes_sent":null,"invoices_sent":null,"billing_branding":true}}'::jsonb $$;
DO $$ DECLARE n text; d text; t text; BEGIN
FOREACH n IN ARRAY ARRAY[${COPIED.map((c) => `'${c}'`).join(",")}] LOOP
 d:=replace(pg_get_functiondef(('public.'||n)::regprocedure),'auth.uid()','pg_temp.uid()');
 FOREACH t IN ARRAY ARRAY[${NAMES.map((c) => `'${c}'`).join(",")}] LOOP d:=replace(d,'public.'||t,'pg_temp.'||t); END LOOP;
 EXECUTE d;
END LOOP; END $$;
CREATE TRIGGER guard BEFORE INSERT OR UPDATE ON talent_billing_docs FOR EACH ROW EXECUTE FUNCTION pg_temp.talent_billing_send_guard();
CREATE TRIGGER count_send AFTER INSERT OR UPDATE ON talent_billing_docs FOR EACH ROW EXECUTE FUNCTION pg_temp.talent_billing_send_count();
CREATE TRIGGER branding BEFORE INSERT OR UPDATE ON talent_billing_settings FOR EACH ROW EXECUTE FUNCTION pg_temp.talent_billing_branding_guard();
-- draft(person, kind, n): a saved draft; send(n): its first send; both as the app does them.
CREATE FUNCTION pg_temp.draft(_user uuid,_kind text,_n int) RETURNS void LANGUAGE sql AS $$
 INSERT INTO pg_temp.talent_billing_docs(id,user_id,kind,number) VALUES(('00000000-0000-4000-8000-'||lpad(_n::text,12,'0'))::uuid,_user,_kind::public.doc_kind,'DRAFT-'||_n) $$;
CREATE FUNCTION pg_temp.send(_n int) RETURNS text LANGUAGE plpgsql AS $$ BEGIN
 UPDATE pg_temp.talent_billing_docs SET status='sent',sent_at=now() WHERE id=('00000000-0000-4000-8000-'||lpad(_n::text,12,'0'))::uuid;
 RETURN 'sent';
EXCEPTION WHEN raise_exception THEN RETURN SQLERRM; END $$;
`;
function run(sql: string) {
  const r = spawnSync("psql", ["-X", "-q", "-At", "-v", "ON_ERROR_STOP=1"], {
    input: `BEGIN;${fixture}${sql}ROLLBACK;`,
    encoding: "utf8",
    timeout: 30000,
  });
  expect(r.status, r.stderr).toBe(0);
  return r.stdout.trim().split("\n");
}
const drafts = (user: string, kind: string, from: number, to: number) =>
  Array.from(
    { length: to - from + 1 },
    (_, i) => `SELECT pg_temp.draft('${user}','${kind}',${from + i});`,
  ).join("");
const sends = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `SELECT pg_temp.send(${from + i});`).join("");
const cycleEnd = (user: string) =>
  `SELECT cycle_end FROM pg_temp.plan_billing_rows(now(),'${user}');`;
const used = (user: string) =>
  `SELECT quotes_used||'/'||invoices_used FROM pg_temp.plan_billing_rows(now(),'${user}');`;
const events = (user: string) =>
  `SELECT COALESCE(string_agg(kind||':'||plan,',' ORDER BY kind,ref),'none') FROM pg_temp.plan_usage_events WHERE user_id='${user}';`;

describe.skipIf(!process.env["PGHOST"])(
  "installed quote and invoice allowance on isolated data",
  () => {
    for (const [name, user] of [
      ["Free", FREE],
      ["Linked", LINKED],
    ] as const) {
      it(`${name}: counts two invoices and refuses the third send of the cycle in plain words`, () => {
        const out = run(
          `${drafts(user, "invoice", 1, 3)}${sends(1, 3)}${cycleEnd(user)}${used(user)}SELECT status FROM pg_temp.talent_billing_docs WHERE number='DRAFT-3';${events(user)}`,
        );
        const [first, second, third, end, count, status, log] = out.slice(-7);
        expect([first, second]).toEqual(["sent", "sent"]);
        expect(third).toBe(
          `PLAN_LIMIT_INVOICES: You've sent your 2 invoices for this cycle. Your allowance resets on ${fmtDate(end)}.`,
        );
        expect(count).toBe("0/2");
        // The refused invoice stays a draft; drafts are unlimited.
        expect(status).toBe("draft");
        const plan = name.toLowerCase();
        expect(log).toBe(`invoice_sent:${plan},invoice_sent:${plan},limit_invoices:${plan}`);
      });
      it(`${name}: quotes have their own two sends`, () => {
        const out = run(
          `${drafts(user, "quote", 1, 3)}${drafts(user, "invoice", 4, 4)}${sends(1, 4)}${cycleEnd(user)}${used(user)}`,
        );
        const [, , third, invoice, end, count] = out.slice(-6);
        expect(third).toBe(
          `PLAN_LIMIT_QUOTES: You've sent your 2 quotes for this cycle. Your allowance resets on ${fmtDate(end)}.`,
        );
        expect(invoice).toBe("sent");
        expect(count).toBe("2/1");
      });
    }
    // "Mark as sent" issues the document without emailing it: the status changes and no recipients are stored.
    const marks = (from: number, to: number) =>
      Array.from(
        { length: to - from + 1 },
        (_, i) => `DO $$ BEGIN
       UPDATE pg_temp.talent_billing_docs SET number='INV-M-${from + i}',status='sent',sent_at=now() WHERE number='DRAFT-${from + i}';
       RAISE NOTICE 'marked:${from + i}';
      EXCEPTION WHEN raise_exception THEN RAISE NOTICE 'refused:${from + i}:%',SQLERRM; END $$;`,
      ).join("");
    for (const [name, user] of [
      ["Free", FREE],
      ["Linked", LINKED],
    ] as const) {
      it(`${name}: Mark as sent counts like Send and is refused at the limit with the same words`, () => {
        const r = spawnSync("psql", ["-X", "-q", "-At", "-v", "ON_ERROR_STOP=1"], {
          input: `BEGIN;${fixture}${drafts(user, "invoice", 1, 3)}${drafts(user, "quote", 4, 6)}${sends(1, 1)}${marks(2, 3)}${marks(4, 6)}
          SELECT set_config('test.uid','${user}',true);
          SELECT 'check:'||(pg_temp.talent_billing_send_check('00000000-0000-4000-8000-000000000003')->>'message');
          ${cycleEnd(user)}${used(user)}
          SELECT string_agg(number||'='||status||'/'||(last_sent_to IS NULL)::text,',' ORDER BY number) FROM pg_temp.talent_billing_docs WHERE number IN ('DRAFT-3','DRAFT-6');ROLLBACK;`,
          encoding: "utf8",
          timeout: 30000,
        });
        expect(r.status, r.stderr).toBe(0);
        const out = r.stdout.trim().split("\n");
        const [check, end, count, left] = out.slice(-4);
        const words = (kind: string) =>
          `You've sent your 2 ${kind}s for this cycle. Your allowance resets on ${fmtDate(end ?? "")}.`;
        // One emailed and one marked invoice use the allowance; the third, marked, is refused.
        expect(r.stderr).toContain("marked:2");
        expect(r.stderr).toContain(`refused:3:PLAN_LIMIT_INVOICES: ${words("invoice")}`);
        expect(r.stderr).toContain("marked:4");
        expect(r.stderr).toContain("marked:5");
        expect(r.stderr).toContain(`refused:6:PLAN_LIMIT_QUOTES: ${words("quote")}`);
        // The check the server runs before Mark as sent gives the same sentence the preview shows.
        expect(check).toBe(`check:${words("invoice")}`);
        expect(count).toBe("2/2");
        // The refused ones stay drafts, unnumbered.
        expect(left).toBe("DRAFT-3=draft/true,DRAFT-6=draft/true");
      });
    }
    it("counts a marked-as-sent invoice once, even when it is emailed or paid afterwards", () => {
      const out = run(`${drafts(FREE, "invoice", 1, 2)}
      UPDATE pg_temp.talent_billing_docs SET status='sent',sent_at=now() WHERE number='DRAFT-1';
      UPDATE pg_temp.talent_billing_docs SET last_sent_to=ARRAY['client@example.com'],sent_at=now() WHERE number='DRAFT-1';
      UPDATE pg_temp.talent_billing_docs SET status='paid' WHERE number='DRAFT-1';
      ${used(FREE)}${events(FREE)}`);
      expect(out.slice(-2)).toEqual(["0/1", "invoice_sent:free"]);
    });
    it("refuses a draft that jumps straight to accepted or paid once the allowance is used", () => {
      const out =
        run(`${drafts(FREE, "invoice", 1, 3)}${drafts(FREE, "quote", 4, 6)}${sends(1, 2)}${sends(4, 5)}
      CREATE FUNCTION pg_temp.jump(_n int,_to text) RETURNS text LANGUAGE plpgsql AS $$ BEGIN
       UPDATE pg_temp.talent_billing_docs SET status=_to::public.doc_status WHERE number='DRAFT-'||_n; RETURN 'changed';
      EXCEPTION WHEN raise_exception THEN RETURN split_part(SQLERRM,':',1); END $$;
      SELECT pg_temp.jump(3,'paid');SELECT pg_temp.jump(6,'accepted');${used(FREE)}`);
      expect(out.slice(-3)).toEqual(["PLAN_LIMIT_INVOICES", "PLAN_LIMIT_QUOTES", "2/2"]);
    });
    it("Plus: sends without a limit", () => {
      const out = run(`${drafts(PLUS, "invoice", 1, 6)}${sends(1, 6)}${used(PLUS)}${events(PLUS)}`);
      expect(out.slice(-8, -2)).toEqual(Array(6).fill("sent"));
      expect(out.at(-2)).toBe("0/6");
      expect(out.at(-1)).not.toContain("limit_");
    });
    it("does not count a resend or a later status change of the same invoice", () => {
      const out = run(`${drafts(FREE, "invoice", 1, 2)}${sends(1, 1)}${sends(1, 1)}
      UPDATE pg_temp.talent_billing_docs SET status='paid' WHERE number='DRAFT-1';
      UPDATE pg_temp.talent_billing_docs SET status='sent' WHERE number='DRAFT-1';
      ${used(FREE)}${sends(2, 2)}`);
      expect(out.at(-2)).toBe("0/1");
      expect(out.at(-1)).toBe("sent");
    });
    it("resets on the new 30-day cycle", () => {
      const out = run(`${drafts(FREE, "invoice", 1, 3)}${sends(1, 2)}
      UPDATE pg_temp.plan_usage_events SET occurred_at=occurred_at-interval '30 days';
      ${used(FREE)}${sends(3, 3)}${used(FREE)}`);
      expect(out.slice(-3)).toEqual(["0/0", "sent", "0/1"]);
    });
    it("answers the pre-send check: refused with the message and recorded once; a resend is allowed", () => {
      const out = run(`${drafts(FREE, "invoice", 1, 3)}${sends(1, 2)}
      DELETE FROM pg_temp.plan_usage_events WHERE kind LIKE 'limit%';
      SELECT set_config('test.uid','${FREE}',true);
      SELECT pg_temp.talent_billing_send_check('00000000-0000-4000-8000-000000000003')->>'allowed';
      SELECT pg_temp.talent_billing_send_check('00000000-0000-4000-8000-000000000003')->>'message';
      SELECT pg_temp.talent_billing_send_check('00000000-0000-4000-8000-000000000001')->>'allowed';
      SELECT count(*) FROM pg_temp.plan_usage_events WHERE kind='limit_invoices';
      SELECT set_config('test.uid','${PLUS}',true);
      SELECT pg_temp.talent_billing_send_check('00000000-0000-4000-8000-000000000003')->>'allowed';
      ${cycleEnd(FREE)}`);
      const [refused, message, resend, recorded, , stranger, end] = out.slice(-7);
      expect(refused).toBe("false");
      expect(message).toBe(
        `You've sent your 2 invoices for this cycle. Your allowance resets on ${fmtDate(end)}.`,
      );
      expect(resend).toBe("true");
      expect(recorded).toBe("1");
      // Someone else's invoice is never theirs to send.
      expect(stranger).toBe("false");
    });
    it("refuses a logo or brand colour on Free and Linked, and saves them on Plus", () => {
      const attempt = (user: string, column: string, value: string) => `DO $$ BEGIN
      INSERT INTO pg_temp.talent_billing_settings(user_id,${column}) VALUES('${user}','${value}');
      RAISE NOTICE 'saved:${user}:${column}';
     EXCEPTION WHEN raise_exception THEN RAISE NOTICE 'refused:${user}:${column}:%',SQLERRM; END $$;`;
      const r = spawnSync("psql", ["-X", "-q", "-At", "-v", "ON_ERROR_STOP=1"], {
        input: `BEGIN;${fixture}${attempt(FREE, "logo_path", "x/logo.png")}${attempt(FREE, "accent_color", "#123456")}${attempt(LINKED, "logo_path", "x/logo.png")}${attempt(PLUS, "logo_path", "x/logo.png")}
        UPDATE pg_temp.talent_billing_settings SET accent_color='#123456' WHERE user_id='${PLUS}';
        INSERT INTO pg_temp.talent_billing_settings(user_id) VALUES('${FREE}');
        UPDATE pg_temp.talent_billing_settings SET vat_number='4123456789' WHERE user_id='${FREE}';
        SELECT count(*) FROM pg_temp.talent_billing_settings WHERE logo_path IS NOT NULL OR accent_color IS NOT NULL;ROLLBACK;`,
        encoding: "utf8",
        timeout: 30000,
      });
      expect(r.status, r.stderr).toBe(0);
      const standard =
        "BILLING_BRANDING: Your quotes and invoices use the standard TalVault layout, so a logo or brand colour cannot be saved.";
      expect(r.stderr).toContain(`refused:${FREE}:logo_path:${standard}`);
      expect(r.stderr).toContain(`refused:${FREE}:accent_color:${standard}`);
      expect(r.stderr).toContain(`refused:${LINKED}:logo_path:${standard}`);
      expect(r.stderr).toContain(`saved:${PLUS}:logo_path`);
      // Only the Plus record holds personalisation; Free still saves its other settings.
      expect(r.stdout.trim().split("\n").at(-1)).toBe("1");
    });
    it("keeps Quotes & invoices for a talent who links to an agency after using it", () => {
      const out = run(`
      SELECT pg_temp.talent_billing_access('${FREE}');
      SELECT pg_temp.talent_billing_access('${LINKED}');
      ${drafts(FREE, "invoice", 1, 1)}${sends(1, 1)}
      INSERT INTO pg_temp.talent_billing_settings(user_id) VALUES('${FREE}');
      INSERT INTO pg_temp.agency_talent_links VALUES('${FREE}','active',NULL);
      UPDATE pg_temp.test_plan SET plan='linked' WHERE user_id='${FREE}';
      SELECT pg_temp.talent_billing_access('${FREE}');
      SELECT count(*) FROM pg_temp.talent_billing_docs WHERE user_id='${FREE}';
      ${used(FREE)}
      UPDATE pg_temp.agency_talent_links SET status='ended',ended_at=now() WHERE talent_user_id='${FREE}';
      SELECT pg_temp.talent_billing_access('${FREE}');
      SELECT count(*) FROM pg_temp.talent_billing_docs WHERE user_id='${FREE}';`);
      const [independent, neverUsed, , , afterLinking, docs, sent, afterEnding, docsKept] =
        out.slice(-9);
      expect(independent).toBe("t");
      // A talent who was linked all along, and never had the module, does not get it.
      expect(neverUsed).toBe("f");
      expect(afterLinking).toBe("t");
      expect(docs).toBe("1");
      // The send made while independent still counts in the same cycle on the Linked plan.
      expect(sent).toBe("0/1");
      expect(afterEnding).toBe("t");
      expect(docsKept).toBe("1");
    });
    // Product owner decision, 18 Dec 2026: at the limit the screen dims Send and Mark as sent
    // for a document that would count, and leaves a resend of a counted document alone.
    it("at 2 of 2, says why a new document cannot be sent, never blocks a counted one, and records nothing", () => {
      const doc = (n: number) => `'00000000-0000-4000-8000-${String(n).padStart(12, "0")}'`;
      const out =
        run(`${drafts(FREE, "invoice", 1, 3)}${drafts(FREE, "quote", 4, 4)}${drafts(PLUS, "invoice", 5, 5)}
      SELECT set_config('test.uid','${FREE}',true);
      SELECT COALESCE(pg_temp.talent_billing_send_block(${doc(3)}),'free to send');
      ${sends(1, 2)}
      DELETE FROM pg_temp.plan_usage_events WHERE kind LIKE 'limit%';
      SELECT pg_temp.talent_billing_send_block(${doc(3)});
      SELECT COALESCE(pg_temp.talent_billing_send_block(${doc(1)}),'resend allowed');
      SELECT COALESCE(pg_temp.talent_billing_send_block(${doc(4)}),'quote free to send');
      SELECT COALESCE(pg_temp.talent_billing_send_block(${doc(5)}),'not yours');
      SELECT count(*) FROM pg_temp.plan_usage_events WHERE kind LIKE 'limit%';
      SELECT pg_temp.talent_billing_send_check(${doc(3)})->>'message';
      SELECT pg_temp.talent_billing_send_check(${doc(1)})->>'counted';
      SELECT set_config('test.uid','${PLUS}',true);
      SELECT COALESCE(pg_temp.talent_billing_send_block(${doc(5)}),'plus free to send');
      ${cycleEnd(FREE)}`);
      const [before, , , blocked, resend, quote, stranger, recorded, check, counted, , plus, end] =
        out.slice(-13);
      const words = `You've sent your 2 invoices for this cycle. Your allowance resets on ${fmtDate(end ?? "")}.`;
      expect(before).toBe("free to send");
      expect(blocked).toBe(words);
      expect(resend).toBe("resend allowed");
      expect(quote).toBe("quote free to send");
      expect(stranger).toBe("not yours");
      // Asking why a button is dimmed is not a refusal, so no "limit reached" is recorded.
      expect(recorded).toBe("0");
      // The send check gives the same sentence, and a resend still passes as counted.
      expect(check).toBe(words);
      expect(counted).toBe("true");
      expect(plus).toBe("plus free to send");
    });
  },
);
