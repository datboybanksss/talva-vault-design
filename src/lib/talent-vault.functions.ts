import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { assertNotQuarantined } from "@/lib/document-quarantine";
import { databaseError } from "./security-errors";
import { createServerFn } from "@tanstack/react-start";
import "@/integrations/supabase/auth-middleware";
import { requireTalentTermsAccepted, requireTalentWritable } from "@/lib/terms-guard";
import { z } from "zod";
import { allowedMimeClaim, documentIsValidated } from "./file-security";
import { MAX_PLAN_DOCUMENT_BYTES } from "./file-validation";
import { privateStoragePathOwned, privateFolderOwned } from "./share-security";

const BUCKET = "talent-private-documents";

async function requireOwnedFolder(
  db: SupabaseClient<Database>,
  userId: string,
  folderId: string | null | undefined,
) {
  if (!folderId) return;
  const { data, error } = await db
    .from("talent_private_folders")
    .select("id, user_id, removed_at")
    .eq("id", folderId)
    .eq("user_id", userId)
    .is("removed_at", null)
    .maybeSingle();
  if (error || !privateFolderOwned(data, userId))
    throw new Error("That folder is no longer available in your private vault.");
}

/**
 * List the caller's private folder tree + documents.
 */
export const listPrivateVault = createServerFn({ method: "GET" })
  .middleware([requireTalentTermsAccepted])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    const [foldersRes, docsRes] = await Promise.all([
      supabase
        .from("talent_private_folders")
        .select("id, parent_id, name, icon, tone, sort_order, created_at")
        .eq("user_id", userId)
        .is("removed_at", null)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      supabase
        .from("talent_private_documents")
        .select(
          "id, folder_id, name, storage_path, mime_type, size_bytes, reminder_at, expires_at, notes, pending_review, created_at, updated_at, validated_at, quarantine_reason",
        )
        .eq("user_id", userId)
        .or("validated_at.not.is.null,quarantine_reason.not.is.null")
        .order("created_at", { ascending: false }),
    ]);

    if (foldersRes.error) throw databaseError(foldersRes.error);
    if (docsRes.error) throw databaseError(docsRes.error);
    return { folders: foldersRes.data ?? [], documents: docsRes.data ?? [] };
  });

const CreateFolderInput = z.object({
  name: z.string().trim().min(1).max(120),
  parent_id: z.string().uuid().nullable().optional(),
  icon: z.string().trim().max(40).nullable().optional(),
  tone: z.string().trim().max(20).nullable().optional(),
});

export const createPrivateFolder = createServerFn({ method: "POST" })
  .middleware([requireTalentWritable])
  .inputValidator((input: unknown) => CreateFolderInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const parentFilter = supabase
      .from("talent_private_folders")
      .select("sort_order")
      .eq("user_id", userId);
    const { data: maxRow } = await (
      data.parent_id
        ? parentFilter.eq("parent_id", data.parent_id)
        : parentFilter.is("parent_id", null)
    )
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    const nextOrder = (maxRow?.sort_order ?? -1) + 1;

    const { data: row, error } = await supabase
      .from("talent_private_folders")
      .insert({
        user_id: userId,
        parent_id: data.parent_id ?? null,
        name: data.name,
        icon: data.icon ?? null,
        tone: data.tone ?? null,
        sort_order: nextOrder,
      })
      .select("id")
      .single();
    if (error) throw databaseError(error);
    return { id: row.id };
  });

const DeleteFolderInput = z.object({ id: z.string().uuid() });

/**
 * Top-level categories are SOFT-removed (hidden) so they can be restored later
 * from Settings → Manage folders with their documents intact.
 * Subfolders are hard-deleted, but only when they hold no documents and no children.
 */
