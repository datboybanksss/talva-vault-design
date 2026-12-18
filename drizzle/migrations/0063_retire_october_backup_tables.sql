-- Backup copies taken on 23 Oct 2026 for the folder rename; nothing reads them. Removal is waiting on the
-- owner's permission for deleting tables, so they are closed off and marked as retired instead.
-- Row counts on 18 Dec 2026: agency_talent_folders_backup_20261023 157, folder_catalogue_subfolders_backup_20261023 96, tsd_folder_backup_20261023 18.
REVOKE ALL ON TABLE public.agency_talent_folders_backup_20261023 FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.folder_catalogue_subfolders_backup_20261023 FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.tsd_folder_backup_20261023 FROM PUBLIC, anon, authenticated;
COMMENT ON TABLE public.agency_talent_folders_backup_20261023 IS 'DEPRECATED: backup of 23 Oct 2026 folder rename (157 rows). Unused; to be dropped.';
COMMENT ON TABLE public.folder_catalogue_subfolders_backup_20261023 IS 'DEPRECATED: backup of 23 Oct 2026 folder rename (96 rows). Unused; to be dropped.';
COMMENT ON TABLE public.tsd_folder_backup_20261023 IS 'DEPRECATED: backup of 23 Oct 2026 folder rename (18 rows). Unused; to be dropped.';