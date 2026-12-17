// Server-only: the one send step for each kind of invitation. The single Invite forms and the
// bulk list both call these, so a bulk invitation is the same record and the same email.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/integrations/supabase/types";
import { missingAgencyInviteSlots, type AgencyBusinessType } from "./agency-invite-slots";
import { friendlyError } from "./friendly-error";
import { databaseError } from "./security-errors";

type Client = SupabaseClient<Database>;
type Actor = { id: string; email: string | null | undefined };

/** Admin → independent talent: draft becomes pending and the approved email goes out. */
export async function sendIndependentTalentDraft(
  supabase: Client,
  inv: Tables<"independent_talent_invitations">,
  actor: Actor,
  expiryDays: number,
) {
  if (inv.status !== "draft") throw new Error(`This invitation is already ${inv.status}.`);
  const { assertInviteEmailFree } = await import("@/lib/invite-email-check.server");
  await assertInviteEmailFree({ flow: "admin_talent", email: inv.email, excludeId: inv.id });

  const expires_at = new Date(Date.now() + expiryDays * 86400000).toISOString();
  const { error } = await supabase
    .from("independent_talent_invitations")
    .update({
      status: "pending",
      expires_at,
      last_sent_at: new Date().toISOString(),
      send_count: (inv.send_count ?? 0) + 1,
    })
    .eq("id", inv.id);
  if (error) throw new Error("We couldn't send the invitation. Please try again.");

  // Same renderer and approved wording as the Review email step.
  const { deliverAdminInvite } = await import("@/lib/admin-invite-email.server");
  const { url, result } = await deliverAdminInvite(supabase, "talent", inv.id, actor.id).catch(
    (e: unknown) => ({
      url: null as string | null,
      subject: null,
      result: { sent: false as const, reason: "send_failed" as const, detail: friendlyError(e) },
    }),
  );
  if (result.sent) {
    await supabase
      .from("independent_talent_invitations")
      .update({ email_sent_at: new Date().toISOString() })
      .eq("id", inv.id);
  }
  await supabase.from("admin_audit_log").insert({
    actor_id: actor.id,
    actor_email: actor.email ?? null,
    action: "send_independent_talent_invitation",
    target_type: "independent_talent_invitation",
    target_id: inv.id,
    target_label: inv.talent_name,
    detail: {
      email: inv.email,
      expires_at,
      email_sent: result.sent,
      reason: result.sent ? null : result.reason,
    },
  });
  return { invite_url: url, email_sent: result.sent, reason: result.sent ? null : result.reason };
}

/**
 * Agency → talent: the email that follows attach_talent_invite_private. A connection request,
 * an inert invitation and a new-person invitation all report the same way to the agency.
 */
export async function emailAgencyTalentInvite(
  supabase: Client,
  agencyId: string,
  inv: Pick<Tables<"talent_invitations">, "id" | "token" | "email" | "talent_name" | "expires_at">,
  outcome: string,
): Promise<boolean> {
  let emailSent = false;
  try {
    if (outcome.startsWith("requested:")) {
      // Existing talent account: the connection request email (E5).
      const { emailLinkRequest } = await import("@/lib/link-notify.server");
      emailSent = (await emailLinkRequest(outcome.slice("requested:".length))).sent;
    } else if (outcome === "inert") {
      // Never sent and never acceptable; the outcome mirrors a real send.
      const { simulatedInvitationSend } = await import("@/lib/invitation-email.server");
      emailSent = (await simulatedInvitationSend()).sent;
    } else {
      // E4 — new person.
      const {
        buildInvitationEmail,
        DEFAULT_TALENT_INVITATION_BODY,
        DEFAULT_TALENT_INVITATION_SUBJECT,
      } = await import("@/lib/invitation-email");
      const { sendInvitationEmail } = await import("@/lib/invitation-email.server");
      const { requireInviteLink } = await import("@/lib/brand-email");
      const { fmtLongDate } = await import("@/lib/notice-email");
      const { data: ag } = await supabase
        .from("agencies")
        .select("name")
        .eq("id", agencyId)
        .maybeSingle();
      const mail = buildInvitationEmail({
        variant: "talent",
        subject: DEFAULT_TALENT_INVITATION_SUBJECT,
        body: DEFAULT_TALENT_INVITATION_BODY,
        agencyName: ag?.name ?? null,
        talentName: (inv.talent_name ?? "").split(" ")[0],
        recipientEmail: inv.email,
        inviteUrl: requireInviteLink("talent", inv.token),
        expiryDate: fmtLongDate(inv.expires_at),
      });
      const r = await sendInvitationEmail(
        inv.email,
        mail,
        `talent-invite-${inv.id}`,
        "talent_invitation",
      );
      emailSent = r.sent;
    }
  } catch {
    emailSent = false;
  }
  if (emailSent) {
    await supabase
      .from("talent_invitations")
      .update({ email_sent_at: new Date().toISOString() })
      .eq("id", inv.id);
  }
  return emailSent;
}

