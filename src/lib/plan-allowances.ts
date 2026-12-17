/**
 * Plans and allowances (Pricing and packaging v2). Pure rules and wording shared by
 * the server, the talent portal and Reports. The numbers live in the database
 * (plan_allowance_versions); nothing here hardcodes an allowance.
 */
import { z } from "zod";
import { fmtDate } from "./display-dates";

export const PLAN_KEYS = ["free", "linked", "plus"] as const;
export type PlanKey = (typeof PLAN_KEYS)[number];
const PLAN_LABEL: Record<string, string> = {
  free: "Free",
  linked: "Linked to an agency",
  plus: "Plus",
  agency: "Agency",
  view_only: "View-only",
};
export const planLabel = (plan: string | null | undefined) =>
  plan ? (PLAN_LABEL[plan] ?? "Not recorded") : "Not applicable";
export const ALLOWANCE_KEYS = ["storage", "personal_shares", "ai", "quotes", "invoices"] as const;
export type AllowanceKey = (typeof ALLOWANCE_KEYS)[number];
export const ALLOWANCE_LABEL: Record<AllowanceKey, string> = {
  storage: "Storage",
  personal_shares: "Personal shares",
  ai: "AI-organised documents",
  quotes: "Quotes sent",
  invoices: "Invoices sent",
};
/** A notice is shown from this share of an allowance. */
export const NEAR_LIMIT_SHARE = 0.8;
export const UPGRADE_NOTE = "Plus is available soon.";

const whole = z.number().int().nonnegative();
export const PlanValues = z.object({
  storage_mb: whole.nullable(),
  storage_flag_mb: whole.nullable(),
  max_file_mb: z.number().int().min(1).max(150),
  personal_shares: whole.nullable(),
  ai_documents: whole.nullable(),
  ai_fair_use: z.boolean(),
  /** Quotes & invoices for independent talent (from 17 Dec 2026); absent on earlier records. */
  quotes_sent: whole.nullable().optional(),
  invoices_sent: whole.nullable().optional(),
  billing_branding: z.boolean().optional(),
});
export type PlanValuesType = z.infer<typeof PlanValues>;
export const PlanAllowances = z.object({
  cycle_days: z.literal(30),
  free: PlanValues,
  linked: PlanValues,
  plus: PlanValues,
});
export type PlanAllowancesType = z.infer<typeof PlanAllowances>;

/** One talent's plan, cycle and use, as the database works it out. */
export const PlanRow = z.object({
  user_id: z.string(),
  registered_at: z.string(),
  base_plan: z.string(),
  plan: z.string(),
  plus_source: z.string().nullable(),
  free_end: z.string().nullable(),
  next_plan: z.string().nullable(),
  cycle_no: z.number(),
  cycle_start: z.string(),
  cycle_end: z.string(),
  storage_used: z.number(),
  storage_limit: z.number().nullable(),
  storage_flagged: z.boolean(),
  max_file: z.number().nullable(),
  shares_used: z.number(),
  shares_limit: z.number().nullable(),
  ai_used: z.number(),
  ai_limit: z.number().nullable(),
  ai_fair_use: z.boolean(),
  near: z.array(z.string()),
  at_limit: z.array(z.string()),
  left_agency_on: z.string().nullish(),
  moved_to_free_on: z.string().nullish(),
  uploads_paused: z.boolean().nullish(),
});
export type PlanRowType = z.infer<typeof PlanRow>;

/** Sizes in the units people use: MB below 1 GB, GB above. */
export function sizeLabel(bytes: number) {
  const mb = bytes / 1048576;
  if (mb >= 1024) return `${Math.round((mb / 1024) * 10) / 10} GB`;
  if (mb >= 1) return `${Math.round(mb * 10) / 10} MB`;
  return bytes > 0 ? "Under 1 MB" : "0 MB";
}
export type AllowanceState = "ok" | "near" | "at" | "unlimited" | "none";
export function allowanceState(used: number, limit: number | null): AllowanceState {
  if (limit === null) return "unlimited";
  if (limit === 0) return "none";
  if (used >= limit) return "at";
  return used >= limit * NEAR_LIMIT_SHARE ? "near" : "ok";
}
export type Meter = {
  key: AllowanceKey;
  label: string;
  used: number;
  limit: number | null;
  text: string;
  percent: number | null;
  state: AllowanceState;
  fairUse: boolean;
};
type Usage = Pick<
  PlanRowType,
  | "storage_used"
  | "storage_limit"
  | "storage_flagged"
  | "shares_used"
  | "shares_limit"
  | "ai_used"
  | "ai_limit"
  | "ai_fair_use"
