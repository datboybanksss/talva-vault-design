DO $fix$
DECLARE d text;
BEGIN
 d := pg_get_functiondef('public.email_centre_message_create(jsonb,text,text,jsonb,timestamptz)'::regprocedure);
 IF position('NULLIF(_template' in d) > 0 THEN RETURN; END IF;
 d := replace(d, '_template IS NOT NULL AND NOT EXISTS', 'NULLIF(_template,'''') IS NOT NULL AND NOT EXISTS');
 d := replace(d, 'VALUES(auth.uid(),_template,_type', 'VALUES(auth.uid(),NULLIF(_template,''''),_type');
 IF position('NULLIF(_template,'''') IS NOT NULL' in d)=0 OR position('VALUES(auth.uid(),NULLIF(_template' in d)=0 THEN RAISE EXCEPTION 'email_centre_message_create has changed; the fix was not applied'; END IF;
 EXECUTE d;
END $fix$;
-- Rollback: re-apply email_centre_message_create from 20261129000049_plan_allowances_messages.sql.