/** Admin → agency: checks the documents and contact number, then moves the draft to pending. */
export async function finalizeAgencyDraft(
  supabase: Client,
  id: string,
  input: {
    registered_contact_number?: string | null;
    registered_mobile_number?: string | null;
    expiry_days: number;
  },
  actor: Actor,
) {
  const { data: inv, error: iErr } = await supabase
    .from("agency_invitations")
    .select(
      "id, agency_name, email, business_type, status, registered_contact_number, registered_mobile_number",
    )
    .eq("id", id)
    .single();
  if (iErr) throw databaseError(iErr);
  if (inv.status !== "draft") {
    throw new Error(`Invitation is already ${inv.status}, cannot finalize.`);
  }
  const { assertInviteEmailFree } = await import("@/lib/invite-email-check.server");
  await assertInviteEmailFree({ flow: "admin_agency", email: inv.email, excludeId: inv.id });
  const bt = inv.business_type as AgencyBusinessType | null;
  if (!bt) throw new Error("Business type missing on invitation.");

  // Verify required files are present
  const { data: docs } = await supabase
    .from("agency_compliance_documents")
    .select("doc_slot")
    .eq("invitation_id", id)
    .not("validated_at", "is", null)
    .is("quarantine_reason", null);
  const missing = missingAgencyInviteSlots(
    bt,
    (docs ?? []).map((d) => d.doc_slot),
  );
  if (missing.length > 0) {
    throw new Error(
      `Missing required documents: ${missing.join(", ")}. Upload all before sending.`,
    );
  }
  // Verify required text fields. A bulk draft already holds its number on the record.
  const contact = input.registered_contact_number ?? inv.registered_contact_number;
  const mobile = input.registered_mobile_number ?? inv.registered_mobile_number;
  if (bt === "formal" && !contact?.trim()) {
    throw new Error("Registered business contact number is required.");
  }
  if (bt === "informal" && !mobile?.trim()) {
    throw new Error("Registered mobile number is required.");
  }

  const expiresAt = new Date(Date.now() + input.expiry_days * 24 * 3600 * 1000).toISOString();
  const { data: updated, error: uErr } = await supabase
    .from("agency_invitations")
    .update({
      status: "pending",
      expires_at: expiresAt,
      last_sent_at: new Date().toISOString(),
      registered_contact_number: contact ?? null,
      registered_mobile_number: mobile ?? null,
    })
    .eq("id", id)
    .select()
    .single();
  if (uErr) throw databaseError(uErr);

  await supabase.from("admin_audit_log").insert({
    actor_id: actor.id,
    actor_email: actor.email ?? null,
    action: "finalize_agency_invitation",
    target_type: "invitation",
    target_id: id,
    target_label: inv.agency_name,
    detail: { email: inv.email, expires_at: expiresAt },
  });
  return updated;
}

/** Admin → agency: emails an open invitation with the approved wording and logs the result. */
export async function emailAgencyInvite(supabase: Client, id: string, actor: Actor) {
  const { data: inv, error } = await supabase
    .from("agency_invitations")
    .select("id, email, status")
    .eq("id", id)
    .maybeSingle();
  if (error) throw databaseError(error);
  if (!inv) throw new Error("Invitation not found");
  if (inv.status !== "pending") throw new Error("Only an open invitation can be emailed.");

  // Same renderer and approved wording as the Review email step.
  const { deliverAdminInvite } = await import("@/lib/admin-invite-email.server");
  const { result, subject } = await deliverAdminInvite(supabase, "agency", inv.id, actor.id);

  await supabase.from("admin_audit_log").insert({
    actor_id: actor.id,
    actor_email: actor.email ?? null,
    action: result.sent ? "invitation_email_sent" : "invitation_email_send_failed",
    target_type: "agency_invitation",
    target_id: inv.id,
    target_label: inv.email,
    detail: { subject, reason: result.sent ? null : result.reason },
  });
  return result;
}