export const deletePrivateFolder = createServerFn({ method: "POST" })
  .middleware([requireTalentWritable])
  .inputValidator((input: unknown) => DeleteFolderInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: folder } = await supabase
      .from("talent_private_folders")
      .select("id, parent_id, user_id")
      .eq("id", data.id)
      .maybeSingle();
    if (!folder || folder.user_id !== userId) throw new Error("Folder not found.");

    // Top-level category → soft remove (recoverable)
    if (!folder.parent_id) {
      const { error } = await supabase
        .from("talent_private_folders")
        .update({ removed_at: new Date().toISOString() })
        .eq("id", data.id);
      if (error) throw databaseError(error);
      return { ok: true, soft: true };
    }

    // Subfolder → hard delete only when empty
    const { data: children } = await supabase
      .from("talent_private_folders")
      .select("id")
      .eq("user_id", userId)
      .eq("parent_id", data.id)
      .limit(1);
    if ((children ?? []).length > 0) {
      throw new Error("This folder still contains subfolders. Remove those first.");
    }

    const { data: docs } = await supabase
      .from("talent_private_documents")
      .select("id")
      .eq("user_id", userId)
      .eq("folder_id", data.id)
      .limit(1);
    if ((docs ?? []).length > 0) {
      throw new Error("This folder still contains documents. Delete or move them first.");
    }

    const { error } = await supabase.from("talent_private_folders").delete().eq("id", data.id);
    if (error) throw databaseError(error);
    return { ok: true, soft: false };
  });

const CreateUploadUrlInput = z.object({
  file_name: z.string().trim().min(1).max(240),
  folder_id: z.string().uuid().nullable().optional(),
  mime_type: z.string().trim().max(160).nullable().optional(),
  size_bytes: z.number().int().nonnegative().max(MAX_PLAN_DOCUMENT_BYTES).nullable().optional(),
});

/**
 * Mint a signed upload URL for the caller under their own user prefix, then
 * insert the document row (client uploads to the signed URL).
 */
export const createPrivateUploadUrl = createServerFn({ method: "POST" })
  .middleware([requireTalentWritable])
  .inputValidator((input: unknown) => CreateUploadUrlInput.parse(input))
  .handler(async ({ data, context }) => {
    const { userId, supabase } = context;
    await requireOwnedFolder(supabase, userId, data.folder_id);
    if (!allowedMimeClaim(data.mime_type))
      throw new Error(
        "That file type is not supported. Upload a PDF, image, Office document or plain text file.",
      );
    // Plan allowances: size and storage are checked before anything is stored.
    const { assertPlanAllows } = await import("@/lib/plan-allowances.server");
    await assertPlanAllows(supabase, "upload", data.size_bytes);
    const safeName = data.file_name.replace(/[^\w.-]+/g, "_");
    const path = `${userId}/${crypto.randomUUID()}-${safeName}`;

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: signed, error: sErr } = await supabaseAdmin.storage
      .from(BUCKET)
      .createSignedUploadUrl(path);
    if (sErr) throw databaseError(sErr);

    const { data: row, error: iErr } = await supabase
      .from("talent_private_documents")
      .insert({
        user_id: userId,
        folder_id: data.folder_id ?? null,
        name: data.file_name,
        storage_path: path,
        mime_type: null,
        size_bytes: data.size_bytes ?? null,
        validation_pending_since: new Date().toISOString(),
        // Awaiting the filing review; cleared when the review is confirmed.
        pending_review: true,
      })
      .select("id")
      .single();
    if (iErr) throw databaseError(iErr);

    return { document_id: row.id, upload: signed, storage_path: path };
  });

/**
 * TVA-SEC-004: called by the client immediately after the signed-URL PUT
 * completes. The document row already exists (it is created up-front so the
 * signed URL has somewhere to land), so a rejected file must take both the
 * stored object and the row with it.
 */
