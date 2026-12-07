-- POPIA: erase remaining talent_profiles.id_number / tax_number / is_provisional_taxpayer values.
-- Guarded: no-op when the columns are gone or already empty. Writes of non-null values stay blocked by talent_registration_privacy_guard.
DO $erase$
DECLARE c text;
BEGIN
 FOREACH c IN ARRAY ARRAY['id_number','tax_number','is_provisional_taxpayer'] LOOP
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='talent_profiles' AND column_name=c) THEN
   EXECUTE format('UPDATE public.talent_profiles SET %I = NULL WHERE %I IS NOT NULL', c, c);
  END IF;
 END LOOP;
END $erase$;
-- ROLLBACK: none. Erased values cannot be restored (approved POPIA erasure, no backup kept).