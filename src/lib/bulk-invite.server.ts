// Server-only: checks, creates and sends a bulk invite list. Row results come from bulk-invite.ts;
// the database only supplies the facts about each address and creates the whole list in one step.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  bulkBusinessType,
  bulkCounts,
  bulkCreates,
  bulkFullName,
  bulkLookupEmail,
  bulkNeedsDocuments,
  bulkPhone,
  bulkResultLabel,
  classifyBulkRows,
  splitReadyDrafts,
  type BulkFacts,
  type BulkKind,
  type BulkPortal,
  type BulkRow,
  type CheckedRow,
} from "./bulk-invite";
import { friendlyError } from "./friendly-error";
import { databaseError } from "./security-errors";

type Client = SupabaseClient<Database>;
type Actor = { id: string; email: string | null | undefined };
export type BulkScope = { portal: BulkPortal; kind: BulkKind; agencyId: string | null };

/** The invitation exists, but its email did not go out. Same honest wording for every list. */
export const BULK_EMAIL_NOT_DELIVERED =
  "The invitation was created, but the email could not be delivered. Resend it or copy the invite link from Invitations.";
const CHUNK = 5;

export async function checkBulkRows(scope: BulkScope, rows: BulkRow[]): Promise<CheckedRow[]> {
  const emails = [...new Set(rows.map((r) => bulkLookupEmail(r.email)).filter(Boolean))];
  const facts = new Map<string, BulkFacts>();
  if (emails.length) {
    const { data, error } = await supabaseAdmin.rpc("bulk_invite_facts", {
      _portal: scope.portal,
      _kind: scope.kind,
      // The function ignores the agency for Admin lists.
      _agency: scope.agencyId as string,
      _emails: emails,
    });
    if (error) throw databaseError(error);
    for (const f of data ?? []) facts.set(f.email, f);
  }
  return classifyBulkRows(scope.portal, scope.kind, rows, (email) => facts.get(email));
}

export async function createBulkBatch(
  scope: BulkScope,
  actor: Actor,
  input: {
    fileName: string;
    rows: BulkRow[];
    expiryDays: number;
    folderMode: "standard" | "custom";
    folderSelection: Json;
  },
) {
  // Checked again here, so what is created always matches what the server would show now.
  const checked = await checkBulkRows(scope, input.rows);
  if (!checked.some((r) => bulkCreates(r.result)))
    throw new Error("No row in this list is ready to invite.");
  const counts = bulkCounts(checked);
  const payload = checked.map((r) => {
    const create = bulkCreates(r.result);
    const type = bulkBusinessType(r.business_type);
    return {
      row_no: r.row_no,
      name: scope.kind === "agency" ? r.agency_name : bulkFullName(r),
      email: r.email,
      result: r.result,
      create,
      reason: create ? null : r.reason || bulkResultLabel(scope.kind, r.result),
      business_type: type,
      contact_person: scope.kind === "agency" ? bulkFullName(r) : null,
      phone: scope.kind === "agency" ? bulkPhone(r.phone) : null,
      needs_documents: create && scope.kind === "agency" && !!type && bulkNeedsDocuments(type),
    };
  });
  const { data: batchId, error } = await supabaseAdmin.rpc("bulk_invite_create", {
    _portal: scope.portal,
    _kind: scope.kind,
    _agency: scope.agencyId as string,
    _actor: actor.id,
    _actor_email: actor.email ?? "",
    _file: input.fileName,
    _counts: counts,
    _rows: payload,
    _expiry_days: input.expiryDays,
    _folder_mode: input.folderMode,
    _folder_selection: input.folderSelection,
  });
  if (error || !batchId) throw databaseError(error ?? { message: "No batch was created." });
  return { batchId: batchId as string, counts };
}

async function setItem(id: string, outcome: "sent" | "failed", reason: string | null) {
  await supabaseAdmin
    .from("invitation_batch_items")
    .update({ outcome, reason, updated_at: new Date().toISOString() })
    .eq("id", id);
}

