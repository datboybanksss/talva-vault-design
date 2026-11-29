import { getRequest } from "@tanstack/react-start/server";
import { databaseError } from "./security-errors";
import { createServerFn } from "@tanstack/react-start";
import "@/integrations/supabase/auth-middleware";
import { requireTalentTermsAccepted, requireTalentWritable } from "@/lib/terms-guard";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";

/** Shape of loved_one_shares.scope (a JSON column) — the only keys the share writer sets. */
export type ShareScope = { private_folder_ids: string[]; private_document_ids: string[] };

/** Narrows the stored scope JSON; anything that isn't a list of IDs reads as empty. */
export function readShareScope(scope: Json | null | undefined): ShareScope {
  const ids = (v: Json | undefined) =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  if (!scope || typeof scope !== "object" || Array.isArray(scope))
    return { private_folder_ids: [], private_document_ids: [] };
  return {
    private_folder_ids: ids(scope.private_folder_ids),
    private_document_ids: ids(scope.private_document_ids),
  };
}
import { documentIsValidated, isInlineViewable } from "./file-security";
import { shareHasCode, privateStoragePathOwned } from "./share-security";
import { billingLinkReadable, billingDocumentBelongsToLinks } from "./billing-share-core";

const SHARE_LINK_MESSAGE = "We couldn't send this share email. Please try again later.";

async function ensureTalentProfile(supabase: SupabaseClient<Database>, userId: string) {
  const { data } = await supabase
    .from("talent_profiles")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) throw new Error("Talent profile not found.");
  return data.id as string;
}

export const listMyLovedOneShares = createServerFn({ method: "GET" })
  .middleware([requireTalentTermsAccepted])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("loved_one_shares")
      .select(
        "id, loved_one_name, loved_one_email, relationship, expires_at, revoked_at, view_count, last_viewed_at, scope, note, token, created_at, is_active, permission, share_kind, email_sent_at, locked_at, failed_attempts",
      )
      .eq("created_by", userId)
      .order("created_at", { ascending: false });
    if (error) throw databaseError(error);
    return data ?? [];
  });

/**
 * Immutable record of a recipient actually reaching something. Written with the
 * service key (the recipient has no account), read back by the talent who
 * created the share through their own permissions.
 */
async function logShareAccess(
  shareId: string,
  event: "opened" | "view" | "download" | "successful_code",
  extra: { documentId?: string | null; documentName?: string | null } = {},
) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("loved_one_share_access_events").insert({
      share_id: shareId,
      event,
      document_id: extra.documentId ?? null,
      document_name: extra.documentName ?? null,
      ip: getRequest().headers.get("cf-connecting-ip") || getRequest().headers.get("x-real-ip"),
      user_agent: getRequest().headers.get("user-agent"),
    });
    if (error) console.error("[share access log] insert failed", error.code ?? "");
  } catch (e) {
    // Access logging must never block the recipient's access.
    console.error("[share access log] failed", e instanceof Error ? e.message : "");
  }
}

