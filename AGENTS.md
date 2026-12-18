<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Product decisions
- Theme: all colours/surfaces/shadows are semantic tokens in `:root` / `.dark` in `src/styles.css`. Why: theming without component rework.

## Technical decisions
- All displayed sharing terminology imports the constants in src/lib/terms.ts; legacy identifiers and URLs remain unchanged. Why: consistent sentence case without breaking existing shares.
- Database change history lives only in `supabase/migrations`; a change applied through another tool is copied there as a guarded, no-op-if-present file with rollback SQL in a comment. Why: one history, never re-applied on the live database.
- Every agency talent invitation creates the same agency-visible rows; whether it is really a connection request to an existing account or an inert (never-acceptable) invitation is stored only in `talent_invite_private`, written by service-role functions and unreadable by agency members, and copied onto `agency_talent_links` only when the talent accepts. Why: Agency T&C §6.3 — no account-existence leaks.
- Post-end/suspension access is decided only in the database: talent reads by talent_link_read_until(), agency writes by agency_is_writable(), staff reads by agency_read_only_until(); one window length (post_end_read_only_years() = talent_post_end_access_years()), used by server code and RLS. Why: one rule, one number.
- Terms acceptances are append-only and stamped by the database trigger legal_acceptances_stamp (hash, time, identity, role, agency, proof reference); server code only passes document, method, IP and user agent, and accepted legal_documents versions are locked by legal_documents_guard. Why: acceptances must prove exactly which text was accepted and can never be altered.
- The Terms gate renders the unmodified stored body with safe Markdown, keys agreement state by document ID/hash, and submits the displayed hash with the UUID. Why: agreement must reset for new text and cannot silently accept a different body.
- Terms acceptance is decided only by public.has_accepted_current_terms() (admins always pass); talent server functions use the requireTalentTermsAccepted middleware, agency ones get the check inside getCallerAgency/callerAgencyId, and RLS adds restrictive "Terms not accepted" write policies via terms_write_allowed(). Why: one rule, enforced on the server and in the database, not only in the portal screen.
- Lifecycle status labels and pill colours come only from statusLabel/statusPillClass in src/lib/status-labels.ts (colours = --st-* tokens), and Admin/Agency row actions only from src/lib/status-actions.ts, which the matching server functions also check. Why: one list logic in every portal, enforced on the server too.
- Filing review provenance: every filed document stores folder_source/expiry_source ('ai' | 'filename' | 'user'); the filename heuristic is never labelled or recorded as AI, and the server accepts 'ai' only for a completed document_ai_analyses row whose values match (checkAiSources in src/lib/document-ai-core.ts). Why: nothing may claim to be AI that isn't.
- Read src/lib/AGENTS.md before changing library code; it includes auth, Document AI and onboarding rules.

- Document preview/filing use DocumentModal (Radix focus, portal-safe tvp tokens); AI preference changes go through syncAiFilingPreference; reminder rules live in document-reminder-core. Why: accessible modals, consistent caches, testable shared rules.

- CI lint is blocking and excludes only managed/generated integration output; unresolved authored-code findings stay enabled. Why: do not hide lint debt or rewrite regenerated files.
- Invitation duplicate-email rules live only in src/lib/invite-email-check.ts (messages, matching) and are enforced by assertInviteEmailFree before every invitation insert/send; agency checks never look outside the caller's agency and agency talent invites never reveal accounts. Why: one message set, no cross-agency leaks.
- Admin invitations render only through CombinedInvitationsList (listCombinedInvitations; type/status options only from src/lib/invitation-filters.ts; agency row actions only from useAgencyInvitationActions), and Admin accounts only through listAccounts with filters in src/lib/account-filters.ts. Why: one list, filtered and paged on the server.
- Reporting rules (launch reports, real/test scope, report scope, Terms reports) live in src/lib/AGENTS.md.
- Reports roles guard only Reports RPCs, downloads, future messaging and access settings; operational Admin functions/RLS retain their existing permissions. Why: report privacy must not revoke platform administration.
- Sign-in metering uses Admin-only SQL aggregates, session-idempotent completed-login recording and separate successful-code contact visits; reusable Reports cards/drawer live outside the page. Why: consistent figures, safe retries and future tab reuse.
- Admin agency/independent-talent invitation emails render only through renderAdminInvite (src/lib/invitation-email.ts) for the Review email preview, send and resend; approved wording and an exact copy of the sent email are stored on the invitation row by deliverAdminInvite. Why: the preview, the sent email and the record can never differ.
- Account Pause/Suspend: transitions, reasons and wording only in src/lib/account-state.ts, applied by changeAccountState; pause (paused_at overlay) is enforced by account_paused() restrictive policies, blockPausedAccounts middleware and an auth ban; suspended talent are read-only via talent_account_writable() plus requireTalentWritable/assertTalentWritable. Why: enforced in database and server; unpausing restores the prior state.
- Quote/invoice client details are synced by the database trigger billing_doc_client_sync: drafts always mirror the linked agency_clients row, leaving draft requires a client, and issued documents keep a frozen client_snapshot. Why: issued documents are a legal record and the rule must hold for every write path.
- Reasons a document action is refused (read-only, ended relationship, talent-owned, retention) come only from src/lib/document-blocks.ts; menus show them via RowAction.disabledReason and the server throws the same text. Confirmations use useConfirm, never window.confirm. Why: one wording, never a silent no-op.
- Document retention is stamped once per document and per version at upload (current_retention_rule) and never recalculated; rule changes, overrides and edits to earlier versions are refused in the database. Why: rules are not retroactive and cannot be overridden.
- Talent-portal agency visibility (active / previously shared / hidden) is decided only by classifyTalentLink in src/lib/talent-links-core.ts via loadTalentLinks; every agency-only talent endpoint and screen uses that list. Why: independent talent must never see agency items, on screen or from the server.
- brand.tsx/tokens: Talent warm, Agency business, Admin calm. Custom dialogs use AccessibleModal's Radix focus/Escape. Why: consistent visuals/access.
- Read src/lib/AGENTS.md before changing auth; two-step enforcement is one database switch (mfa_enforced).
- File access requires server validation; file-security owns MIME/headers and cleanup atomically queues abandoned reservations. Why: client claims and races cannot expose or destroy files.
- Shares insert token/hash together, billing uses owned link IDs, and public limits fail closed. Why: server-enforced access.
- Errors use friendly-error/security-errors and a coded global function boundary; query-results separates singletons and pages. Why: no leaked internals or incomplete figures.
- Billing confirmation bundles theme tokens under strict CSP. Why: no external assets.
- Billing/response contracts use lib's helpers and rules. Why: typed stored data.

- Onboarding uses staging; talent-registration-core checks age/date/slots before Terms and creation, with database copy/privacy guards. Why: no rejected data or ID collection.

- Historical Reports metadata is exposed only through permission-checked Reports functions and the service-only history snapshot; client-safe analytics share date-gap rules and exports. Why: retain operational access and export privacy while using all dated history.

- Input checks use zod 4: ids are `z.guid()` (any 8-4-4-4-12 id, as before the upgrade), default failure sentences come from src/lib/zod-messages.ts (loaded by router, start and the test setup), and route search schemas are passed to validateSearch directly with `.default(v).catch(v)` (no adapter package). Why: the upgrade must not change what is accepted or the wording people see.
