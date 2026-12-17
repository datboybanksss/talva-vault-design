/**
 * Quotes & invoices for independent talent: the plan allowance as the database works
 * it out, and the words shown with it. The numbers live in plan_allowance_versions and
 * the refusal wording in the database function talent_billing_limit_text.
 */
import { z } from "zod";
import { fmtDate } from "./display-dates";
import { allowanceState, type AllowanceState } from "./plan-allowances";

export const BillingPlan = z.object({
  access: z.boolean(),
  plan: z.string().optional(),
  cycle_start: z.string().optional(),
  cycle_end: z.string().optional(),
  quotes_used: z.number().default(0),
  quotes_limit: z.number().nullish(),
  invoices_used: z.number().default(0),
  invoices_limit: z.number().nullish(),
  branding: z.boolean().default(false),
  quotes_message: z.string().nullish(),
  invoices_message: z.string().nullish(),
});
export type BillingPlanType = z.infer<typeof BillingPlan>;

export type SendMeter = {
  key: "quotes" | "invoices";
  label: string;
  used: number;
  limit: number | null;
  text: string;
  percent: number | null;
  state: AllowanceState;
  /** The refusal a further send would get, once the allowance is used. */
  message: string | null;
};

/** Sends used this cycle, one meter each for quotes and invoices. */
export function sendMeters(plan: BillingPlanType): SendMeter[] {
  const meter = (
    key: SendMeter["key"],
    label: string,
    used: number,
    limit: number | null,
    message: string | null,
  ): SendMeter => {
    const state = allowanceState(used, limit);
    return {
      key,
      label,
      used,
      limit,
      state,
      message,
      percent: limit ? Math.min(100, Math.round((used / limit) * 100)) : null,
      text:
        state === "unlimited"
          ? `${used} sent · unlimited`
          : state === "none"
            ? "Not included"
            : `${used} of ${limit} sent`,
    };
  };
  return [
    meter(
      "quotes",
      "Quotes",
      plan.quotes_used,
      plan.quotes_limit ?? null,
      plan.quotes_message ?? null,
    ),
    meter(
      "invoices",
      "Invoices",
      plan.invoices_used,
      plan.invoices_limit ?? null,
      plan.invoices_message ?? null,
    ),
  ];
}

/** "Your allowance resets on 14 Jan 2027." — shown only when an allowance is limited. */
export function resetLine(plan: BillingPlanType): string | null {
  const limited = (plan.quotes_limit ?? null) !== null || (plan.invoices_limit ?? null) !== null;
  return limited && plan.cycle_end ? `Your allowance resets on ${fmtDate(plan.cycle_end)}.` : null;
}

export const DRAFT_NEEDS_SENDING =
  "Send this draft first, or use Mark as sent in the preview if you delivered it yourself.";
export const NO_BILLING_ACCESS = "Quotes & invoices is not available on this account.";