/** Sends the next few waiting invitations of a list; the screen calls it until none remain. */
export async function sendBulkChunk(supabase: Client, batchId: string, actor: Actor) {
  const { data: batch } = await supabaseAdmin
    .from("invitation_batches")
    .select("id, portal, kind, agency_id")
    .eq("id", batchId)
    .maybeSingle();
  if (!batch) throw new Error("This list could not be found.");
  const { data: items, error } = await supabaseAdmin
    .from("invitation_batch_items")
    .select("id, invitation_id, name")
    .eq("batch_id", batchId)
    .eq("outcome", "pending")
    .order("row_no")
    .limit(CHUNK);
  if (error) throw databaseError(error);
  const send = await import("@/lib/invite-send.server");

  for (const item of items ?? []) {
    try {
      if (!item.invitation_id) throw new Error("This invitation no longer exists.");
      let sent = false;
      if (batch.portal === "admin" && batch.kind === "talent") {
        const { data: inv } = await supabase
          .from("independent_talent_invitations")
          .select("*")
          .eq("id", item.invitation_id)
          .maybeSingle();
        if (!inv) throw new Error("This invitation no longer exists.");
        sent = (await send.sendIndependentTalentDraft(supabase, inv, actor, 14)).email_sent;
      } else if (batch.portal === "agency" && batch.agency_id) {
        const { data: inv } = await supabase
          .from("talent_invitations")
          .select("id, token, email, talent_name, expires_at")
          .eq("id", item.invitation_id)
          .maybeSingle();
        if (!inv) throw new Error("This invitation no longer exists.");
        // Which kind of invitation it really is stays private to the server (Agency T&C §6.3).
        const { data: priv } = await supabaseAdmin
          .from("talent_invite_private")
          .select("kind, link_id")
          .eq("invitation_id", inv.id)
          .maybeSingle();
        const outcome =
          priv?.kind === "link_request" && priv.link_id
            ? `requested:${priv.link_id}`
            : priv?.kind === "inert"
              ? "inert"
              : "no_account";
        sent = await send.emailAgencyTalentInvite(supabase, batch.agency_id, inv, outcome);
      } else {
        await send.finalizeAgencyDraft(supabase, item.invitation_id, { expiry_days: 14 }, actor);
        sent = (await send.emailAgencyInvite(supabase, item.invitation_id, actor)).sent;
      }
      await setItem(item.id, sent ? "sent" : "failed", sent ? null : BULK_EMAIL_NOT_DELIVERED);
    } catch (e) {
      await setItem(item.id, "failed", friendlyError(e, "This invitation could not be sent."));
    }
  }
  const { count } = await supabaseAdmin
    .from("invitation_batch_items")
    .select("id", { count: "exact", head: true })
    .eq("batch_id", batchId)
    .eq("outcome", "pending");
  return { remaining: count ?? 0 };
}

/** Agency drafts of a list with the documents each still needs (from AGENCY_INVITE_SLOTS). */
export async function batchAgencyDrafts(supabase: Client, batchId: string) {
  const { data: invs, error } = await supabase
    .from("agency_invitations")
    .select("id, agency_name, business_type, status")
    .eq("batch_id", batchId)
    .order("created_at");
  if (error) throw databaseError(error);
  const drafts = (invs ?? []).filter((i) => i.status === "draft");
  const ids = drafts.map((d) => d.id);
  const { data: docs, error: docErr } = ids.length
    ? await supabase
        .from("agency_compliance_documents")
        .select("invitation_id, doc_slot")
        .in("invitation_id", ids)
        .not("validated_at", "is", null)
        .is("quarantine_reason", null)
    : { data: [], error: null };
  if (docErr) throw databaseError(docErr);
  const split = splitReadyDrafts(
    drafts.map((d) => ({
      id: d.id,
      agency_name: d.agency_name,
      business_type: d.business_type,
      slots: (docs ?? []).filter((x) => x.invitation_id === d.id).map((x) => x.doc_slot),
    })),
  );
  return { ...split, statusById: new Map((invs ?? []).map((i) => [i.id, i.status as string])) };
}

/** "Send all ready": sends the next few complete drafts and reports the ones still waiting. */
export async function sendReadyAgencyDrafts(supabase: Client, batchId: string, actor: Actor) {
  const { ready, waiting } = await batchAgencyDrafts(supabase, batchId);
  const send = await import("@/lib/invite-send.server");
  let sent = 0;
  const failed: Array<{ name: string; reason: string }> = [];
  for (const draft of ready.slice(0, CHUNK)) {
    const { data: item } = await supabaseAdmin
      .from("invitation_batch_items")
      .select("id")
      .eq("batch_id", batchId)
      .eq("invitation_id", draft.id)
      .maybeSingle();
    try {
      await send.finalizeAgencyDraft(supabase, draft.id, { expiry_days: 14 }, actor);
      const ok = (await send.emailAgencyInvite(supabase, draft.id, actor)).sent;
      if (item)
        await setItem(item.id, ok ? "sent" : "failed", ok ? null : BULK_EMAIL_NOT_DELIVERED);
      if (ok) sent += 1;
      else failed.push({ name: draft.agency_name, reason: BULK_EMAIL_NOT_DELIVERED });
    } catch (e) {
      const reason = friendlyError(e, "This invitation could not be sent.");
      // A draft that could not be sent stays a draft, so it is still listed and can be retried.
      failed.push({ name: draft.agency_name, reason });
    }
  }
  return {
    sent,
    failed,
    more: ready.length > CHUNK,
    waiting: waiting.map((w) => ({ id: w.id, name: w.agency_name, missing: w.missing })),
  };
}