export const finalisePrivateUpload = createServerFn({ method: "POST" })
  .middleware([requireTalentWritable])
  .inputValidator((input: unknown) => z.object({ document_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { userId, supabase, claims } = context;

    const { data: doc, error } = await supabase
      .from("talent_private_documents")
      .select("id, user_id, name, storage_path, mime_type, validated_at")
      .eq("id", data.document_id)
      .single();
    if (error) throw databaseError(error);
    if (doc.user_id !== userId) throw new Error("Forbidden");
    if (!doc.storage_path) throw new Error("No file attached.");
    if (!privateStoragePathOwned(doc.storage_path, userId))
      throw new Error("That file is not in your private vault.");
    if (doc.validated_at)
      return { ok: true as const, size_bytes: null, allowance_notice: null, ai_note: null };

    const { validateStoredUpload, UploadRejected } = await import("@/lib/file-validation.server");
    const { assertPlanAllows, myPlanRow, noticeAfter, aiPlanNote } =
      await import("@/lib/plan-allowances.server");
    try {
      const plan = await myPlanRow(supabase);
      const result = await validateStoredUpload({
        bucket: BUCKET,
        path: doc.storage_path,
        claimedMime: doc.mime_type,
        ...(plan?.max_file ? { maxBytes: plan.max_file } : {}),
      });
      // Trust the size we measured, not the one the browser reported.
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      try {
        await assertPlanAllows(supabase, "upload", result.sizeBytes);
      } catch (limit) {
        // Over the plan's storage once measured: the new file goes, nothing else does.
        await supabaseAdmin.storage.from(BUCKET).remove([doc.storage_path]);
        await supabase.from("talent_private_documents").delete().eq("id", doc.id);
        throw limit;
      }
      const { error: stampError } = await supabaseAdmin
        .from("talent_private_documents")
        .update({
          size_bytes: result.sizeBytes,
          mime_type: result.mimeType,
          validated_at: new Date().toISOString(),
          validation_pending_since: null,
        })
        .eq("id", doc.id)
        .select("id")
        .single();
      if (stampError) throw new Error("We couldn't finish checking this file. Please try again.");
      const { recordTalentActivity } = await import("@/lib/talent-activity.server");
      await recordTalentActivity(supabase, userId, claims?.email, "vault_document_uploaded", {
        targetId: doc.id,
        targetLabel: doc.name ?? null,
      });
      // Document AI: the uploader's switch is read here, on the server. Off →
      // recorded as skipped and the file is never sent for analysis.
      let aiNote: string | null = null;
      try {
        const { recordUploadAnalysis } = await import("@/lib/document-ai.server");
        const recorded = await recordUploadAnalysis({
          scope: "talent",
          documentId: doc.id,
          uploaderId: userId,
        });
        aiNote = await aiPlanNote(userId, recorded.error_code);
      } catch (e) {
        console.error("[document-ai] could not record analysis", e);
      }
      return {
        ok: true as const,
        size_bytes: result.sizeBytes,
        allowance_notice: await noticeAfter(supabase, "storage"),
        ai_note: aiNote,
      };
    } catch (e) {
      // The object is already removed by validateStoredUpload; drop the row too
      // so the vault never shows a phantom document.
      if (e instanceof UploadRejected) {
        await supabase.from("talent_private_documents").delete().eq("id", doc.id);
        throw databaseError(e);
      }
      throw e;
    }
  });

const DocIdInput = z.object({ id: z.string().uuid() });

export const getPrivateDocumentDownloadUrl = createServerFn({ method: "POST" })
  .middleware([requireTalentTermsAccepted])
  .inputValidator((input: unknown) => DocIdInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: doc } = await supabase
      .from("talent_private_documents")
      .select("id, name, storage_path, user_id, validated_at, quarantine_reason")
      .eq("id", data.id)
      .maybeSingle();
    if (!doc || doc.user_id !== userId) throw new Error("Not found.");
    assertNotQuarantined(doc);
    if (!documentIsValidated(doc))
      throw new Error("This file is still being checked. Please try again shortly.");
    if (!doc.storage_path) throw new Error("No file attached.");
    if (!privateStoragePathOwned(doc.storage_path, userId))
      throw new Error("That file is not in your private vault.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: signed, error } = await supabaseAdmin.storage
      .from(BUCKET)
      .createSignedUrl(doc.storage_path, 60 * 30, { download: doc.name });
    if (error) throw databaseError(error);
    return { url: signed.signedUrl, name: doc.name };
  });

export const deletePrivateDocument = createServerFn({ method: "POST" })
  .middleware([requireTalentWritable])
  .inputValidator((input: unknown) => DocIdInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId, claims } = context;
    const { data: doc } = await supabase
      .from("talent_private_documents")
      .select("id, name, storage_path, user_id")
      .eq("id", data.id)
      .maybeSingle();
    if (!doc || doc.user_id !== userId) throw new Error("Not found.");

    const { data: gone, error } = await supabase
      .from("talent_private_documents")
      .delete()
      .eq("id", data.id)
      .select("id");
    if (error) throw databaseError(error);
    if (!gone || gone.length === 0) {
      throw new Error("This document couldn't be deleted. Refresh the page and try again.");
    }

    if (doc.storage_path) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin.storage.from(BUCKET).remove([doc.storage_path]);
    }
    const { recordTalentActivity } = await import("@/lib/talent-activity.server");
    await recordTalentActivity(supabase, userId, claims?.email, "vault_document_deleted", {
      targetId: doc.id,
      targetLabel: doc.name ?? null,
    });
    return { ok: true };
  });