/** Access history for one of the caller's own shares. */
export const listLovedOneShareAccess = createServerFn({ method: "GET" })
  .middleware([requireTalentTermsAccepted])
  .inputValidator((i: unknown) => z.object({ share_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await supabase
      .from("loved_one_share_access_events")
      .select("id, event, document_name, created_at")
      .eq("share_id", data.share_id)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw databaseError(error);
    return rows ?? [];
  });

const CreateShareInput = z.object({
  loved_one_name: z.string().trim().min(1).max(120),
  loved_one_email: z.string().trim().email().max(200),
  relationship: z.string().trim().max(80).optional(),
  days: z.number().int().min(1).max(365).default(30),
  share_kind: z.enum(["folders", "document", "billing"]).default("folders"),
  permission: z.enum(["view", "download"]).default("view"),
  private_folder_ids: z.array(z.string().uuid()).max(200).default([]),
  private_document_ids: z.array(z.string().uuid()).max(200).default([]),
  note: z.string().max(1000).optional(),
  send_email: z.boolean().default(true),
});

export const createLovedOneShare = createServerFn({ method: "POST" })
  .middleware([requireTalentWritable])
  .inputValidator((i: unknown) => CreateShareInput.parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId, claims } = context;
    const talentId = await ensureTalentProfile(supabase, userId);
    const { requirePublicSiteUrl } = await import("@/lib/brand-email");
    const emailOrigin = data.send_email ? requirePublicSiteUrl(SHARE_LINK_MESSAGE) : null;

    const isBilling = data.share_kind === "billing";
    const folderIds = data.share_kind === "document" || isBilling ? [] : data.private_folder_ids;
    const docIds = isBilling
      ? []
      : data.share_kind === "document"
        ? data.private_document_ids.slice(0, 1)
        : data.private_document_ids;
    if (!isBilling && folderIds.length === 0 && docIds.length === 0) {
      throw new Error("Select at least one folder or a document to share.");
    }

    // Ownership gate: every folder/document must belong to the caller. The
    // RLS-scoped client only ever returns the caller's own rows, so a count
    // mismatch means at least one id isn't theirs.
    if (folderIds.length) {
      const { data: owned, error: fErr } = await supabase
        .from("talent_private_folders")
        .select("id")
        .in("id", folderIds)
        .eq("user_id", userId)
        .is("removed_at", null);
      if (fErr) throw databaseError(fErr);
      if ((owned?.length ?? 0) !== new Set(folderIds).size) {
        throw new Error("One or more selected folders aren't available in your vault.");
      }
    }
    if (docIds.length) {
      const { data: owned, error: dErr } = await supabase
        .from("talent_private_documents")
        .select("id")
        .in("id", docIds)
        .eq("user_id", userId)
        .not("validated_at", "is", null);
      if (dErr) throw databaseError(dErr);
      if ((owned?.length ?? 0) !== new Set(docIds).size) {
        throw new Error("One or more selected documents aren't available in your vault.");
      }
    }

    // Plan allowances: a personal share counts when it starts; stopping it does not return it.
    const { assertPlanAllows, noticeAfter } = await import("@/lib/plan-allowances.server");
    await assertPlanAllows(supabase, "personal_share");

    const { generateAccessCode, hashAccessCode } = await import("@/lib/loved-one-access.server");

    const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
    const accessCode = generateAccessCode();
    // Token and code hash are created atomically with the share.
    const expires = new Date(Date.now() + data.days * 86400_000).toISOString();
    const { data: row, error } = await supabase
      .from("loved_one_shares")
      .insert({
        talent_id: talentId,
        token,
        access_code_hash: hashAccessCode(accessCode, token),
        created_by: userId,
        loved_one_name: data.loved_one_name,
        loved_one_email: data.loved_one_email,
        relationship: data.relationship ?? null,
        expires_at: expires,
        note: data.note ?? null,
        permission: data.permission,
        share_kind: data.share_kind,
        scope: { private_folder_ids: folderIds, private_document_ids: docIds },
      })
      .select("id, token")
      .single();
    if (error) throw databaseError(error);

    // ---- Notification email (never contains the access code) ----
    let email: { sent: boolean; reason?: string } = { sent: false, reason: "not_requested" };
    if (data.send_email) {
      const { buildShareEmail, sendShareEmail } = await import("@/lib/loved-one-email.server");
      const { data: prof } = await supabase
        .from("talent_profiles")
        .select("full_name")
        .eq("id", talentId)
        .maybeSingle();
      const origin = emailOrigin;
      const mail = buildShareEmail({
        lovedOneName: data.loved_one_name,
        sharerName: prof?.full_name ?? "A TalVault user",
        link: `${origin}/loved-one/${row.token}`,
        expiresAt: expires,
        itemLabel:
          data.share_kind === "document"
            ? "a document"
            : data.share_kind === "billing"
              ? "quotes and invoices"
              : "documents",
        note: data.note,
      });
      const result = await sendShareEmail(data.loved_one_email, mail);
      email = result.sent ? { sent: true } : { sent: false, reason: result.reason };
      if (result.sent) {
        await supabase
          .from("loved_one_shares")
          .update({ email_sent_at: new Date().toISOString() })
          .eq("id", row.id)
          .eq("created_by", userId);
      }
    }

    const { recordTalentActivity } = await import("@/lib/talent-activity.server");
    await recordTalentActivity(supabase, userId, claims?.email, "vault_document_shared", {
      targetType: "loved_one_share",
      targetId: row.id,
      targetLabel: data.loved_one_name,
      detail: { share_kind: data.share_kind },
    });

    // access_code is returned exactly once — it is never stored in plain text.
    return {
      id: row.id,
      token: row.token,
      access_code: accessCode,
      email,
      allowance_notice: await noticeAfter(supabase, "personal_shares"),
    };
  });

