-- Guarded copy of the drizzle migration retire_october_backup_tables: REVOKE and COMMENT are idempotent; skipped when the tables are absent.
-- Rollback: GRANT ALL ON TABLE public.<each of the three tables> TO anon, authenticated; COMMENT ON TABLE ... IS NULL;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['agency_talent_folders_backup_20261023:157','folder_catalogue_subfolders_backup_20261023:96','tsd_folder_backup_20261023:18'] LOOP
    IF to_regclass('public.' || split_part(t, ':', 1)) IS NOT NULL THEN
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', split_part(t, ':', 1));
      EXECUTE format('COMMENT ON TABLE public.%I IS %L', split_part(t, ':', 1),
        'DEPRECATED: backup of 23 Oct 2026 folder rename (' || split_part(t, ':', 2) || ' rows). Unused; to be dropped.');
    END IF;
  END LOOP;
END $$;
