-- Guarded copy of drizzle/migrations/0058_bulk_invite_facts_definer: ALTER FUNCTION is the same on every run, so re-running is a no-op.
-- Rollback: ALTER FUNCTION public.bulk_invite_facts(text,text,uuid,text[]) SECURITY INVOKER;
-- The Test-account lookup inside the list check reads sign-in addresses, which only the function owner may read.
-- The function stays callable by the server only (execute is granted to service_role alone).
ALTER FUNCTION public.bulk_invite_facts(text,text,uuid,text[]) SECURITY DEFINER;
