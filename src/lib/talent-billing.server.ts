import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { databaseError } from "./security-errors";
import { BillingPlan, NO_BILLING_ACCESS, type BillingPlanType } from "./talent-billing";

type Db = SupabaseClient<Database>;

/** The caller's Quotes & invoices allowance and whether they have the module at all. */
export async function myBillingPlan(supabase: Db): Promise<BillingPlanType> {
  const { data, error } = await supabase.rpc("my_billing_plan");
  if (error) throw databaseError(error, "Your allowance could not be loaded. Please try again.");
  return BillingPlan.parse(data ?? { access: false });
}

/** Every talent quote and invoice endpoint starts here: independent talent, or one who already uses it. */
export async function assertBillingAccess(supabase: Db, userId: string) {
  const { data, error } = await supabase.rpc("talent_billing_access", { _user: userId });
  if (error) throw databaseError(error);
  if (!data) throw new Error(NO_BILLING_ACCESS);
}

/**
 * The talent's settings joined with the sender details from their own profile. A logo
 * and brand colour are only returned while the plan includes them; otherwise documents
 * use the standard TalVault layout.
 */
export async function loadBillingSettings(supabase: Db, userId: string) {
  const [{ data: profile, error: pErr }, plan] = await Promise.all([
    supabase
      .from("talent_profiles")
      .select(
        "full_name, email, phone_number, address_line1, address_line2, city, province, postal_code, country",
      )
      .eq("user_id", userId)
      .maybeSingle(),
    myBillingPlan(supabase),
  ]);
  if (pErr) throw databaseError(pErr);
  let { data: row, error } = await supabase
    .from("talent_billing_settings")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw databaseError(error);
  if (!row) {
    // First visit: the settings record is what keeps the module after linking to an agency.
    await supabase.from("talent_billing_settings").insert({ user_id: userId });
    ({ data: row, error } = await supabase
      .from("talent_billing_settings")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle());
    if (error) throw databaseError(error);
  }
  const address =
    [
      profile?.address_line1,
      profile?.address_line2,
      profile?.city,
      profile?.province,
      profile?.postal_code,
      profile?.country,
    ]
      .map((part) => part?.trim())
      .filter(Boolean)
      .join(", ") || null;
  let logo_url: string | null = null;
  if (plan.branding && row?.logo_path) {
    const { data: signed } = await supabase.storage
      .from("talent-branding")
      .createSignedUrl(row.logo_path, 3600);
    logo_url = signed?.signedUrl ?? null;
  }
  return {
    id: userId,
    name: profile?.full_name?.trim() || "Your name",
    contact_email: profile?.email ?? null,
    phone: profile?.phone_number ?? null,
    country: profile?.country ?? null,
    business_type: null,
    billing_address: address,
    main_contact_first_name: null,
    main_contact_last_name: null,
    main_contact_email: null,
    main_contact_phone: null,
    is_vat_registered: row?.is_vat_registered ?? false,
    vat_number: row?.vat_number ?? null,
    default_vat_rate_bp: row?.default_vat_rate_bp ?? 0,
    default_quote_acceptance_days: row?.default_quote_acceptance_days ?? 14,
    default_invoice_payment_days: row?.default_invoice_payment_days ?? 30,
    bank_name: row?.bank_name ?? null,
    bank_account_holder: row?.bank_account_holder ?? null,
    bank_account_number: row?.bank_account_number ?? null,
    bank_branch_code: row?.bank_branch_code ?? null,
    payment_instructions: row?.payment_instructions ?? null,
    /** Whether this plan includes a logo and brand colour. */
    branding: plan.branding,
    logo_url,
    accent_color: plan.branding ? (row?.accent_color ?? null) : null,
  };
}

/**
 * Why Send and Mark as sent are dimmed for this document, in the database's own words, or
 * null when it may be sent. A document already counted is never blocked. Reading it records
 * nothing; the refusal itself is still made by assertSendAllowed and the database trigger.
 */
export async function sendBlock(supabase: Db, docId: string): Promise<string | null> {
  const { data, error } = await supabase.rpc("talent_billing_send_block", { _doc: docId });
  if (error) throw databaseError(error, "Your allowance could not be checked. Please try again.");
  return typeof data === "string" && data ? data : null;
}

/** Refuses a first send beyond the allowance, in the database's own words; a resend always passes. */
export async function assertSendAllowed(supabase: Db, docId: string) {
  const { data, error } = await supabase.rpc("talent_billing_send_check", { _doc: docId });
  if (error) throw databaseError(error, "Your allowance could not be checked. Please try again.");
  const verdict = data && typeof data === "object" && !Array.isArray(data) ? data : {};
  if (verdict["allowed"] !== true) {
    const message = verdict["message"];
    throw new Error(typeof message === "string" ? message : "This could not be sent.");
  }
}

export async function logTalentBilling(
  supabase: Db,
  userId: string,
  email: string | null | undefined,
  action: string,
  targetId: string,
  label: string,
  detail: Record<string, string | number | boolean | null | string[]> = {},
) {
  // The audit trail is best-effort: it never blocks the talent's own work.
  await supabase.from("talent_audit_log").insert({
    actor_id: userId,
    actor_email: email ?? null,
    action,
    target_type: "talent_billing_doc",
    target_id: targetId,
    target_label: label,
    detail,
  });
}