const MoveDocInput = z.object({
  id: z.string().uuid(),
  folder_id: z.string().uuid().nullable(),
});

export const movePrivateDocument = createServerFn({ method: "POST" })
  .middleware([requireTalentWritable])
  .inputValidator((input: unknown) => MoveDocInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId, claims } = context;
    await requireOwnedFolder(supabase, userId, data.folder_id);
    const { data: moved, error } = await supabase
      .from("talent_private_documents")
      .update({ folder_id: data.folder_id })
      .eq("id", data.id)
      .eq("user_id", userId)
      .select("id");
    if (error) throw databaseError(error);
    if (!moved || moved.length === 0) {
      throw new Error(
        "This document is no longer in your vault, so it couldn't be moved. Refresh the page to see the latest list.",
      );
    }
    const { recordTalentActivity } = await import("@/lib/talent-activity.server");
    await recordTalentActivity(supabase, userId, claims?.email, "vault_document_moved", {
      targetId: data.id,
      detail: { folder_id: data.folder_id },
    });
    return { ok: true };
  });

/**
 * The Private Vault folder taxonomy, read from the database catalogue.
 * Single source of truth shared with the `seed_talent_default_folders`
 * routine — nothing about the taxonomy lives in app code.
 */
export const listTalentVaultCatalogue = createServerFn({ method: "GET" })
  .middleware([requireTalentTermsAccepted])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const [cats, subs] = await Promise.all([
      supabase
        .from("talent_vault_catalogue_categories")
        .select("slug, name, icon, tone, sort_order, is_starter")
        .order("sort_order"),
      supabase
        .from("talent_vault_catalogue_subfolders")
        .select("id, category_slug, parent_name, name, kind, sort_order")
        .order("sort_order"),
    ]);
    if (cats.error) throw databaseError(cats.error);
    if (subs.error) throw databaseError(subs.error);
    return { categories: cats.data ?? [], subfolders: subs.data ?? [] };
  });

const RestoreDefaultInput = z.object({ name: z.string().trim().min(1).max(120) });

/**
 * Restore a default top-level category. If a soft-removed instance exists it is
 * simply un-hidden (documents and subfolders preserved); otherwise the full
 * recommended subfolder set (including "Other") is re-created fresh from the
 * database catalogue.
 */
export const restoreDefaultFolder = createServerFn({ method: "POST" })
  .middleware([requireTalentWritable])
  .inputValidator((input: unknown) => RestoreDefaultInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: cat, error: catErr } = await supabase
      .from("talent_vault_catalogue_categories")
      .select("slug, name, icon, tone, sort_order")
      .eq("name", data.name)
      .maybeSingle();
    if (catErr) throw databaseError(catErr);
    if (!cat) throw new Error("Unknown default category.");

    const { data: subs, error: subErr } = await supabase
      .from("talent_vault_catalogue_subfolders")
      .select("parent_name, name, kind, sort_order")
      .eq("category_slug", cat.slug)
      .order("sort_order");
    if (subErr) throw databaseError(subErr);
    const rowsAll = subs ?? [];

    const { data: existing } = await supabase
      .from("talent_private_folders")
      .select("id, removed_at")
      .eq("user_id", userId)
      .is("parent_id", null)
      .eq("name", cat.name)
      .order("removed_at", { ascending: true, nullsFirst: true })
      .limit(1)
      .maybeSingle();

    if (existing?.id && !existing.removed_at) return { id: existing.id, restored: false };
    if (existing?.id) {
      const { error } = await supabase
        .from("talent_private_folders")
        .update({ removed_at: null })
        .eq("id", existing.id);
      if (error) throw databaseError(error);
      return { id: existing.id, restored: true, unhidden: true };
    }

    const { data: top, error: topErr } = await supabase
      .from("talent_private_folders")
      .insert({
        user_id: userId,
        parent_id: null,
        name: cat.name,
        icon: cat.icon,
        tone: cat.tone,
        sort_order: cat.sort_order,
      })
      .select("id")
      .single();
    if (topErr) throw databaseError(topErr);

    const groups = rowsAll.filter((r) => r.kind === "group" && !r.parent_name);
    let otherOrder = 0;

    if (groups.length) {
      for (const group of groups) {
        const { data: g, error: gErr } = await supabase
          .from("talent_private_folders")
          .insert({
            user_id: userId,
            parent_id: top.id,
            name: group.name,
            sort_order: group.sort_order,
          })
          .select("id")
          .single();
        if (gErr) throw databaseError(gErr);

        const kids = rowsAll
          .filter((r) => r.kind === "folder" && r.parent_name === group.name)
          .map((r) => ({
            user_id: userId,
            parent_id: g.id,
            name: r.name,
            sort_order: r.sort_order,
          }));
        if (kids.length) {
          const { error } = await supabase.from("talent_private_folders").insert(kids);
          if (error) throw databaseError(error);
        }
      }
      otherOrder = 99;
    } else {
      const flat = rowsAll.filter((r) => r.kind === "folder" && !r.parent_name);
      if (flat.length) {
        const { error } = await supabase.from("talent_private_folders").insert(
          flat.map((r) => ({
            user_id: userId,
            parent_id: top.id,
            name: r.name,
            sort_order: r.sort_order,
          })),
        );
        if (error) throw databaseError(error);
        otherOrder = flat[flat.length - 1].sort_order + 1;
      }
    }

    const { error: otherErr } = await supabase
      .from("talent_private_folders")
      .insert({ user_id: userId, parent_id: top.id, name: "Other", sort_order: otherOrder });
    if (otherErr) throw databaseError(otherErr);

    return { id: top.id, restored: true };
  });

