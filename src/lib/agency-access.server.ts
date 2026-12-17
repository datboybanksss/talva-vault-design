// Server-only: the agency owner check for write paths outside agency.functions.ts. Every decision is
// made by the same database functions (is_agency_member, agency_is_writable, has_agency_role) and
// the shared Terms guard, so it cannot drift from the Agency portal's own check.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { databaseError } from "./security-errors";
import { assertTermsAccepted } from "./terms-guard";

type Client = SupabaseClient<Database>;

/** The caller's agency when they are an active owner of a writable agency; throws otherwise. */
export async function writableOwnerAgency(supabase: Client, userId: string): Promise<string> {
  const { data, error } = await supabase
    .from("agency_members")
    .select("agency_id")
    .eq("user_id", userId)
    .eq("suspended", false)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw databaseError(error);
  if (!data) throw new Error("Forbidden: not an agency member");
  const agencyId = data.agency_id;
  const { data: canRead } = await supabase.rpc("is_agency_member", {
    _user_id: userId,
    _agency_id: agencyId,
  });
  if (!canRead) throw new Error("Forbidden: your agency's TalVault access has ended.");
  await assertTermsAccepted(supabase, userId, "agency");
  const { data: writable, error: wErr } = await supabase.rpc("agency_is_writable", {
    _agency_id: agencyId,
  });
  if (wErr) throw databaseError(wErr);
  if (!writable)
    throw new Error(
      "AGENCY_READ_ONLY: your agency's TalVault access has ended. Existing documents are view and download only.",
    );
  const { data: owner, error: oErr } = await supabase.rpc("has_agency_role", {
    _user_id: userId,
    _agency_id: agencyId,
    _role: "owner",
  });
  if (oErr) throw databaseError(oErr);
  if (!owner) throw new Error("Forbidden: only agency owners may perform this action.");
  return agencyId;
}

export async function recordAgencyAudit(
  supabase: Client,
  entry: {
    agencyId: string;
    userId: string;
    email: string | null | undefined;
    action: string;
    targetType: string;
    targetId: string;
    targetLabel: string;
    detail: { [key: string]: Json | undefined };
  },
) {
  await supabase.from("agency_audit_log").insert({
    agency_id: entry.agencyId,
    actor_id: entry.userId,
    actor_email: entry.email ?? null,
    action: entry.action,
    target_type: entry.targetType,
    target_id: entry.targetId,
    target_label: entry.targetLabel,
    detail: entry.detail,
  });
}