>;
export function allowanceMeters(row: Usage): Meter[] {
  const meter = (
    key: AllowanceKey,
    used: number,
    limit: number | null,
    show: (n: number) => string,
    fairUse: boolean,
  ): Meter => {
    const state = allowanceState(used, limit);
    return {
      key,
      label: ALLOWANCE_LABEL[key],
      used,
      limit,
      state,
      fairUse,
      percent: limit ? Math.min(100, Math.round((used / limit) * 100)) : null,
      text:
        state === "unlimited"
          ? `${show(used)} used · unlimited`
          : state === "none"
            ? "Not included in this plan"
            : `${show(used)} of ${show(limit ?? 0)}${fairUse ? " (fair use)" : ""}`,
    };
  };
  return [
    meter("storage", row.storage_used, row.storage_limit, sizeLabel, row.storage_flagged),
    meter("personal_shares", row.shares_used, row.shares_limit, String, false),
    meter("ai", row.ai_used, row.ai_limit, String, row.ai_fair_use),
  ];
}
const upgrade = (plan: string) =>
  plan === "plus" ? "" : ` To have more, move to Plus. ${UPGRADE_NOTE}`;
const resets = (row: Pick<PlanRowType, "cycle_end">) => fmtDate(row.cycle_end);
export type LimitCode = "size" | "storage" | "personal_shares" | "ai" | "no_ai";
/** What a person is told when an allowance stops a new action. Nothing existing is affected. */
export function limitMessage(code: LimitCode, row: PlanRowType): string {
  const plan = planLabel(row.plan);
  if (code === "size")
    return `That file is larger than the ${sizeLabel(row.max_file ?? 0)} allowed for one document on the ${plan} plan.${upgrade(row.plan)}`;
  if (code === "storage") return `${pausedNotice(row)} This upload was not added.`;
  if (code === "personal_shares")
    return `You have used all ${row.shares_limit} of your personal shares for this cycle. Your existing shares keep working. You can share again from ${resets(row)}.${upgrade(row.plan)}`;
  if (code === "no_ai")
    return `AI organisation is not part of the ${plan} plan, so this document was filed by its file name. Plus includes AI organisation. ${UPGRADE_NOTE}`;
  return `You have used your ${row.ai_limit} AI-organised documents for this cycle, so this one was filed by its file name. AI organisation is back on ${resets(row)}.${upgrade(row.plan)}`;
}
/** The notice shown once an allowance is 80% used or more, or null when none applies. */
export function allowanceNotice(row: PlanRowType, key: AllowanceKey): string | null {
  const m = allowanceMeters(row).find((x) => x.key === key);
  if (!m || (m.state !== "near" && m.state !== "at") || m.fairUse) return null;
  const used =
    key === "storage"
      ? `${sizeLabel(m.used)} of your ${sizeLabel(m.limit ?? 0)} of storage`
      : key === "personal_shares"
        ? `${m.used} of your ${m.limit} personal shares for this cycle`
        : `${m.used} of your ${m.limit} AI-organised documents for this cycle`;
  const next = key === "storage" ? "" : ` They reset on ${resets(row)}.`;
  return `You have used ${used}.${next}${upgrade(row.plan)}`;
}
/** The plan line a talent sees, including a launch free period. */
/** Storage used against the allowance, with both ways to upload again. Nothing is ever removed. */
export function pausedNotice(
  row: Pick<PlanRowType, "storage_used" | "storage_limit" | "plan">,
): string {
  const full = row.storage_limit !== null && row.storage_used >= row.storage_limit;
  return `${full ? "New uploads are paused: your" : "That file would not fit: your"} vault holds ${sizeLabel(row.storage_used)} and the ${planLabel(row.plan)} plan allows ${sizeLabel(row.storage_limit ?? 0)}. Nothing has been removed, and every document can still be viewed and downloaded. To upload again, remove documents you no longer need${row.plan === "plus" ? "." : ` or move to Plus. ${UPGRADE_NOTE}`}`;
}
export function planSummary(row: PlanRowType): string {
  if (row.plus_source === "launch" && row.free_end)
    return `Plus at no charge until ${fmtDate(row.free_end)}, then ${planLabel(row.next_plan)}`;
  return planLabel(row.plan);
}