// -----------------------------------------------------------------------------
// Copy a Private Vault document to an agency shared folder (talent only)
// -----------------------------------------------------------------------------

const CopyToAgencyInput = z.object({
  document_id: z.string().uuid(),
  talent_link_id: z.string().uuid(),
  folder: z.string().trim().min(1).max(200),
});

/**
 * Agencies the caller can copy a vault document to: every accepted,
 * non-ended link, with that link's shared folders. Private Vault data is
 * never read here — only the agency-side folder list.
 */
export const listVaultCopyTargets = createServerFn({ method: "GET" })
  .middleware([requireTalentTermsAccepted])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: links, error } = await supabase
      .from("agency_talent_links")
      .select("id, agency_id, status, ended_at")
      .eq("talent_user_id", userId)
      .eq("status", "active")
      .is("ended_at", null);
    if (error) throw databaseError(error);
    const rows = links ?? [];
    if (rows.length === 0) return { targets: [] };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: agencies } = await supabaseAdmin
      .from("agencies")
      .select("id, name")
      .in(
        "id",
        rows.map((r) => r.agency_id),
      );
    const agencyName = new Map((agencies ?? []).map((a) => [a.id, a.name]));

    const { data: folders } = await supabaseAdmin
      .from("agency_talent_folders")
      .select("id, talent_link_id, folder_name, sort_order")
      .in(
        "talent_link_id",
        rows.map((r) => r.id),
      )
      .order("sort_order", { ascending: true });

    const { isCopyTargetActive } = await import("@/lib/vault-copy-core");
    return {
      targets: rows.filter(isCopyTargetActive).map((r) => ({
        talent_link_id: r.id,
        agency_id: r.agency_id,
        agency_name: agencyName.get(r.agency_id) ?? "Your agency",
        folders: (folders ?? [])
          .filter((f) => f.talent_link_id === r.id)
          .map((f) => ({ id: f.id, name: f.folder_name })),
      })),
    };
  });

/**
 * Copy a Private Vault document into the agency shared folder. The original
 * stays in the vault, unchanged and private; the copy is independent and
 * follows the shared folder rules from the moment it is created.
 */
