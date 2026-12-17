import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

// Runs inside one transaction that is always rolled back: no list, invitation or agency is kept.
// It uses two existing agencies and one staff member of the first only to stand in as "who is asking".
function sql(script: string) {
  const run = spawnSync("psql", ["-X", "-At", "-v", "ON_ERROR_STOP=1"], {
    input: `BEGIN;\n${script}\nROLLBACK;`,
    encoding: "utf8",
  });
  return { ok: run.status === 0, out: run.stdout.trim().split("\n"), err: run.stderr };
}
const hasDb = !!process.env["PGHOST"];
const SETUP = `
CREATE TEMP TABLE who ON COMMIT DROP AS
 SELECT m.agency_id mine, m.user_id staff,
        (SELECT a.id FROM public.agencies a WHERE a.id <> m.agency_id ORDER BY a.created_at LIMIT 1) other,
        (SELECT r.user_id FROM public.user_roles r WHERE r.role = 'admin' ORDER BY r.created_at LIMIT 1) admin
 FROM public.agency_members m WHERE NOT m.suspended
   AND NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = m.user_id AND r.role = 'admin')
 ORDER BY m.created_at LIMIT 1;
-- The installed rules are copied under temporary names (only the server may call the real ones), and the
-- installed read policy is evaluated for a chosen person, since a test cannot sign in as one.
CREATE FUNCTION pg_temp.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT NULLIF(current_setting('test.uid',true),'')::uuid $$;
-- Membership itself (with its post-end rules) is tested elsewhere; here it is a plain staff check.
CREATE FUNCTION pg_temp.is_agency_member(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT EXISTS (SELECT 1 FROM public.agency_members m WHERE m.user_id=$1 AND m.agency_id=$2 AND NOT m.suspended) $$;
DO $$ DECLARE n text; d text; BEGIN
 FOREACH n IN ARRAY ARRAY['has_role(uuid,public.app_role)','bulk_invite_create(text,text,uuid,uuid,text,text,jsonb,jsonb,integer,text,jsonb)','invitation_method(uuid)','invitation_method_for(text)'] LOOP
  d := pg_get_functiondef(('public.'||n)::regprocedure);
  d := replace(replace(d,'public.has_role','pg_temp.has_role'),'public.is_agency_member','pg_temp.is_agency_member');
  d := replace(replace(replace(d,'public.bulk_invite_create','pg_temp.bulk_invite_create'),'public.invitation_method_for','pg_temp.invitation_method_for'),'public.invitation_method','pg_temp.invitation_method');
  EXECUTE d;
 END LOOP;
 SELECT qual INTO d FROM pg_policies WHERE schemaname='public' AND tablename='invitation_batches' AND policyname='Admins and own agency read batches';
 EXECUTE 'CREATE TEMP VIEW visible AS SELECT b.file_name FROM public.invitation_batches b WHERE '||replace(replace(replace(d,'auth.uid()','pg_temp.uid()'),'has_role(','pg_temp.has_role('),'is_agency_member(','pg_temp.is_agency_member(');
END $$;
`;

