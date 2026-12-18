- [ ] FINAL REPORTS BUILD (product owner, 29 Nov 2026; no check-ins, one report at the end; no role, permission, two-step, test-flag or account changes):
  - [ ] Part 0 — launch offers + AI usage (built; database change 0045 live; Owner checks done at 1280/390 light/dark, count-from date set and restored, downloads inspected): still to do — docs/rules/memory, full tests, lint, commit, report.
  - [ ] Part 1 — launch sign-up sheet import (Owner, preview Matched / Not eligible with reason / Not found, confirm, re-import, single add/remove with reason, audited) and discount status (Kept, At risk, Lost recorded permanently, Reinstated, For review when sign-in recording was missing); Business, People, Needs attention, "Launch discount" dataset.
  - [ ] Part 2 — Email centre (Settings → Email centre, Reports roles): nine automated emails with exact wording/design, editor with versions and second-admin approval, sending rules, pause-all switch, sent log, messages from People, deep links, stop-reminders with undo. Check notify.talvault.com is verified first; keep automated sending off and say so if not. "We miss you" stays paused.
  - [ ] Part 3 — print every matching People row; fix the orphaned "Onboarding funnel" heading in print.
  - [ ] Part 4 — verify as Owner (every tab 1280/390 light/dark, drill-down parity on all tabs, test sheet import and removal, email acceptance tests to test accounts only), type-check, lint, full tests, build; final report.
- [x] Talent test flags (product owner, 28 Nov 2026; done — eight talent flagged, audited, read back): flag every talent linked to a Test agency and every clearly test-named talent as Test (flag only, audited); read back all talent and agency flags.
# Roadmap
- [x] Reports design fidelity and historical analytics: delivered compact searchable scoped filters, labelled actions/private views, approved tokens/underline tabs, first-record history (13 Jul), deduplicated login history/gap rules, populated analytics tabs and ten CSV/Excel/ZIP datasets. Owner all eight tabs verified 1280/390 light/dark, no overflow/errors/developer wording; downloads inspected email-free. 448 tests passed/5 skipped, lint 0 errors/43 warnings, automatic build OK. Remaining: exact per-number drill-down/section CSV conventions, monthly-spend entry, formatted investor pack, full legacy Launch/People design, complete filter/PDF/export combinations. Blocked classification: Test/test123/test2 stored as Real; flags unchanged as instructed. See docs/reports-historical-design.md. No messaging/role/two-step/account changes.
- [x] Reports follow-up (28 Nov 2026): product owner changed test flags herself (7 changes, all audited; read back, none altered). Plan price entry in Launch admin › Launch settings (Reports Owner only, audited, migration 0044, empty until set) feeding committed monthly revenue and the revenue-by-plan table; printed report now includes every tab in order, landscape, with the filters on the first page; retention at 30/60/90 days confirmed sign-ins only with a test. Real/Test/All drill-down parity re-checked as Owner on Overview, Growth, Agencies and Business. Free-period end dates and launch-discount holders still await the sign-up sheet.
- [x] Reports follow-up (26 Nov 2026): five agency records flagged Test (flag only, audited); older invitation first-send dates restored from the audit trail (17 agency, 19 talent, audited); every figure opens People with exactly the people behind it (drill-down parity checked as Owner on all five analytics tabs, Real/Test/All); every section downloads its own records without emails; monthly spend entry (Owner/Operations, audited, migrations 0042–0043); investor pack PDF; People and Launch admin restyled. Operations/Analyst/Viewer sign-in for spend and downloads not exercised on screen (rules covered by tests and the database check).
- [x] Reports Phase 1 urgent access restoration and implementation: removed broad operational table/storage/RPC/server/shell restrictions; existing five admins still full-edit, Main unchanged. Reports-only permissions, last-Owner access protection, audited Operations assignments, access readiness/timeout/retry, section relationship/event/People/Launch downloads and shared Launch filters, guarded canonical history 0026–0038 and rollback docs completed. Viewer verified all eight tabs/People/timeline/evidence/no downloads and seven non-Reports screens desktop/mobile/light/dark; no horizontal page overflow or page errors. Full suite 441 passed/5 skipped; lint 0 errors/43 existing warnings; automatic build/typecheck OK; authored explicit-any zero (comments/generated excluded). No two-step or Test-account changes; no Phases 2–5.
- [x] Reports Owner assignment (product-owner decision 26 Nov 2026): laranel@outlook.com and admin1@talvault.com are Owners, audited. Final roles: Owner — Israel Noko and both Lara accounts; Operations — Lindo Noko, Omar-Raphael Tabengwa.
- [ ] Reports verification: Owner (laranel@outlook.com) verified on desktop/mobile/light/dark — all eight tabs open without the access hang, People CSV/Excel downloads, email-free by default and emails only when ticked, Reports access page and an audited role change round trip. Operations on-screen sign-in remains unverified (specific-account session needs approval unavailable here); Operations/last-Owner rules pass the database permission tests only.
- [x] Approved sign-in metering implementation: secure session-idempotent completed-login recorder (auth, invitation acceptance and verified-code enrolment), separate successful-code trusted-contact visits, Admin-only SQL aggregates with SAST/prior/Real-Test-All rules, reusable Reports cards and sortable/paged people drawer, all-filtered CSV/print and snapshot integration, email-free raw downloads, guarded migration and deployment/rollback docs. Four unconfirmed profiles remain excluded; no account states or two-step switch changed (confirmed OFF). Full suite: 410 passed / 5 existing skips; 26 focused tests; lint 0 errors / 43 existing warnings; automatic build OK. Existing history retained; no test accounts created or Terms accepted.
- [ ] Sign-in metering verification/deployment: Admin desktop/mobile/light/dark drawer/download checks and actual password/invitation/code/contact-code read-back flows remain unverified. Existing-self session tool reported success but wrote no session file; signed-in helper and documented restore both failed, so only signed-out /auth was reached (no page errors). No substitute/minted Test sessions. Production-scale query-plan checks not completed. Publish the matching app changes: the old published direct login writer is refused by the new guard until upgraded (sign-ins themselves remain usable). Earlier capture is incomplete; rollout timestamp is recorder enablement, not proof every browser was upgraded.
- [x] Invoice-number uniqueness: precheck and final check returned 0 duplicate pairs (all invoices included). Applied `0023_unique_agency_invoice_numbers`: invoice-only per-agency lower(btrim(number)) unique index, including all statuses/deleted records; collision-aware minting skips manual numbers and avoids truncation at 10,000; conversion defaults use the same reservation. databaseError translates only 23505 on this index through the shared exact refusal; contract precheck preserved. Full suite 362 passed / 5 existing skips; lint 0 errors / 43 existing warnings; automatic build OK. Eight database tests use the installed index/mint definitions on isolated temporary rows, including same/different agency, case/spaces, quotes, updates, manual-number skip and counter width; twelve handler/error tests added. Rollback index: `DROP INDEX IF EXISTS public.agency_billing_docs_invoice_number_unique;` Restore prior mint function from migration rollback notes and revert code edits; counters are not rewound. No existing invoices edited, renumbered or removed, and no sessions minted. Simultaneously typing a reserved number can still cause a friendly conflict; counter reservations are not persisted invoices. Authenticated invoice UI not exercised.
- [x] SonarQube batch 2: scoped field labels now have unique useId associations; business/accent/folder captions name groups, Scope is a caption; custom dialog shells add Radix focus trapping, Escape, title naming and opener restoration without changing visible DOM/style scope; upload drop-zone supports Enter/Space; all seven listed page autofocus fields removed (administrator invite is inline, not a dialog). Already-associated/wrapping labels unchanged; missing suspend-agency-dialog file not recreated; remaining quote row-editor autofocus outside C left unchanged. Full suite 342 passed / 5 existing skips; lint 0 errors / 43 existing warnings; automatic build OK. Axe on auth/forgot/reset: no critical/serious or label violations, two existing moderate rules per page (missing main / content outside landmarks), deliberately outside scope. Public before/after screenshots show unchanged layout; forgot-password loses intended autofocus ring, minor background rendering variance. No sessions, generated integration or data changes; signed-in pages not visually exercised. Rollback: revert these code-only edits.
- [x] SonarQube batch 1: five string sorts use localeCompare; listed promise sites use explicit background work or friendly failures; shared caller-specific email checks cap addresses at 254 characters, with linear header/chip parsing and 16 regression tests; both contract parses use Number.parseFloat; imports precede @source; S8776 is Tailwind @utility/theme scoping false positives, unchanged; AlertTitle explicitly renders children. Full suite 340 passed / 5 existing skips; lint 0 errors / 43 existing warnings. Public reset page rendered with Hanken Grotesk, flex styles and no runtime errors; signed-in flows untested, no sessions minted. No schema, generated integration, MFA switch or ESLint config changes. Rollback: revert these code edits; no stored data changes.
- [x] S2245 remediation: contract defaults use existing atomic mint_billing_doc_number counter; same-agency invoice duplicate lookup fails closed; six-character Web Crypto draft labels; skeleton fixed at 70%. Seven focused tests; full suite 324 passed / 5 existing skips; changed-file lint 0 errors / 1 existing refresh warning; automatic build OK. Sweep: 509 source/script files; no eval/new Function, wildcard targets, unchecked message origins or user-content HTML sinks; remaining Math.random only in two test fixtures and untouched generated preview-auth correlation ID. No database/schema changes; rollback is reverting these code edits, not rewinding reserved counter values. Cancelling the dialog may leave a numbering gap. No signed-in session minted or authenticated invoice UI flow exercised.
- [x] Next run 0: full suite 301 passed / 5 existing skips; src lint 0 errors / 43 warnings, other targets 0 / 0; authored explicit-any 0; automatic validation `=== build 2026-10-27T17:36:41Z === build OK`.
- [x] Next run 1: removed safe-space-frames_260825.backup via Storage API, then database_export_25_08_26 bucket; database confirms object_count=0 and bucket_count=0. No backup/copy made.
- [x] Next run 2: single database mfa_enforced switch (OFF here), verified JWT session binding, restrictive table/private-storage policies, global authenticated function gate/allow-list, code-screen redirect, deployment/rollback notes and regressions; final OFF/password-only check. No session minting.