export const copyPrivateDocumentToAgency = createServerFn({ method: "POST" })
  .middleware([requireTalentWritable])
  .inputValidator((input: unknown) => CopyToAgencyInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId, claims } = context;

    // 1. The vault document must be the caller's own.
    const { data: doc } = await supabase
      .from("talent_private_documents")
      .select(
        "id, user_id, name, storage_path, mime_type, size_bytes, validated_at, quarantine_reason",
      )
      .eq("id", data.document_id)
      .maybeSingle();
    if (!doc || doc.user_id !== userId) throw new Error("Not found.");
    assertNotQuarantined(doc);
    if (!documentIsValidated(doc))
      throw new Error("This file must finish checking before it can be shared.");
    if (!doc.storage_path) throw new Error("This document has no file attached.");
    if (!privateStoragePathOwned(doc.storage_path, userId))
      throw new Error("That file is not in your private vault.");

    // 2. The link must be the caller's own, accepted and not ended.
    const { data: link } = await supabase
      .from("agency_talent_links")
      .select("id, agency_id, status, ended_at")
      .eq("id", data.talent_link_id)
      .eq("talent_user_id", userId)
      .maybeSingle();
    if (!link) throw new Error("Connection not found.");
    const { isCopyTargetActive, duplicateCopyMessage } = await import("@/lib/vault-copy-core");
    const { data: readUntil } = await supabase.rpc("talent_link_read_until", {
      _link_id: link.id,
    });
    if (!isCopyTargetActive({ ...link, read_until: readUntil })) {
      throw new Error(
        "This connection has ended. Items from this agency are view and download only.",
      );
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // 3. The folder must be one of this link's shared folders.
    const { data: folderRow } = await supabaseAdmin
      .from("agency_talent_folders")
      .select("id, folder_name")
      .eq("talent_link_id", link.id)
      .eq("folder_name", data.folder)
      .maybeSingle();
    if (!folderRow) throw new Error("That folder isn't available for this shared folder.");

    // 4. Duplicate check — same file name already copied to that folder.
    const { data: existing } = await supabaseAdmin
      .from("talent_shared_documents")
      .select("id")
      .eq("talent_link_id", link.id)
      .eq("folder", data.folder)
      .eq("name", doc.name)
      .eq("originator", "talent")
      .is("deleted_at", null)
      .limit(1);
    if ((existing ?? []).length > 0) {
      throw new Error(duplicateCopyMessage(doc.name, data.folder));
    }

    // 5. Copy the file across buckets — the original object is untouched.
    const { validateStoredUpload } = await import("@/lib/file-validation.server");
    const checked = await validateStoredUpload({
      bucket: BUCKET,
      path: doc.storage_path,
      removeOnFailure: false,
    });
    const { data: file, error: dlErr } = await supabaseAdmin.storage
      .from(BUCKET)
      .download(doc.storage_path);
    if (dlErr || !file) throw new Error("The file couldn't be read. Try again.");
    const safe = doc.name.replace(/[^\w.-]+/g, "_");
    const copyPath = `agency/${link.agency_id}/link/${link.id}/vault-copies/${crypto.randomUUID()}-${safe}`;
    const { error: upErr } = await supabaseAdmin.storage
      .from("talent-documents")
      .upload(copyPath, file, {
        contentType: checked.mimeType,
        upsert: false,
      });
    if (upErr) throw databaseError(upErr);

    // 6. Register the copy as a talent-originated shared document.
    const now = new Date().toISOString();
    const { data: shared, error: sErr } = await supabaseAdmin
      .from("talent_shared_documents")
      .insert({
        agency_id: link.agency_id,
        talent_link_id: link.id,
        name: doc.name,
        folder: data.folder,
        status: "filed",
        storage_path: copyPath,
        uploaded_by: userId,
        originator: "talent",
        folder_source: "user",
        pending_review: false,
        copied_from_vault_at: now,
        validated_at: now,
        mime_type: checked.mimeType,
        size_bytes: checked.sizeBytes,
      })
      .select("id")
      .single();
    if (sErr) {
      await supabaseAdmin.storage.from("talent-documents").remove([copyPath]);
      throw databaseError(sErr);
    }

    await supabaseAdmin.from("talent_shared_document_versions").insert({
      document_id: shared.id,
      version_number: 1,
      storage_path: copyPath,
      name: doc.name,
      size_bytes: checked.sizeBytes,
      mime_type: checked.mimeType,
      validated_at: now,
      uploaded_by: userId,
    });

    // 7. Audit — records the copy came from the vault, never its location.
    const { recordTalentActivity } = await import("@/lib/talent-activity.server");
    await recordTalentActivity(supabase, userId, claims?.email, "vault_document_shared", {
      targetId: shared.id,
      targetLabel: doc.name,
      detail: { agency_id: link.agency_id, folder: data.folder, copied_from_vault: true },
    });

    return { ok: true as const, document_id: shared.id };
  });