export const revokeLovedOneShare = createServerFn({ method: "POST" })
  .middleware([requireTalentWritable])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("loved_one_shares")
      .update({ revoked_at: new Date().toISOString(), is_active: false })
      .eq("id", data.id)
      .eq("created_by", userId);
    if (error) throw databaseError(error);
    return { ok: true };
  });

/** Mints a brand-new access code for an existing share (old one stops working). */
export const regenerateAccessCode = createServerFn({ method: "POST" })
  .middleware([requireTalentWritable])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: share } = await supabase
      .from("loved_one_shares")
      .select(
        "id, token, talent_id, loved_one_name, loved_one_email, expires_at, revoked_at, is_active",
      )
      .eq("id", data.id)
      .eq("created_by", userId)
      .maybeSingle();
    if (!share) throw new Error("Share not found.");
    if (share.revoked_at || share.is_active === false) {
      throw new Error(
        "This share has been revoked. Reshare with this person to give access again.",
      );
    }
    if (share.expires_at && new Date(share.expires_at).getTime() < Date.now()) {
      throw new Error("This share has expired. Reshare with this person to give access again.");
    }

    const { generateAccessCode, hashAccessCode } = await import("@/lib/loved-one-access.server");
    const accessCode = generateAccessCode();
    const { error } = await supabase
      .from("loved_one_shares")
      .update({
        access_code_hash: hashAccessCode(accessCode, share.token),
        failed_attempts: 0,
        locked_at: null,
      })
      .eq("id", share.id)
      .eq("created_by", userId);
    if (error) throw databaseError(error);

    // Tell the Loved One a new code was issued (the code itself is never sent).
    // Graceful no-op while the sending domain is unverified — the caller is told
    // honestly whether the email actually went out.
    let email: { sent: boolean; reason?: string } = { sent: false, reason: "send_failed" };
    try {
      const { buildRegeneratedCodeEmail } = await import("@/lib/loved-one-email.server");
      const { sendInvitationEmail } = await import("@/lib/invitation-email.server");
      const { requirePublicSiteUrl } = await import("@/lib/brand-email");
      const { data: prof } = share.talent_id
        ? await supabase
            .from("talent_profiles")
            .select("full_name")
            .eq("id", share.talent_id)
            .maybeSingle()
        : { data: null };
      const mail = buildRegeneratedCodeEmail({
        lovedOneName: share.loved_one_name ?? share.loved_one_email,
        sharerName: prof?.full_name ?? "A TalVault user",
        link: `${requirePublicSiteUrl(SHARE_LINK_MESSAGE)}/loved-one/${share.token}`,
        expiresAt: share.expires_at,
      });
      const res = await sendInvitationEmail(
        share.loved_one_email,
        mail,
        `loved-one-regen-${share.id}-${Date.now()}`,
        "loved_one_share",
      );
      email = res.sent ? { sent: true } : { sent: false, reason: res.reason };
      if (res.sent) {
        await supabase
          .from("loved_one_shares")
          .update({ email_sent_at: new Date().toISOString() })
          .eq("id", share.id)
          .eq("created_by", userId);
      }
    } catch {
      email = { sent: false, reason: "send_failed" };
    }

    return { access_code: accessCode, email };
  });

// ---------------- Public (magic link) ----------------

const TokenInput = z.object({ token: z.string().min(20).max(80) });

async function loadShareByToken(token: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: share } = await supabaseAdmin
    .from("loved_one_shares")
    .select(
      "id, talent_id, loved_one_name, loved_one_email, relationship, expires_at, revoked_at, is_active, scope, note, created_at, created_by, access_code_hash, permission, share_kind, failed_attempts, locked_at",
    )
    .eq("token", token)
    .maybeSingle();
  if (!share) return null;
  if (share.revoked_at || share.is_active === false)
    return { ...share, _invalid: "revoked" as const };
  if (new Date(share.expires_at).getTime() < Date.now())
    return { ...share, _invalid: "expired" as const };
  if (share.locked_at) return { ...share, _invalid: "locked" as const };
  return share;
}

/**
 * Resolves a share's folder scope to the folders the recipient may actually
 * see: owner-scoped, not soft-removed, and expanded to include nested
 * subfolders of each shared folder.
 */
