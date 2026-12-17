import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

// The installed functions are copied onto temporary tables and rolled back: no real preference,
// consent row or link is ever written.
const USER = "00000000-0000-4000-8000-0000000000e1";
const fixture = `
CREATE TEMP TABLE profiles(id uuid PRIMARY KEY);
CREATE TEMP TABLE email_centre_preferences(user_id uuid PRIMARY KEY,reminders_stopped_at timestamptz,marketing_opt_in_at timestamptz,updated_at timestamptz NOT NULL DEFAULT now());
CREATE TEMP TABLE email_preference_events(LIKE public.email_preference_events INCLUDING ALL);
CREATE TEMP TABLE email_preference_tokens(LIKE public.email_preference_tokens INCLUDING ALL);
INSERT INTO profiles VALUES ('${USER}');
CREATE FUNCTION pg_temp.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT NULLIF(current_setting('test.uid',true),'')::uuid $$;
DO $$ DECLARE n text; d text; t text; BEGIN
FOREACH n IN ARRAY ARRAY['email_preferences_for(uuid)','email_preferences_apply(uuid,boolean,boolean,text)','email_preferences_get()','email_preferences_set(boolean,boolean)','email_preference_token_create(uuid,text,integer)','email_preference_token_redeem(text)'] LOOP
 d:=replace(pg_get_functiondef(('public.'||n)::regprocedure),'auth.uid()','pg_temp.uid()');
 FOREACH t IN ARRAY ARRAY['email_preferences_for','email_preferences_apply','email_preferences_get','email_preferences_set','email_preference_token_create','email_preference_token_redeem','email_centre_preferences','email_preference_events','email_preference_tokens','profiles'] LOOP d:=replace(d,'public.'||t,'pg_temp.'||t); END LOOP;
 EXECUTE d;
END LOOP; END $$;
SELECT set_config('test.uid','${USER}',true);
`;
function run(sql: string, mustPass = true) {
  const r = spawnSync("psql", ["-X", "-q", "-At", "-v", "ON_ERROR_STOP=1"], {
    input: `BEGIN;${fixture}${sql}ROLLBACK;`,
    encoding: "utf8",
    timeout: 20000,
  });
  if (mustPass) expect(r.status, r.stderr).toBe(0);
  return { lines: r.stdout.trim().split("\n").slice(1), error: r.stderr, status: r.status };
}
const events = `SELECT COALESCE(string_agg(kind||':'||"on"||':'||source,',' ORDER BY at),'none') FROM pg_temp.email_preference_events;`;

describe.skipIf(!process.env["PGHOST"])("installed email preference SQL on isolated data", () => {
  it("starts with reminders on and news off, and has never been changed", () => {
    expect(run(`SELECT pg_temp.email_preferences_get();`).lines).toEqual([
      '{"marketing": false, "reminders": true, "marketing_changed_at": null, "reminders_changed_at": null}',
    ]);
  });
  it("writes one consent row for every change and none when nothing changes", () => {
    const { lines } = run(`
      SELECT pg_temp.email_preferences_set(false,NULL)->>'reminders';
      SELECT reminders_stopped_at IS NOT NULL FROM pg_temp.email_centre_preferences;
      SELECT pg_temp.email_preferences_set(false,NULL)->>'reminders';
      ${events}
      SELECT pg_temp.email_preferences_set(NULL,true)->>'marketing';
      SELECT marketing_opt_in_at IS NOT NULL FROM pg_temp.email_centre_preferences;
      SELECT pg_temp.email_preferences_set(true,false)::text;
      SELECT reminders_stopped_at IS NULL AND marketing_opt_in_at IS NULL FROM pg_temp.email_centre_preferences;
      ${events}
      SELECT (pg_temp.email_preferences_get()->>'reminders_changed_at') IS NOT NULL;`);
    expect(lines[0]).toBe("false");
    expect(lines[1]).toBe("t");
    expect(lines[2]).toBe("false");
    expect(lines[3]).toBe("reminders:false:portal");
    expect(lines[4]).toBe("true");
    expect(lines[5]).toBe("t");
    expect(lines[7]).toBe("t");
    expect(lines[8]).toBe(
      "reminders:false:portal,marketing:true:portal,reminders:true:portal,marketing:false:portal",
    );
    expect(lines[9]).toBe("t");
  });
  it("refuses a change when nobody is signed in", () => {
    const r = run(
      `SELECT set_config('test.uid','',true); SELECT pg_temp.email_preferences_set(false,NULL);`,
      false,
    );
    expect(r.status).not.toBe(0);
    expect(r.error).toMatch(/Sign in to change your email preferences/);
  });
  it("creates a link key that redeems to its owner and purpose, without holding the user id", () => {
    const { lines } = run(`
      CREATE TEMP TABLE k AS SELECT pg_temp.email_preference_token_create('${USER}','reminders') key;
      SELECT length(key)>=40 AND position(replace('${USER}','-','') in key)=0 AND position('${USER}' in key)=0 FROM k;
      SELECT pg_temp.email_preference_token_redeem(key)->>'user_id'||'|'||(pg_temp.email_preference_token_redeem(key)->>'purpose') FROM k;
      SELECT count(*) FROM pg_temp.email_preference_tokens t, k WHERE convert_to(k.key,'UTF8')=t.token_hash;
      SELECT (expires_at-created_at)>=interval '90 days' FROM pg_temp.email_preference_tokens;`);
    expect(lines).toEqual(["t", `${USER}|reminders`, "0", "t"]);
  });
  it("finds nothing for an altered, unknown or expired key", () => {
    const { lines } = run(`
      CREATE TEMP TABLE k AS SELECT pg_temp.email_preference_token_create('${USER}','marketing') key;
      SELECT pg_temp.email_preference_token_redeem(left(key,-1)||CASE WHEN right(key,1)='A' THEN 'B' ELSE 'A' END) IS NULL FROM k;
      SELECT pg_temp.email_preference_token_redeem(key||'x') IS NULL FROM k;
      SELECT pg_temp.email_preference_token_redeem('') IS NULL, pg_temp.email_preference_token_redeem(NULL) IS NULL;
      UPDATE pg_temp.email_preference_tokens SET expires_at=now()-interval '1 second';
      SELECT pg_temp.email_preference_token_redeem(key) IS NULL FROM k;`);
    expect(lines).toEqual(["t", "t", "t|t", "t"]);
  });
  it("refuses a link valid for less than 90 days or with an unknown purpose", () => {
    for (const call of [`'${USER}','reminders',30`, `'${USER}','everything',180`]) {
      const r = run(`SELECT pg_temp.email_preference_token_create(${call});`, false);
      expect(r.status).not.toBe(0);
      expect(r.error).toMatch(/EMAIL_PREFERENCES_INVALID/);
    }
  });
  it("records a change made from an email link with that source", () => {
    const { lines } = run(`
      SELECT pg_temp.email_preferences_apply('${USER}',false,NULL,'email_link')->>'reminders';
      ${events}`);
    expect(lines).toEqual(["false", "reminders:false:email_link"]);
  });
});
