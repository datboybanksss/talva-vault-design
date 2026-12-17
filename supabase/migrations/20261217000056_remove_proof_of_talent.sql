-- Guarded copy of drizzle/migrations/0055_remove_proof_of_talent: CREATE OR REPLACE / DROP IF EXISTS and a wording update that is the same on every run, so re-running is a no-op.
-- Rollback: DROP TRIGGER no_new_talent_invite_documents ON public.talent_invitation_documents; DROP TRIGGER no_new_staged_talent_documents ON public.onboarding_staged_uploads;
--   DROP FUNCTION public.talent_invite_no_new_documents();
--   UPDATE public.platform_settings SET value = value || '{"documents_help":"Proof of talent is required before sending. It is stored privately, is visible only to administrators, and is deleted if the invitation is revoked or expires.","proof_required":"Attach proof of talent to send.","revoke_help":"Their proof-of-talent document will be deleted.","revoked_notice":"Invitation revoked. The proof-of-talent document was deleted."}'::jsonb WHERE key = 'talent_registration_copy';
-- Proof of talent is no longer asked for (product owner, Dec 2026). No rule in the database required it before sending; this stops new files
-- being attached to a talent invitation and removes the wording that asked for one. Files attached earlier are not touched.
CREATE OR REPLACE FUNCTION public.talent_invite_no_new_documents()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
 RAISE EXCEPTION 'PROOF_NOT_REQUIRED: Proof of talent is no longer required, so a file cannot be attached to a talent invitation.' USING ERRCODE = 'P0001';
END $$;
DROP TRIGGER IF EXISTS no_new_talent_invite_documents ON public.talent_invitation_documents;
CREATE TRIGGER no_new_talent_invite_documents BEFORE INSERT ON public.talent_invitation_documents FOR EACH ROW EXECUTE FUNCTION public.talent_invite_no_new_documents();
DROP TRIGGER IF EXISTS no_new_staged_talent_documents ON public.onboarding_staged_uploads;
CREATE TRIGGER no_new_staged_talent_documents BEFORE INSERT ON public.onboarding_staged_uploads FOR EACH ROW WHEN (NEW.kind = 'talent') EXECUTE FUNCTION public.talent_invite_no_new_documents();
UPDATE public.platform_settings SET value = value || jsonb_build_object(
 'documents_help', 'Proof of talent is no longer required. Files attached earlier stay with this invitation and are deleted with it.',
 'proof_required', 'Proof of talent is no longer required.',
 'revoke_help', 'The invitation link will stop working. Any files attached earlier are deleted.',
 'revoked_notice', 'Invitation revoked. Any files attached earlier were deleted.')
WHERE key = 'talent_registration_copy';
