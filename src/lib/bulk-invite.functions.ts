import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { parseInput } from "@/lib/admin.functions";
import {
  BULK_ROW_LIMIT,
  bulkCounts,
  bulkCreateCount,
  bulkFileProblem,
  bulkInviteAllowed,
  bulkLimitProblem,
  type BulkItem,
  type BulkKind,
  type BulkPortal,
} from "@/lib/bulk-invite";
import { databaseError } from "@/lib/security-errors";

/**
 * Bulk invite ("Upload a list" under Invite). The same check runs for the preview and again
 * before anything is created, so the screen and the server always agree.
 */
type Client = SupabaseClient<Database>;
const text = z.string().max(200).default("");
const rowSchema = z.object({
  row_no: z.number().int().min(1).max(100000),
  first_name: text,
  surname: text,
  email: text,
  agency_name: text,
  business_type: text,
  phone: text,
});
const scopeSchema = {
  portal: z.enum(["admin", "agency"]),
  kind: z.enum(["talent", "agency"]),
};
const listSchema = z.object({
  ...scopeSchema,
  file_name: z.string().trim().min(1).max(255),
  rows: z.array(rowSchema).min(1).max(100000),
});

async function assertAdmin(supabase: Client, userId: string) {
  const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error) throw databaseError(error);
  if (!data) throw new Error("Forbidden: admin only");
}
async function assertAdminCanEdit(supabase: Client, userId: string) {
  await assertAdmin(supabase, userId);
  const { data, error } = await supabase.rpc("can_admin_edit", { _user_id: userId });
  if (error) throw databaseError(error);
  if (!data) throw new Error("Forbidden: view-only administrators cannot perform this action.");
}

/** Who may upload this kind of list, checked on the server for every call. */
async function writeScope(supabase: Client, userId: string, portal: BulkPortal, kind: BulkKind) {
  if (!bulkInviteAllowed(portal, kind))
    throw new Error("Forbidden: only administrators can upload a list of agencies.");
  if (portal === "admin") {
    await assertAdminCanEdit(supabase, userId);
    return { portal, kind, agencyId: null };
  }
  const { writableOwnerAgency } = await import("@/lib/agency-access.server");
  return { portal, kind, agencyId: await writableOwnerAgency(supabase, userId) };
}
function assertList(kind: BulkKind, fileName: string, count: number) {
  const problem = bulkFileProblem(fileName) ?? bulkLimitProblem(kind, count);
  if (problem) throw new Error(problem);
}

/** Step 1 — nothing is saved. */
export const checkBulkInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => parseInput(listSchema, d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const scope = await writeScope(supabase, userId, data.portal, data.kind);
    assertList(data.kind, data.file_name, data.rows.length);
    const { checkBulkRows } = await import("@/lib/bulk-invite.server");
    const rows = await checkBulkRows(scope, data.rows);
    return { rows, counts: bulkCounts(rows), create: bulkCreateCount(rows) };
  });

/** Step 2 — the whole list is created in one go; sending follows in small groups. */
export const createBulkInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    parseInput(
      listSchema.extend({
        expiry_days: z.number().int().min(1).max(60).default(14),
        folder_mode: z.enum(["standard", "custom"]).default("standard"),
        folder_selection: z
          .array(
            z.object({
              name: z.string().min(1).max(120),
              sort_order: z.number().int().min(0),
              retention_years: z.number().int().min(0).max(100).nullable().default(null),
            }),
          )
          .max(200)
          .default([]),
      }),
      d,
    ),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId, claims } = context;
    const scope = await writeScope(supabase, userId, data.portal, data.kind);
    assertList(data.kind, data.file_name, data.rows.length);
    const { createBulkBatch } = await import("@/lib/bulk-invite.server");
    const { batchId, counts } = await createBulkBatch(
      scope,
      { id: userId, email: claims?.email },
      {
        fileName: data.file_name,
        rows: data.rows,
        expiryDays: data.expiry_days,
        folderMode: data.folder_mode,
        folderSelection: data.folder_selection,
      },
    );
    const detail = { file_name: data.file_name, kind: data.kind, rows: data.rows.length, counts };
    if (scope.agencyId) {
      const { recordAgencyAudit } = await import("@/lib/agency-access.server");
      await recordAgencyAudit(supabase, {
        agencyId: scope.agencyId,
        userId,
        email: claims?.email,
        action: "bulk_invite_upload",
        targetType: "invitation_batch",
        targetId: batchId,
        targetLabel: data.file_name,
        detail,
      });
    } else {
      await supabase.from("admin_audit_log").insert({
        actor_id: userId,
        actor_email: claims?.email ?? null,
        action: "bulk_invite_upload",
        target_type: "invitation_batch",
        target_id: batchId,
        target_label: data.file_name,
        detail,
      });
    }
    return { batch_id: batchId };
  });