export async function resolveShareFolders(scopeFolderIds: string[], owner: string | null) {
  if (!owner || scopeFolderIds.length === 0)
    return { folders: [] as { id: string; name: string }[], folderIds: [] as string[] };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: all } = await supabaseAdmin
    .from("talent_private_folders")
    .select("id, name, parent_id")
    .eq("user_id", owner)
    .is("removed_at", null);
  const rows = all ?? [];
  const byId = new Map(rows.map((f) => [f.id, f]));
  const kept = new Map<string, (typeof rows)[number] | undefined>();
  const queue = scopeFolderIds.filter((id) => byId.has(id));
  while (queue.length) {
    const id = queue.shift();
    if (!id) continue;
    if (kept.has(id)) continue;
    kept.set(id, byId.get(id));
    for (const f of rows) if (f.parent_id === id) queue.push(f.id);
  }
  return {
    folders: Array.from(kept.values()).flatMap((f) => (f ? [{ id: f.id, name: f.name }] : [])),
    folderIds: Array.from(kept.keys()),
  };
}

/**
 * Billing shares expose exactly the set the talent themselves can see — the
 * quotes and invoices their Manager has shared with them. Nothing else in the
 * agency's books is reachable through a Loved One link.
 */
async function loadSharedBilling(talentId: string | null, owner: string | null) {
  if (!talentId) return [];
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const { data: profile } = await supabaseAdmin
    .from("talent_profiles")
    .select("user_id")
    .eq("id", talentId)
    .eq("user_id", owner ?? "")
    .maybeSingle();
  if (!profile?.user_id) return [];

  const { data: allLinks, error: linksError } = await supabaseAdmin
    .from("agency_talent_links")
    .select("id, agency_id, status")
    .eq("talent_user_id", profile.user_id)
    .order("created_at", { ascending: true });
  if (linksError) throw new Error("We couldn't load these shared documents. Please try again.");
  const links: NonNullable<typeof allLinks> = [];
  for (const link of allLinks ?? []) {
    const { data: readUntil, error } = await supabaseAdmin.rpc("talent_link_read_until", {
      _link_id: link.id,
    });
    if (error) throw new Error("We couldn't check access to these documents. Please try again.");
    if (billingLinkReadable({ ...link, read_until: readUntil })) links.push(link);
  }
  if (!links.length) return [];

  const { data: docs } = await supabaseAdmin
    .from("agency_billing_docs")
    .select(
      "id, agency_id, talent_link_id, kind, number, client_name, talent_name, description, issued_at, due_date, currency, notes, status, recipient_address, recipient_vat_number, recipient_email, acceptance_window_days, payment_terms_days",
    )
    .in(
      "talent_link_id",
      links.map((link) => link.id),
    )
    .eq("shared_with_talent", true)
    .order("issued_at", { ascending: false });
  const rows = (docs ?? []).filter((doc) => billingDocumentBelongsToLinks(doc, links));
  if (rows.length === 0) return [];

  const { data: lines } = await supabaseAdmin
    .from("agency_billing_doc_lines")
    .select("doc_id, description, quantity, unit_price_cents, vat_rate_bp, sort_order")
    .in(
      "doc_id",
      rows.map((r) => r.id),
    )
    .order("sort_order", { ascending: true });

  const { data: agencies } = await supabaseAdmin
    .from("agencies")
    .select(
      "id, name, contact_email, phone, country, business_type, billing_address, is_vat_registered, vat_number, main_contact_first_name, main_contact_last_name, main_contact_email, main_contact_phone, accent_color, default_invoice_payment_days, default_quote_acceptance_days, bank_name, bank_account_holder, bank_account_number, bank_branch_code, payment_instructions",
    )
    .in(
      "id",
      links.map((link) => link.agency_id),
    );

  return rows.map((doc) => ({
    doc,
    agency: {
      // Fallback when the agency row is unreadable: same name as before; the other
      // fields were previously absent and are now explicit nulls (renders the same).
      ...(agencies?.find((agency) => agency.id === doc.agency_id) ?? {
        name: "Your manager",
        contact_email: null,
        phone: null,
        country: null,
        business_type: null,
        billing_address: null,
        is_vat_registered: null,
        vat_number: null,
        main_contact_first_name: null,
        main_contact_last_name: null,
        main_contact_email: null,
        main_contact_phone: null,
        accent_color: null,
      }),
      logo_url: null,
    },
    lines: (lines ?? [])
      .filter((l) => l.doc_id === doc.id)
      .map((l) => ({
        description: l.description,
        quantity: Number(l.quantity),
        unit_price_cents: Number(l.unit_price_cents),
        vat_rate_bp: Number(l.vat_rate_bp),
        sort_order: Number(l.sort_order),
      })),
  }));
}