### 27 October — coherent checkpoint after new enforcement request
- Item 2 is not implemented: current password-only behaviour unchanged; `MFA_ENFORCED=false`, no `mfa_enforced` setting row yet. No new MFA policies or allow-list installed. It must ship as one reviewed/tested unit rather than an incomplete gate that can lock users out.
- Previous history scan: 4,050 unique blobs; 0 service-role JWTs, 0 private-key blocks, 0 sk_live/sk_test secret-shaped keys. One password-shaped literal occurs in a historical blacklist guard, not active credentials; no value reproduced. Reference-bearing blobs: service_role 73, SUPABASE_SERVICE 8, password= 74. These are history reference counts, not credential counts. Original temporary scan script is no longer available in this sandbox; findings retained here.
- Warning rules remain 39 react-refresh/only-export-components and 4 react-hooks/exhaustive-deps. No test sessions minted. Authenticated password-only sign-in was not exercised: no approved Test password/session is available.
- [ ] POPIA registration (revised, approved): proof-of-talent-only Admin invites; no talent ID collection/Admin DOB; early/final adult checks and neutral rejection; irreversible legacy erasure without backup; structural rollback; agency onboarding audit only; preserve two-factor.
- [ ] Pre-launch environment files: example added and history scanned; blocked: .gitignore is platform read-only and published environment provenance cannot be verified. Managed .env stays tracked; no untracking attempted.
- [x] Pre-launch raw errors: rescan, direct-display/email-result sanitisation and global function boundary; mappings, stable-code and representative server regressions; original 116-site report unavailable. Protected two-factor sites remain unchanged.
- [x] Final approved bug-fix run: resolve all remaining type-clean-up findings, add focused regressions, and reach zero lint errors without changing two-factor or minting sessions.
- [x] TVA-SEC-112: all invitation wizards use server admin creation; hosted signup already disabled; enabled Google while preserving disable_signup; public signup refusal tested; two unlinked non-test addresses reported.
- [x] TVA-SEC-113: four invitation claim failure branches sanitised with server logs; focused tests pass.
- [x] TVA-SEC-114/115: revoked anonymous/PUBLIC execution on 14 functions; sweep service-only; hourly job active with successful runs; invoker view and admin SELECT policy tested as admin/non-admin in read-only database assertions.
- [x] TVA-SEC-116: confirmation uses actual bundled tokens; desktop/mobile light/dark checked; escaping, POST-only and strict CSP tests pass.
- [ ] TVA-SEC-112/115: real Google existing/new-account OAuth and authenticated admin screen checks require suitable Test Google account / approved Test session; session mint unavailable, no real account substituted.
- [x] TVA-SEC-102/111: derived file types, five-table validation receipts, safe streamed responses, legacy SVG download-only, atomic private-reservation cleanup, folder ownership.
- [x] TVA-SEC-103/104/110: atomic coded shares, fail-closed access, link-ID billing scope, configured email URLs.
- [x] TVA-SEC-105/106/109: escaped POST-only sender verification, exact invite email match, fail-closed public token limits.
- [x] TVA-SEC-107/108: filled seven paused-account policy gaps; raw error throws replaced with logged friendly failures, MFA excluded.
- [x] TVA-SEC-102–111: 62 focused/regression tests pass; zero pause-policy gaps and uncoded active shares; 70 legacy receipts plus two download-only SVGs; public rejection screens checked; preview build OK.
- [x] TVA-SEC-102: daily cleanup queues new unregistered objects in all four upload buckets after 24 hours; preserves pre-rollout files and refuses removal when a document reference exists.
- [ ] TVA-SEC-102: seven legacy rows remain quarantined (three shared, one version, three compliance); unsupported or missing bytes need replacement from their owners, never delete them.
- [ ] TVA-SEC-102–111 deployment and authenticated end-to-end verification — restored frontend/security batch not published; requires user publishing request and a dedicated Test session. Two-factor remains untouched.
- [ ] TVA-SEC-101 deferred — 2FA owned by the live app; requires a new product owner decision before build-level enforcement.
- [x] Revert TVA-SEC-101: restored exact pre-change password-only code/routing; removed public/storage MFA policies and REST guard; retained safe MFA write revokes; 10 regressions pass; preview sign-in renders without errors.
- [ ] Verify dedicated Test talent password sign-in to /talent and direct session table reads — blocked: no Test password available and Test-session mint approval unavailable in this context; never substitute a real account.
- [x] Pause/Suspend for agencies and talent
- [x] Row actions menu on every Accounts row
- [x] Report why invited agencies appear in Accounts (awaiting Lara decision)
- [x] Fix agency.document-vault.tsx syntax errors (build broken)
- [x] Standing rule: boundary audit — clean (owner-only RLS on private tables + bucket; agency code never reads private tables)
- [x] Feature: talent "Copy to agency shared folder" (server fn, dialog, bell entry, duplicate check, tests)
- [x] Removed talent dashboard expiring list (Agency/Admin had none); KPI counts kept
- [x] Bell coverage verified: same thresholds, talent + agency covered
- [x] Bell deep links + mark-as-read + friendly fallback (talent vault, agency vault, admin)
- [x] Agency talent details page: clickable roster cards + stat links; detail page (breadcrumb, header/actions, contact details, shared folder docs with filters/upload/versions, Q&I in ZAR, activity, tabs); status-aware, server-enforced; reuse Document Vault "folders" view (keep its route); roster subtitle "See your talent, their documents and invitations."
- [x] Talent Vault: shared folder shown nested by category (report + merge proposal awaiting Lara's approval)
- [x] Talent with several agencies: one shared section per agency
- [x] Talent dashboard redesign (To do, Vault summary, Sharing; Budget left out — coming soon)
- [x] Talent portal: agency items only when linked; 'Previously shared with'; one section per agency
- [x] Platform look: shared brand pieces (PageBand, IconTile, EmptyState, tints, FileTypeIcon) + Talent portal applied
- [ ] Platform look: Agency portal (business tone) — next, after Talent report
- [ ] Platform look: Trusted contact portal (warm)
- [ ] Platform look: Admin portal (calm tone)
- [ ] Platform look: shared screens (sign-in, 2FA, activation wizards, Terms gate, error pages, emails)

- [x] Delete two unmatched accounts; quarantine reasons + "Blocked for security" status; Google sign-in off

## Batch: hardening, faster sign-in, onboarding uploads
- [x] A Sign-in speed: one access RPC, 60s cache, background code request
- [ ] A timing per role — blocked: no Test account passwords to time a real sign-in
- [x] B Staged onboarding uploads (talent + agency)
- [x] C1–C4, C6–C9
- [ ] C5 CSP nonces — left unchanged: needs per-request nonce plumbing into the router and hosting-injected scripts would break

## Follow-up fixes
- [x] Corrected onboarding files may replace blocked files with the same name, including post-draft uploads; agency staging flow checked on screen.
- [x] Blocked staged files remain visible and removable after saving a draft; shared state tests pass. Saved-draft/talent and mobile/dark walkthroughs not completed.
- [x] All scheduled app URLs use production; reminder target updated to configured primary host, hook available, secret timestamp unchanged.
- [x] Failed sign-in access lookup discards local session; two tests pass.
- [x] Safe automatic style fixes; 266 tests pass, five environment-dependent checks skipped; automatic type/build checks pass.
- [ ] Remaining lint: 1,031 errors and 43 warnings — 1,028 explicit-any, three protected MFA formatting, 39 refresh and four dependency warnings. Unsafe type/logic refactors and forbidden MFA edits left unchanged.

## Type-safety clean-up (1,028 no-explicit-any) — batch plan
- [x] Batch 1 — Shared components, shells, small utilities, shared/auth/invite/api routes (~115): components/shared/ai-filing-review-modal.tsx (4), onboarding-tour.tsx (8), row-actions-menu.tsx (3), preview-dialog.tsx (1), use-analyse-with-ai.ts (1); components/talent/talent-shell.tsx (8), security-log-panel.tsx (3), agency-relationships-panel.tsx (1), vault-folders-panel.tsx (2); components/admin/admin-shell.tsx (3), account-state-details.tsx (1); lib/account-guard.ts (3), terms-guard.ts (6), admin-print.ts (3), invitation-status.ts (2), onboarded-talent.ts (8), link-notify.server.ts (5), document-ai.server.ts (3), invite-email-check.server.ts (3), admin-invite-email.server.ts (3), invitation-email.server.ts (4), legal-acceptance.server.ts (1), billing-email.server.ts (1), talent-activity.server.ts (1), invite-email-check.functions.ts (1); routes/auth.tsx (3), invite.$token.tsx (2), invite.admin.$token.tsx (2), invite.talent.$token.tsx (3), loved-one.$token.tsx (10), api/public/loved-one-file.ts (2), api/public/hooks/talent-reminders.ts (1), lovable/email/queue/process.ts (5)
- [x] Batch 2 — Talent portal: all 13 files at 0 explicit-any (148 → 0); project 891 → 771; automatic validation: 0 TypeScript errors, build OK; 266 tests pass.
  - Fixed in approved bug-fix run: managerName now uses the actual profile name fields.
- [x] Batch 3 — lib/agency.functions.ts (203 → 0); approved bug fixes resolved the final three typing blockers.
  - Continued run: 136 → 3 explicit-any; project 704 → 571; lint 580 errors / 43 warnings; 266 tests passed / 5 skipped. All remaining sections reviewed; three retained blockers listed below. Batch remains unticked because the approved protected RPC cast alone prevents 0.
  - Queries/filters unchanged. Vault filter-builder generic derives the two existing select types without executing additional queries; one `as Q` preserves the same result projection. Invitation email-preview queryFn made async solely to infer Promise of the talent/staff union after both return types became real; selected function, input and result unchanged.
  - Partial validated run: 203 → 136 explicit-any; project 771 → 704; lint 713 errors / 43 warnings; 266 tests passed / 5 skipped. Typed agency access helpers, notifications, metrics, roster, invitation/staff reads and writes, billing-link resolver, folder/count reads; remaining document operations, billing, settings and audit typing deferred. Batch remains unticked.
  - Automatic validation after the final functional edit: `=== build 2026-10-27T13:17:23Z === build OK`; no TypeScript errors in that entry. No queries restructured and no runtime changes intended.

### Found during type clean-up
- Fixed — Batch 6 northStarPairs checks inert-invitation and document-request errors and throws the existing friendly database error; its sibling document-to-link lookup now does the same.
- Fixed — Batch 6 launch singleton reads use checkRow and return null when missing; array reads use checkRows. Existing parsing, defaults and missing-settings message are preserved.
- Fixed — Batch 7 LaunchReports displays “—” for a null legacy document ID; removed the nullable slice cast.
- Fixed — Batch 5 combined search exhausts stable ID-ordered candidate pages for both types, preserving accent-insensitive matching, result ordering, counts and page size; no fixed total cap.
- Fixed — Batch 5 listAgencyInvitationsPaged validates against the generated invitation_status enum plus “all”; unknown input uses existing friendly parseInput validation before any query; removed enum-filter cast.
- Fixed — Batch 4 invitation dates show “—” when unsent, matching other date displays; removed iso cast.
- Fixed — Batch 4 listAgencyInvitationsMine declares its already-returned stored_status using the generated enum type; removed all three UI intersection casts.
- Fixed — Batch 4 AgencyReminder is a key/snapshot discriminated union; dismissible reminders require both; removed shell dismissal cast without changing dismissal behaviour.
- Fixed — Dashboard manager and document-version uploader names select display_name, first_name, last_name, email; shared profileName helper replaces unknown workarounds. Live version/profile joins confirm names exist; authenticated history UI still requires a dedicated Test session.
- Fixed — Declined responses included; live SQL confirmed new declines exist only in talent_invite_private, so reminders merge agency-scoped completed declines without altering roster state or leaking pending matches. Accepted wording, keys and dismissal behaviour preserved.
- Fixed — attach_talent_invite_private already accepts null; added DEFAULT NULL, regenerated optional argument type, omitted absent email to preserve SQL NULL; removed RPC cast.
- Fixed — Null billing accent resets to the existing TalVault teal preset; shared constant, reset control, typed middleware/update.
- Fixed — UI offers declined/partial; enum extended, both validators aligned, payload uses TablesInsert. Payment recompute and overdue sweep include partial; reports use remaining receipts balance; shared status labels cover billing/PDF views.
- Regression results: 273 passed, 5 environment-dependent skips; agency explicit-any 3 → 0; project 571 → 566; lint 569 errors / 43 warnings (remaining pre-existing findings).
- [ ] Approved bug fixes: authenticated save/reset/version-history/response UI checks — blocked: dedicated QA Test session mint requires unavailable approval. Real requesting-user session not used; no Terms accepted.

## Remaining type-safety batches
- [x] Batch 4 — Agency UI: measured 159 → 0 explicit-any; project 566 → 407. Eleven listed routes plus every components/agency file checked. Final automatic validation: `=== build 2026-10-27T14:02:13Z === build OK` (no TypeScript errors in that entry). Full suite: 273 passed, 5 skipped, 0 failed. Final lint: 410 errors / 43 warnings, all existing outside-batch errors; no batch lint errors.
  - Routes: agency.invitations.tsx, agency.quotes-invoices.tsx, agency.document-vault.tsx, agency.talent.$linkId.tsx, agency.contracts.$id.tsx, agency.talent.index.tsx, agency.invitations.$id.email-preview.tsx, agency.my-account.tsx, agency.index.tsx, agency.talent.invite.tsx, agency.document-requests.tsx.
  - Components checked: agency-profile-panel, agency-read-only, agency-shell, billing-document, billing-period-selector, billing-preview-dialog, billing-reports-panel, billing-sender-card, billing-summary-cards, billing-trend-chart, client-detail-panel, client-picker, clients-panel, document-rules-panel, folder-templates-panel, invoice-payments-dialog, manage-folders-panel, quotes-invoices-settings-panel, recently-deleted-dialog, talent-link-actions, vault-requests-panel (all .tsx).
  - No queries, filters, permissions, validation, messages or UI text changed; no test sessions minted; two-factor and eslint configuration untouched. Settings save now receives the already-populated form as a mutation argument; success retains null if no form exists (that state is unreachable through the existing save UI). Invoice total reads the same document through q.data inside the existing populated branch. Invitation preview narrows talent/staff fields and optional failure detail; absence remains undefined as before.
  - Assertions retained: existing concrete query/row contracts, known selector keys/literal choices, callback-selected invitation payloads, nullable filtered date, optional stored_status runtime contract, and key/snapshot dismissal contract above. No new as any, as unknown as X, as never or eslint-disable. Existing three as never in agency.tsx are outside the eleven listed screen routes and remain untouched.
  - JSON: no changed JSON-column access needed a new parser; settings state uses named BillingSettingsForm, invitations use named payloads, identity/staff/client/document/activity/payment results use server return types or inference. Existing billing Row projection and concrete query assertions remain unchanged rather than restructuring reads.
- [x] Batch 5 — lib/admin.functions.ts: measured 107 → 0 explicit-any (roadmap estimate 110); project 407 → 300. Typed generated clients/middleware, inferred selected rows, named AdminAuditDetail JSON write contract, generated update patches and generic invitation filter results. Full tests: 273 passed / 5 skipped / 0 failed. Authored-source/config/e2e/drizzle lint: 303 errors / 43 warnings, zero batch errors; eslint . timed out, so targets were checked separately.
  - Additional dependent fix: components/admin/admin-shell.tsx retains literal true/false persisted discriminators (two as const annotations) so its existing dismissal branches narrow; no UI or behaviour change.
  - Queries, columns, filters, ordering, paging, permissions, validation and messages unchanged. Query type factories are never called. Dynamic selects use generated Pick contracts via overrideTypes; no additional query executes. No test sessions minted; two-factor files and eslint configuration unchanged (only context typing in existing MFA audit wrappers inside admin.functions.ts).
  - Narrow contracts retained with comments: paired dynamic account label projection; account-row variant fields and update patch; arbitrary existing status input; generic filter projection; agency-only kind-filter method; paired invitation result projection/name fields. Existing concrete primitive/permission/business-type/literal casts remain. No as any, as unknown as X, as never or eslint-disable added. No JSON-column value is read or parsed in this file; audit writes use recursive generated Json through a named object contract.
  - Automatic validation after final code edit: `=== build 2026-10-27T14:42:59Z === build OK`; no TypeScript errors in that entry. Existing 5,000-row search cap and arbitrary-status validator recorded above, not fixed.
- [x] Batch 6 — Admin server + reporting: measured 138 → 0 explicit-any; project 300 → 162 before Batch 7. Files: lib/admin-reporting.functions.ts (41→0), launch-reporting.functions.ts (32→0), terms-acceptance.functions.ts (30→0), ai-filing.functions.ts (13→0), document-settings.functions.ts (11→0), invitation-email.functions.ts (6→0), admin-invite-email.functions.ts (5→0).
  - Generated clients, direct middleware context, inferred query rows, generated update payloads and named selected-row contracts replace any. Existing parseLaunchSettings/parseDocumentSettings helpers receive generated Json without extra casts; their parsing behaviour is unchanged. No new JSON parser or shape validation was needed; audit writes remain inferred JSON-compatible objects.
  - Narrow commented contracts retained: AI filing's two nullable talent-link eq filters; staff email's two nullable agency RPC arguments and audit insert; nullable Terms identity-ID filters and filtered extra agency IDs; Admin reporting's filtered agency-ID lookup; legacy nullable document IDs passed to termsOutstanding; truthy-filtered talent user ID. Dynamic sent-email selection uses a generated Pick plus paired optional name fields via overrideTypes. Existing concrete casts remain, including check<T>'s [] fallback, filtered document IDs, folder row projections and primitive/literal assertions.
  - loadInviteRows now declares its already-returned name field in its return type; the old unknown-to-OfferCandidate cast is removed without mapping or changing returned values. No query split/restructure, filter/column/order/paging/permission/validation/message/UI-text/behaviour change intended. No method detached when casting; no two-factor/eslint-config edits or session minting.
  - Automatic validation was checked after each file/section; final Batch 6 entry `=== build 2026-10-27T14:53:19Z === build OK`. Full-suite and final combined validation results below.
- [x] Batch 7 — Admin UI (~140): routes/admin.administrators.tsx (23), admin.accounts.tsx (17), admin.invitations.new.tsx (12), admin.agencies.$id.tsx (8), admin.audit.tsx (5), admin.quotes-invoices.tsx (5), admin.administrators.$id.email-preview.tsx (4), admin.reporting.tsx (4), admin.index.tsx (3), admin.my-account.tsx (3), admin.talent.$id.tsx (2); components/admin/* (54)
  - Continued this turn: measured batch 137 → 96 explicit-any (unticked). Completed files at zero: routes/admin.reporting.tsx, admin.talent.$id.tsx, admin.audit.tsx, admin.my-account.tsx, admin.quotes-invoices.tsx, admin.index.tsx; components/admin/launch-reports.tsx and talent-invitation-actions.tsx. No half-done file left.
  - Server return/query inference replaces any for rows, exports, callbacks and profile props. Overview search navigation adds explicit to: "." to retain the same route and infer the updater; returned search object is unchanged. Launch record IDs now correctly allow null without changing their values. The legacy document-ID slice keeps its direct call with a documented cast, preserving its existing failure rather than silently fixing it. Audit JSON is only stringified, not shape-interpreted, so no narrowing parser added.
  - Final automatic validation: `=== build 2026-10-27T14:56:47Z === build OK` (no TypeScript errors in that entry). Full tests: 273 passed, 5 skipped, 0 failed. Final lint: src 124 errors / 43 warnings; e2e, drizzle and root TS/JS targets separately 0 errors / 0 warnings; project explicit-any 300 → 121. Completed files have zero lint errors. Remaining Batch 7 files untouched; no behavioural fixes or sessions.
- [x] Batch 8 — Tests and mocks (22): components/shared/ai-filing-review-modal.test.tsx (19), lib/document-quarantine.test.ts (2), lib/account-guard.test.ts (1)


### Final type-safety continuation — 27 October 2026
- Batch 7 finished: remaining 96 → 0 (whole batch 137 → 0 across both runs). This run: routes/admin.administrators.tsx (23→0), admin.accounts.tsx (17→0), admin.invitations.new.tsx (12→0), admin.agencies.$id.tsx (8→0), admin.administrators.$id.email-preview.tsx (4→0); components/admin/agency-invitation-actions.tsx (9→0), combined-invitations-list.tsx (7→0), talent-invite-form.tsx (16→0).
- Batch 8 finished: listed tests 22 → 0: components/shared/ai-filing-review-modal.test.tsx (19→0), lib/document-quarantine.test.ts (2→0), account-guard.test.ts (1→0). Also removed onboarding-staging.test.ts's pre-existing suppressed any (1→0) and its obsolete scoped disable; no new disables.
- Other authored leftovers finished: lib/agency-activation.functions.ts (1→0), invite-claim.functions.ts (2→0). Project ESLint explicit-any 121 → 0. Generated routeTree.gen.ts still contains generator-owned casts, excluded by the existing lint policy and not edited; zero refers to authored project code, not generated output.
- Final automatic validation: `=== build 2026-10-27T15:09:37Z === build OK`, no TypeScript errors in that entry. Full suite: 39 files passed / 1 skipped; 273 tests passed / 5 skipped / 0 failed. Focused filing, quarantine, account-guard and staging tests also passed. No manual build/typecheck and no test-session mint.
- Final lint, separated: src 3 errors / 43 warnings; e2e, drizzle and root TS/JS 0 errors / 0 warnings. Remaining rules: prettier/prettier 3 errors (talent-activation.functions.ts line 21; talent.vault.tsx lines 1137 and 1480), react-refresh/only-export-components 39 warnings, react-hooks/exhaustive-deps 4 warnings. These pre-existing non-any findings are unchanged; no two-factor files or eslint config touched.
- Types: server-return inference for records, pagination and mutations; named CatalogResult/AnalysisResult for filing mocks, generated QuarantineRecord fields for hosted JSON response, unknown input for mock dispatch, minimal recursive Builder for staging. No new interpreted JSON column needs a parser: the hosted response is test API data and retains its existing unchecked JSON behaviour.
- New narrow casts, each commented: administrator stored/select permission strings → AdminPermissionLevel (four); loaded agency handler → non-null agency (one); combined invitation projection → talent/agency row contracts (two, because the server widens type independently of row shape); upload/acceptance error message contracts (three, preserving optional message and exact fallback); dynamic pending-invitation projection → PendingInvitationRow (one via an unknown boundary); isolated middleware test fixture (one via an unknown boundary, method stays attached to its object). No new as any/as never/as unknown as X.
- Retained casts: administrator permission display string; account/combined pagination offset and label-key casts; AccountsSearch computed filter object; invitation BusinessType hydration/form values and slot lookup; Boolean-filtered RowAction[]; existing filing-test DOM element casts; staging-test recorded insert arrays; agency token kind narrowing; literal as const declarations. No method detached for a cast.
- Query selects, filters, sorting, limits, permission checks, validators, error text and UI text unchanged. No query splitting/restructuring. Runtime statements are preserved apart from erased type annotations and equivalent temporary bindings for the loaded-agency and dynamic-query contracts; no intended or observed behaviour change. No new definite runtime bug found; previous deferred bugs above remain untouched. No layout edits or authenticated walkthrough claimed.

### Final approved bug-fix run — 27 October 2026
- Files: lib/agency.functions.ts, admin.functions.ts, admin-reporting.functions.ts, launch-reporting.functions.ts; routes/agency.invitations.tsx; components/agency/agency-shell.tsx and admin/launch-reports.tsx. New focused helpers: lib/query-results.ts, invitation-status-input.ts, invitation-display.ts, proof-display.ts. Formatting only: lib/talent-activation.functions.ts and routes/talent.vault.tsx. Architecture rule recorded in AGENTS.md.
- Tests: lib/final-cleanup-bugs.test.ts adds 12 focused regressions: null/sent dates; server stored_status return; actual dismissal upsert and snapshot reappearance; real typed-client combined-search handler with >5,000 candidates in both types, matching counts/order/page size; reduced server page caps; every generated status and unknown-before-query refusal; inert/request read failures separately; successful request attribution; absent/present singleton settings and existing defaults; search-page/singleton errors; legacy null/present proof IDs. Tests use in-memory HTTP responses, not hosted accounts or session minting.
- Search approach: read 1,000-row ID-ordered ranges until an empty page, advancing by the actual returned length to tolerate a lower server row cap. Existing matching and the later ID filters/counts/newest-first merge/pagination stay unchanged. Every page is error-checked. Trade-off: broad searches still scan all candidates and carry matching IDs into existing filters; no SQL/schema change was needed.
- Casts removed: nullable invitation date; three stored_status UI intersections; reminder dismissal; arbitrary status enum filter; launch []-as-singleton generic; nullable document-ID slice. New casts: only the isolated test context's `{} as object`; generated client, generated enum, named query-result types and inferred server return types elsewhere. No explicit-any, new eslint-disable, detached method, or unsafe double cast.
- Formatting: cleared the three prettier/prettier errors only; two-factor files and eslint config untouched. No hardcoded production rows, inline warning banners, Terms acceptances or test sessions.
- Final automatic validation: `=== build 2026-10-27T15:22:48Z === build OK`; no TypeScript errors in that entry. Full suite: 40 files passed / 1 skipped; 285 tests passed / 5 existing environment-dependent skips / 0 failed. Focused suite: 12 passed.
- Lint checked separately: src 0 errors / 43 warnings; e2e, drizzle, root TS/JS 0 errors / 0 warnings. Warnings: react-refresh/only-export-components 39; react-hooks/exhaustive-deps 4 (left unchanged). Authored project explicit-any stays 0; generated/managed output remains excluded by existing policy.
- All remaining “Found during type clean-up” bug entries are Fixed. No new bugs found. Behaviour changes are limited to the approved missing-date/search/status/error/singleton/null-proof fixes; dismissal and query scopes stay unchanged. Authenticated on-screen checks were not performed, as requested no sessions were minted; prior unrelated roadmap blockers remain open.
- [x] POPIA SARS number removal (27 Oct): talent tax number no longer collected (invite acceptance form + activation validator/write removed); no other collection/display sites existed. DB guard talent_registration_privacy_guard now blocks tax_number and is_provisional_taxpayer writes on talent_profiles (migration 0022_block_talent_tax_number_writes; columns retained, marked DEPRECATED). Existing values NOT erased: 3 of 13 talent profiles hold a tax number — erasure awaits separate approval. Agency-side VAT/tax untouched. Verified: typecheck clean, 317 tests passed / 5 skipped, lint 0 errors.

## Continue and report (29 Nov, 18:36)
- [x] Confirm test sign-up sheet removed, no imported members remain (audited)
- [x] Owner on-screen checks 1280/390 light/dark: Email centre, Messages from People, sheet import, Business offers/discount, Engagement AI, People offer/AI columns
- [x] Drill count = People rows on every tab
- [x] Nine emails render desktop/phone, plain text, merge fallbacks; send-test = to check after email setup
- [x] Type-check, lint, full tests, build; concise report

Still open (waits on the product owner / email setup):
- [ ] Messages from People (compose, large-send approval) — not built; button stays switched off
- [ ] Email sending: dispatch, sent log rows, test send, tracked links, preferences/stop-reminders pages, deep links — waits on the email service and a verified sending domain
- [ ] Real 18 Nov sign-up sheet import — waits on the sheet

## Plan allowances, launch plans and messaging composer (29 Nov, 19:04)
- [x] A/B: plan settings record (Owner-only, audited, effective dates), plan resolution, server-side enforcement (size, storage, personal shares, AI), 80% and limit notices
- [x] C: rename launch groups everywhere (First group member / Founding Member / Founding Member discount)
- [x] D: Reports allowance tracking (Engagement, People, Agencies, Business, Data exports)
- [x] E: Messages from People composer, held queue in Sent log, >25 approval, merge-field chips
- [x] F: verify as Owner with Test accounts, clean up, type-check/lint/tests/build
- [x] G: leaving an agency — moves to Free that day, uploads paused over storage (any plan), notice + held email, "Left agency on / Moved to Free on / Uploads paused" in People, Overview, Agencies, Allowance use dataset
- [ ] To check after email setup / as a talent: the plan card and paused-uploads notice on screen as a Test talent (rules verified in the database); live sending of held messages

## Database clean-ups (7 Dec)
- [x] POPIA: erase remaining talent ID number / tax number / provisional-taxpayer values (migration 0051); no code reads or writes them
- [ ] Drop the three talent_profiles columns and the talent_profiles branch of talent_registration_privacy_guard + trigger talent_profile_no_id_number — waits on Settings → Agent permissions allowing breaking database changes
- [ ] Drop agency_talent_folders_backup_20261023, folder_catalogue_subfolders_backup_20261023, tsd_folder_backup_20261023, folder_rename_migration_log, folder_taxonomy_rename_log, and first the two functions that read the logs (rollback_folder_rename_batch, rollback_folder_taxonomy_rename) — waits on the same permission; no app code, view, trigger or policy on other tables refers to them

## Reports modernisation + agency ID removal (8 Dec)
- [x] Stage 1: comparison polarity, drill side panel, previous-period values, target chips, plan at time of use (migration 0052), visit recording checked, founding places date line
- [x] Stage 2: section menus, setup checklist, tabs + Explore data, Launch admin under Settings, sparklines, one-measure charts, period control, skeletons, sticky header, stacked mobile tables, few-accounts note
- [x] Stage 3: every tab at 1280/390 light/dark, drill-panel counts, Launch admin from Settings, target chip set and removed, tests/type-check/lint/build
- [x] Remove the ID-document requirement from agency onboarding (one shared slot list for screen and server, tests); already-uploaded files kept
- [ ] Not checked on screen: the agency invitation document list (no draft invitation exists to open), each of the nine email previews, plan allowance enforcement as a signed-in Free/Linked/Plus test talent, full PDF print order

## Email opt-out (17 Dec)
- [x] Fixed footer on every welcome, reminder, marketing and administrator-written email (HTML and plain text), link fields filled per recipient; invitation and sign-in code emails say they are always sent
- [x] Email preferences card in Talent and Agency My account (two switches, saved at once, last changed)
- [x] Public /email-preferences page: one-click unsubscribe, undo, manage all, expired/invalid message
- [x] Database: consent record, link keys, get/set functions (migration 0053_email_preferences); People columns and filters, in downloads
- [x] Tests; on-screen checks of the email previews, public page, Agency card and People (1280/390, light/dark)
- [ ] Not checked on screen: the card inside the Talent portal and a switch change saved from a portal card (signing in as a Test talent or Test staff member needs approval that was not available)
- [ ] Password-reset email is sent by the sign-in service's own template, so the "always sent" line is not on it yet
- [ ] Seen while checking, not changed: Agency My account scrolls sideways on a phone (First name / Last name row in the Profile card)
- [ ] Waits on email sending: the sender must fill the footer links per recipient with emailPreferenceLinks + fillEmailLinks

## Quotes & invoices for independent talent (17 Dec) — design for product owner review
- [x] Talent's own quotes, invoices, payments and client book on the shared Quotes & invoices screens (migration 0054_talent_quotes_invoices); agency records untouched
- [x] Allowance: Free and Linked 2 quotes + 2 invoices sent per cycle, Plus unlimited; values in Plan settings; third send refused in the database; resend not counted; sends used and reset date on the page
- [x] Logo and brand colour only on plans that include them (refused in the database and storage for others; contrast check); nothing shown to other plans
- [x] Menu item for independent talent (kept after linking once used), guide in Help, People columns and downloads, Plan settings rows
- [x] Tests; sample-data screenshots at 1280/390, light/dark
- [ ] Not checked signed in as a talent: the page inside the Talent portal with saved records (menu item, Clients and Settings tabs, logo upload, a real send). Signing in as the QA Test talent is not available to the assistant, and Terms may only be accepted on the dedicated Test accounts
- [ ] Not checked: a real email send of a talent quote or invoice
- [ ] Seen, not changed (also on the Agency page): a row's action menu stays open behind the editor it opens, so the next click only closes it
- [ ] Product owner to confirm: who keeps the module after linking (now: talent who opened it while independent); one brand colour rather than several; new lines start at 0% VAT until the talent says they are VAT registered

## A. Remove proof of talent (17 Dec)
- [x] Admin talent invitation: details → review email → send, no document step; no missing-document check on the server or in the database
- [x] Already-attached proof files stay with the invitation as "No longer required"
- [x] Remove all proof-of-talent wording (confirmations, invitation type description, tours, helper text); check agency talent invitations and talent onboarding
- [x] Update e2e spec, README-E2E and unit tests

## B. Bulk invite under Invite (17 Dec)
- [x] Database: source on talent_invitations, invitation_batches, batch_id on the three invitation tables, check/create functions
- [x] Talent list upload (admin and agency): check step, confirm, results file, audit
- [x] Agency list upload (admin): check, drafts with "Documents needed", Send all ready
- [x] Invite choice ("Invite one" / "Upload a list") in Admin and Agency
- [x] Reports: Invitation source filter on the funnel and People
- [x] Tests and on-screen checks
- [ ] Not exercised end to end: confirming a real list (creating and emailing invitations) and Send all ready with a complete draft — needs a go-ahead to create real invitations
- [ ] Open decision: may an agency see which rows became connection requests? (kept neutral, Agency T&C §6.3)
- [ ] Open decision: Reports filter is named "How invited" because "Invitation source" already exists (who invited)

## C. No documents for agency onboarding (17 Dec)
- [x] AGENCY_INVITE_SLOTS empty for Formal and Informal (structure kept); no document step on the New agency invitation; finalize sends without a document check
- [x] Bulk agency upload: every Ready row is invited on confirm; drafts / Send all ready only appear if documents are switched back on
- [x] Wording, tours, helper text, e2e/README-E2E, unit tests
- [x] Phone overflow on Agency My account fixed
- [ ] "No longer required" panel for earlier files not seen on screen: no draft holds files today

## D. Full test pass of everything agreed (17 Dec)
- [x] On-screen pass as Owner at 1280/390, light and dark; 563 tests
- [x] Fixed on the way: row menus now close before their dialog opens; a malformed email-preferences link shows "not valid"
- [ ] Waits on Lara: PUBLIC_SITE_URL is not among the project secrets, so no invitation can be sent from the preview; confirm one send on the published site
- [x] Upgrade wording removed everywhere (decision of 18 Dec)
- [ ] Waits on a Test talent sign-in: Talent portal screens (Quotes & invoices, Email preferences card, plan limits)
- [x] Reports: superseded requests are cancelled and the launch-offer query is faster (18 Dec)

## Quotes & invoices design review (17 Dec 2026)
- [x] Five decisions approved as proposed (recorded in project memory).
- [x] Six fixes: calm teal bars, limit sentence once (preview notice only, no toast), one dialog at a time, one payment reference line, logo always whole, Mark as sent counted and refused like Send (database, tested).
- [ ] Not seen on a real Talent account: sign-in as a Test talent is unavailable, so the Talent screens were checked on a temporary sample page (since removed).

## Proof of talent and bulk invite review (17 Dec 2026)
- [x] Four decisions approved (recorded in project memory).
- [x] Agency card wording, no ID wording on invite forms, First name + Surname on every single invite form, Admin choice screenshot re-taken (name and avatar load about a second after a full page load).
- [x] Agency Invitations list no longer scrolls sideways on a phone.

## Product owner decisions, 18 Dec 2026
- [x] No upgrade wording in limit messages, the uploads-paused notice and its held email (database wording too).
- [x] Plan and allowances card: teal bars at every level.
- [x] Sign-up screens ask for First name and Surname, prefilled from the invitation.
- [x] Quotes & invoices at the limit: Send and Mark as sent dimmed with the inline notice; resend of a counted document stays active.
- [x] Reports: superseded requests cancelled; launch-offer query faster with identical results.
- [ ] Not seen on a real Talent account or a real invitation link: Talent screens were checked on a temporary sample page and sign-up screens with a sample invitation, because the sandbox cannot sign in as a Test talent.

## Queued: completion, Reports accuracy and security review (with addendum)
- [x] Request text and addendum received 18 Dec (see below).

## Completion, Reports accuracy and security review (18 Dec)
- [x] 1. Completion check of every 17–18 Dec request: all ten built; evidence = tests (592 passed), code search and earlier screen checks. Still not seen on a real Test talent/agency sign-in or with a real sent invitation.
- [x] 2. Reports accuracy (all-time period, Real/Test/All): screen, downloads and independent SQL agree. Two things for the product owner: Test 'Agencies onboarded' counts an agency whose status is still Invited (4 vs 3); two real invitations went to an address that is a Test talent's trusted contact, so invited people are 13 + 19 vs 33 in All.
- [ ] 2b. Not done: other periods (30 days etc.), a live sign-in/share/upload on a Test account (no Test sign-in available), Viewer role on screen.
- [x] 3. Security review: fixed formula-safe CSV downloads (csv-safe.ts), direct-call rights on trigger/helper functions (migration security_review_function_grants), size limits on four storage buckets, six library updates.
- [ ] 3b. Open: zod 3 → 4 upgrade (known memory-exhaustion advisory; needs its own tested change); deep code scan must be started from the Lovable editor; two-step sign-in switch is still off by earlier decision.
- [x] Addendum (18 Dec): type limits added to the four document/logo buckets (sizes were already set) and tested; trigger functions already closed to direct calls; mfa_enforced() now signed-in only (read after the password step); Agencies tab and download match the database (3 accepted + 3 invited real, 6 + 5 test) and talent 0 real / 13 test.
- [ ] Addendum: the three 23 Oct backup tables (157, 96 and 18 rows; nothing uses them) are closed off and marked retired, not dropped: deleting tables needs the owner to allow it in Settings -> Agent permissions.
- [ ] For the product owner: 8 Test talent are linked to Real agencies, so 'registered talent' on the Agencies tab is 0 Real + 4 Test but 12 under All.

## Product owner approvals (18 Dec, afternoon)
- [x] Input-checking library upgraded to 4.6.6; same accepted values and wording (zod-messages.test.ts compares old and new); audit clean.
- [x] Test agency "Test" (22 Jul) corrected to accepted with its invitation, audited; Test "Agencies onboarded" is 4 on screen and in SQL (not 3: the corrected agency now counts in both).
- [ ] Six SVG files: they are not agency logos but one TalVault logo file uploaded as test documents (1 in NPI Talent Management's vault from a Test talent, 2 in that Test talent's personal vault, 3 on test agency "test123" onboarding). Already blocked from opening. Waiting for Lara: remove all six documents or leave them blocked.