describe.skipIf(!hasDb)("bulk invite lists in the database", () => {
  it("agency staff see only their own agency's lists; administrators see Admin lists", () => {
    const res = sql(`${SETUP}
SELECT pg_temp.bulk_invite_create('agency','talent',(SELECT mine FROM who),(SELECT staff FROM who),NULL,'mine.csv','{}'::jsonb,
 '[{"row_no":2,"name":"A","email":"a@example.invalid","result":"invalid","create":false,"reason":"Invalid email"}]'::jsonb);
SELECT pg_temp.bulk_invite_create('agency','talent',(SELECT other FROM who),(SELECT staff FROM who),NULL,'other.csv','{}'::jsonb,
 '[{"row_no":2,"name":"B","email":"b@example.invalid","result":"invalid","create":false,"reason":"Invalid email"}]'::jsonb);
SELECT pg_temp.bulk_invite_create('admin','talent',NULL,(SELECT admin FROM who),NULL,'admin.csv','{}'::jsonb,
 '[{"row_no":2,"name":"C","email":"c@example.invalid","result":"invalid","create":false,"reason":"Invalid email"}]'::jsonb);
SELECT set_config('test.uid',(SELECT staff::text FROM who),true);
SELECT 'staff:'||coalesce(string_agg(file_name, ',' ORDER BY file_name),'') FROM visible WHERE file_name IN ('mine.csv','other.csv','admin.csv');
SELECT set_config('test.uid',(SELECT admin::text FROM who),true);
SELECT 'admin:'||coalesce(string_agg(file_name, ',' ORDER BY file_name),'') FROM visible WHERE file_name IN ('mine.csv','other.csv','admin.csv');`);
    expect(res.err).toBe("");
    expect(res.out).toContain("staff:mine.csv");
    expect(res.out).toContain("admin:admin.csv");
  });

  it("a list of agencies can never be created for the agency portal, and staff cannot call the functions", () => {
    const refused = sql(`${SETUP}
SELECT pg_temp.bulk_invite_create('agency','agency',(SELECT mine FROM who),(SELECT staff FROM who),NULL,'x.csv','{}'::jsonb,'[]'::jsonb);`);
    expect(refused.ok).toBe(false);
    expect(refused.err).toContain("BULK_NOT_ALLOWED");
    const rights =
      sql(`SELECT has_function_privilege('authenticated','public.bulk_invite_create(text,text,uuid,uuid,text,text,jsonb,jsonb,integer,text,jsonb)','execute'),
 has_function_privilege('authenticated','public.bulk_invite_facts(text,text,uuid,text[])','execute'),
 has_table_privilege('authenticated','public.invitation_batches','insert');`);
    expect(rights.out).toContain("f|f|f");
  });

  it("creates the whole list in one step, marks each invitation with its list and refuses 501 rows", () => {
    const res = sql(`${SETUP}
CREATE TEMP TABLE made ON COMMIT DROP AS SELECT pg_temp.bulk_invite_create('admin','talent',NULL,(SELECT admin FROM who),NULL,'list.csv','{"ready":1}'::jsonb,
 '[{"row_no":2,"name":"Bulk Check","email":"Bulk.Check@example.invalid","result":"ready","create":true},
   {"row_no":3,"name":"Skip","email":"skip@example.invalid","result":"account","create":false,"reason":"Already on TalVault"}]'::jsonb) id;
SELECT 'inv:'||status||':'||email||':'||(batch_id = (SELECT id FROM made))||':'||coalesce(source,'') FROM public.independent_talent_invitations WHERE batch_id = (SELECT id FROM made);
SELECT 'item:'||row_no||':'||outcome||':'||(invitation_id IS NOT NULL) FROM public.invitation_batch_items WHERE batch_id = (SELECT id FROM made) ORDER BY row_no;
SELECT 'method:'||pg_temp.invitation_method(i.id)||':'||pg_temp.invitation_method_for('bulk.check@example.invalid') FROM public.independent_talent_invitations i WHERE batch_id = (SELECT id FROM made);`);
    expect(res.err).toBe("");
    expect(res.out).toContain("inv:draft:bulk.check@example.invalid:true:admin");
    expect(res.out).toContain("item:2:pending:true");
    expect(res.out).toContain("item:3:skipped:false");
    expect(res.out).toContain("method:bulk_upload:bulk_upload");
    const many = sql(`${SETUP}
SELECT pg_temp.bulk_invite_create('admin','talent',NULL,(SELECT admin FROM who),NULL,'big.csv','{}'::jsonb,
 (SELECT jsonb_agg(jsonb_build_object('row_no',g,'name','N','email','n'||g||'@example.invalid','result','ready','create',true)) FROM generate_series(1,501) g));`);
    expect(many.ok).toBe(false);
    expect(many.err).toContain("BULK_TOO_MANY");
  });

  it("an agency draft from a list waits for the documents its business type needs", () => {
    const res = sql(`${SETUP}
CREATE TEMP TABLE made ON COMMIT DROP AS SELECT pg_temp.bulk_invite_create('admin','agency',NULL,(SELECT admin FROM who),NULL,'agencies.csv','{}'::jsonb,
 '[{"row_no":2,"name":"Bulk Check Agency","email":"owner@example.invalid","result":"ready","create":true,"business_type":"formal","contact_person":"Sipho Dlamini","phone":"+27115550100","needs_documents":true}]'::jsonb) id;
SELECT 'inv:'||i.status||':'||i.business_type||':'||i.registered_contact_number||':'||a.status FROM public.agency_invitations i JOIN public.agencies a ON a.id = i.agency_id WHERE i.batch_id = (SELECT id FROM made);
SELECT 'item:'||outcome FROM public.invitation_batch_items WHERE batch_id = (SELECT id FROM made);`);
    expect(res.err).toBe("");
    expect(res.out).toContain("inv:draft:formal:+27115550100:invited");
    expect(res.out).toContain("item:documents_needed");
  });
});
