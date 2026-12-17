-- Guarded copy of drizzle/migrations/0057_bulk_invite_read_only: REVOKE is the same on every run, so re-running is a no-op.
-- Rollback: GRANT INSERT, UPDATE, DELETE ON public.invitation_batches, public.invitation_batch_items TO authenticated;
-- Bulk invite lists are written only by the server. Signed-in users keep read access (limited by the read policies); signed-out visitors get none.
REVOKE ALL ON public.invitation_batches, public.invitation_batch_items FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.invitation_batches, public.invitation_batch_items FROM authenticated;