/** Exchanges the access code for a short-lived signed ticket. */
export const unlockLovedOneShare = createServerFn({ method: "POST" })
  .inputValidator((i: unknown) =>
    z
      .object({ token: z.string().min(20).max(80), code: z.string().trim().min(4).max(40) })
      .parse(i),
  )
  .handler(async ({ data }) => {
    // IP-level throttle on top of the per-share failed-attempt lock, so a
    // single caller can't sweep many share tokens (TVA-SEC-006).
    const { guardPublicToken } = await import("@/lib/rate-limit.server");
    const guard = await guardPublicToken({
      bucket: "loved_one_unlock",
      token: data.token,
      perIp: { max: 20, windowSeconds: 600, blockSeconds: 1800 },
      perToken: { max: 12, windowSeconds: 600, blockSeconds: 1800 },
    });
    if (!guard.allowed) return { ok: false as const, reason: "throttled" as const };

    const share = await loadShareByToken(data.token);
    if (!share) return { ok: false as const, reason: "not_found" as const };
    if ("_invalid" in share) return { ok: false as const, reason: share._invalid };
    if (!share.access_code_hash) return { ok: false as const, reason: "no_code_set" as const };

    const { accessCodeMatches, issueTicket, MAX_FAILED_ATTEMPTS } =
      await import("@/lib/loved-one-access.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    if (!accessCodeMatches(data.code, share.access_code_hash, data.token)) {
      const attempts = (share.failed_attempts ?? 0) + 1;
      await supabaseAdmin
        .from("loved_one_shares")
        .update({
          failed_attempts: attempts,
          locked_at: attempts >= MAX_FAILED_ATTEMPTS ? new Date().toISOString() : null,
        })
        .eq("id", share.id);
      return {
        ok: false as const,
        reason: attempts >= MAX_FAILED_ATTEMPTS ? ("locked" as const) : ("bad_code" as const),
        remaining: Math.max(0, MAX_FAILED_ATTEMPTS - attempts),
      };
    }

    await supabaseAdmin.from("loved_one_shares").update({ failed_attempts: 0 }).eq("id", share.id);
    await logShareAccess(share.id, "successful_code");
    return { ok: true as const, ticket: issueTicket(share.id) };
  });

/** Listing fields of a shared private document, as returned to the recipient. */
type SharedListingDoc = {
  id: string;
  name: string;
  folder_id: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  created_at: string;
};

export const getLovedOneShareByToken = createServerFn({ method: "GET" })
  .inputValidator((i: unknown) =>
    TokenInput.extend({ ticket: z.string().max(400).optional() }).parse(i),
  )
  .handler(async ({ data }) => {
    const share = await loadShareByToken(data.token);
    if (!share) return { status: "not_found" as const };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const sharerRes = share.talent_id
      ? await supabaseAdmin
          .from("talent_profiles")
          .select("full_name")
          .eq("id", share.talent_id)
          .maybeSingle()
      : { data: null };
    const sharer = { full_name: sharerRes.data?.full_name ?? "A TalVault user" };
    if ("_invalid" in share) {
      // Only the sharer's name is returned, so the page can say who to ask.
      return { status: share._invalid, sharer, documents: [], folders: [] };
    }

    // Gate: an access code is required and the caller must present a valid ticket.
    const { verifyTicket } = await import("@/lib/loved-one-access.server");
    if (!shareHasCode(share.access_code_hash) || !verifyTicket(data.ticket, share.id)) {
      // Nothing about the documents is returned before the code is accepted.
      return {
        status: "code_required" as const,
        sharer,
        share: { loved_one_name: share.loved_one_name },
        folders: [],
        documents: [],
      };
    }

    const owner = share.created_by as string | null;
    const scope = readShareScope(share.scope);
    const scopeFolderIds = scope.private_folder_ids;
    const docIds = scope.private_document_ids;

    // Every lookup below is owner-scoped, so a share row pointing at someone
    // else's folder or document can never surface their names or metadata.
    const { folders: sharedFolders, folderIds } = await resolveShareFolders(scopeFolderIds, owner);

    const [docsInFolders, singleDocs] = await Promise.all([
      folderIds.length && owner
        ? supabaseAdmin
            .from("talent_private_documents")
            .select("id, name, folder_id, mime_type, size_bytes, created_at")
            .in("folder_id", folderIds)
            .eq("user_id", owner)
            .not("validated_at", "is", null)
        : Promise.resolve({ data: null }),
      docIds.length && owner
        ? supabaseAdmin
            .from("talent_private_documents")
            .select("id, name, folder_id, mime_type, size_bytes, created_at")
            .in("id", docIds)
            .eq("user_id", owner)
            .not("validated_at", "is", null)
        : Promise.resolve({ data: null }),
    ]);

    const folders = { data: sharedFolders };
    const dedup = new Map<string, SharedListingDoc>();
    for (const d of docsInFolders.data ?? []) dedup.set(d.id, d);
    for (const d of singleDocs.data ?? []) dedup.set(d.id, d);

    const billing =
      share.share_kind === "billing"
        ? await loadSharedBilling(share.talent_id, share.created_by)
        : [];

    const { data: counter } = await supabaseAdmin
      .from("loved_one_shares")
      .select("view_count")
      .eq("id", share.id)
      .single();
    await supabaseAdmin
      .from("loved_one_shares")
      .update({
        last_viewed_at: new Date().toISOString(),
        view_count: (counter?.view_count ?? 0) + 1,
      })
      .eq("id", share.id);
    await logShareAccess(share.id as string, "opened");

    return {
      status: "ok" as const,
      share: {
        loved_one_name: share.loved_one_name,
        loved_one_email: share.loved_one_email,
        relationship: share.relationship,
        expires_at: share.expires_at,
        note: share.note,
        permission: share.permission as "view" | "download",
        share_kind: share.share_kind as "folders" | "document" | "billing",
      },
      sharer,
      folders: folders.data ?? [],
      documents: Array.from(dedup.values()),
      billing,
    };
  });