/** A list the caller may see: row-level security limits it to Admin lists or their own agency's. */
async function readableBatch(supabase: Client, id: string) {
  const { data: batch, error } = await supabase
    .from("invitation_batches")
    .select("id, portal, kind, agency_id, file_name, counts, created_at")
    .eq("id", id)
    .maybeSingle();
  if (error) throw databaseError(error);
  if (!batch) throw new Error("This list could not be found.");
  return { ...batch, portal: batch.portal as BulkPortal, kind: batch.kind as BulkKind };
}

export const sendBulkInviteChunk = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => parseInput(z.object({ batch_id: z.string().uuid() }), d))
  .handler(async ({ data, context }) => {
    const { supabase, userId, claims } = context;
    const batch = await readableBatch(supabase, data.batch_id);
    const scope = await writeScope(supabase, userId, batch.portal, batch.kind);
    if (scope.agencyId !== batch.agency_id) throw new Error("This list could not be found.");
    const { sendBulkChunk } = await import("@/lib/bulk-invite.server");
    return sendBulkChunk(supabase, batch.id, { id: userId, email: claims?.email });
  });

export const getBulkInviteBatch = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => parseInput(z.object({ batch_id: z.string().uuid() }), d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const batch = await readableBatch(supabase, data.batch_id);
    const { data: rows, error } = await supabase
      .from("invitation_batch_items")
      .select("row_no, name, email, result, outcome, reason, invitation_id")
      .eq("batch_id", batch.id)
      .order("row_no")
      .limit(BULK_ROW_LIMIT.talent);
    if (error) throw databaseError(error);
    let items: BulkItem[] = rows ?? [];
    let drafts: Array<{ id: string; name: string; missing: string[] }> = [];
    let ready = 0;
    if (batch.kind === "agency") {
      const { batchAgencyDrafts } = await import("@/lib/bulk-invite.server");
      const d = await batchAgencyDrafts(supabase, batch.id);
      ready = d.ready.length;
      drafts = [
        ...d.ready.map((r) => ({ id: r.id, name: r.agency_name, missing: [] as string[] })),
        ...d.waiting.map((w) => ({ id: w.id, name: w.agency_name, missing: w.missing })),
      ];
      // A draft sent or deleted from its own page is shown as it is now.
      items = items.map((i) => {
        if (i.outcome !== "documents_needed" || !i.invitation_id) return i;
        const status = d.statusById.get(i.invitation_id);
        if (!status)
          return { ...i, outcome: "skipped", reason: "This draft was deleted after the upload." };
        return status === "draft" ? i : { ...i, outcome: "sent", reason: null };
      });
    }
    return {
      batch: {
        id: batch.id,
        portal: batch.portal,
        kind: batch.kind,
        file_name: batch.file_name,
        created_at: batch.created_at,
      },
      items,
      drafts,
      ready,
    };
  });

export const listBulkInviteBatches = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => parseInput(z.object(scopeSchema), d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await supabase
      .from("invitation_batches")
      .select("id, file_name, created_at")
      .eq("portal", data.portal)
      .eq("kind", data.kind)
      .order("created_at", { ascending: false })
      .limit(5);
    if (error) throw databaseError(error);
    return rows ?? [];
  });

/** Admin only: sends every draft of the list whose documents are complete. */
export const sendReadyBulkAgencyDrafts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => parseInput(z.object({ batch_id: z.string().uuid() }), d))
  .handler(async ({ data, context }) => {
    const { supabase, userId, claims } = context;
    await assertAdmin(supabase, userId);
    const batch = await readableBatch(supabase, data.batch_id);
    if (batch.portal !== "admin" || batch.kind !== "agency")
      throw new Error("This list has no agency drafts to send.");
    await writeScope(supabase, userId, "admin", "agency");
    const { sendReadyAgencyDrafts } = await import("@/lib/bulk-invite.server");
    return sendReadyAgencyDrafts(supabase, batch.id, { id: userId, email: claims?.email });
  });