/**
 * Authorises a document for the loved one and returns the same-origin streaming
 * URL. Download is refused server-side when the share is view-only.
 */
export const getLovedOneFileUrl = createServerFn({ method: "POST" })
  .inputValidator((i: unknown) =>
    z
      .object({
        token: z.string().min(20).max(80),
        ticket: z.string().max(400).optional(),
        document_id: z.string().uuid(),
        mode: z.enum(["view", "download"]).default("view"),
      })
      .parse(i),
  )
  .handler(async ({ data }) => {
    const share = await loadShareByToken(data.token);
    if (!share || "_invalid" in share) throw new Error("This link is no longer valid.");

    const { verifyTicket } = await import("@/lib/loved-one-access.server");
    if (!shareHasCode(share.access_code_hash) || !verifyTicket(data.ticket, share.id)) {
      throw new Error("Enter the access code first.");
    }
    if (data.mode === "download" && share.permission !== "download") {
      throw new Error("This share is view-only — downloading isn't permitted.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: doc } = await supabaseAdmin
      .from("talent_private_documents")
      .select("id, name, folder_id, storage_path, user_id, validated_at, mime_type")
      .eq("id", data.document_id)
      .maybeSingle();
    if (!doc || !doc.storage_path) throw new Error("Document not found.");
    if (!documentIsValidated(doc)) throw new Error("This document is not available yet.");
    if (doc.user_id !== share.created_by) throw new Error("Not authorised.");
    if (!privateStoragePathOwned(doc.storage_path, share.created_by))
      throw new Error("Not authorised.");

    const { folderIds } = await resolveShareFolders(
      readShareScope(share.scope).private_folder_ids,
      share.created_by as string | null,
    );
    const docIds = readShareScope(share.scope).private_document_ids;
    const inScope =
      docIds.includes(doc.id) || (doc.folder_id != null && folderIds.includes(doc.folder_id));
    if (!inScope) throw new Error("This document isn't in the share scope.");

    // View-only + a type the browser can't show: nothing is streamed; the
    // page explains instead (the file route refuses it too).
    const previewable = isInlineViewable(doc.mime_type);
    if (data.mode === "view" && share.permission !== "download" && !previewable) {
      return { url: null, name: doc.name, previewable: false as const };
    }

    await logShareAccess(share.id as string, data.mode, {
      documentId: doc.id as string,
      documentName: doc.name as string,
    });

    const params = new URLSearchParams({
      token: data.token,
      doc: doc.id,
      mode: data.mode,
      ...(data.ticket ? { ticket: data.ticket } : {}),
    });
    return {
      url: `/api/public/loved-one-file?${params.toString()}`,
      name: doc.name,
      previewable,
    };
  });
