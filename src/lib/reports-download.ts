import { fmtDate, fmtDateTime } from "./display-dates";
import { planLabel } from "./plan-allowances";
import { fairUseFlag, storageCell, usedOf } from "./reports-allowances";
import { SIGN_IN_TYPE_LABEL } from "./sign-in-metering";
import { withoutEmails } from "./report-download";
import type { ReportsPerson } from "./reports-contract";
import { daysLeftLabel, discountLabel, offerGroupLabel } from "./reports-offers-ai";
export const PEOPLE_COLUMNS = [
  "Name",
  "Account type",
  "Agency / Independent",
  "Status",
  "Joined",
  "Stage reached",
  "Last sign-in / visit",
  "Days since",
  "Days active",
  "Sign-ins / visits",
  "Average per week",
  "Documents",
  "Offer group",
  "Free period start",
  "Free period end",
  "Days left",
  "Discount status",
  "Keep-by date",
  "AI use in period",
  "Last AI use",
  "Plan",
  "Plan during free period",
  "Moves to Free on / Becomes view-only on",
  "Cycle start",
  "Cycle end",
  "Storage used / allowance",
  "Personal shares used / allowance",
  "AI documents used / allowance",
  "Allowance status",
  "Left agency on",
  "Moved to Free on",
  "Uploads paused",
  "Reminders",
  "News and offers",
  "Quotes sent",
  "Invoices sent",
  "Quotes sent this cycle / allowance",
  "Invoices sent this cycle / allowance",
];
const sentence = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);
export function peopleCells(p: ReportsPerson, emails = false): (string | number)[] {
  const cells: (string | number)[] = [
    p.name,
    SIGN_IN_TYPE_LABEL[p.account_type],
    p.account_type === "trusted_contact"
      ? "Not applicable"
      : p.agency_names.join(", ") || "Independent",
    sentence(p.status),
    fmtDateTime(p.registered_at, "Not recorded"),
    sentence(p.stage),
    fmtDateTime(p.last_sign_in, "Not recorded"),
    p.days_since_last ?? "Not recorded",
    p.capture_complete || p.active_days > 0 ? p.active_days : "Not tracked",
    p.capture_complete || p.sign_ins > 0 ? p.sign_ins : "Not tracked",
    p.capture_complete ? p.average_per_week : "Not tracked",
    p.documents,
    offerGroupLabel(p.offer_group),
    fmtDateTime(p.free_start, "Not applicable"),
    fmtDateTime(p.free_end, "Not applicable"),
    p.free_end ? daysLeftLabel(p.free_days_left) : "Not applicable",
    discountLabel(p.launch_discount_status),
    fmtDateTime(p.keep_by, "Not applicable"),
    p.ai_analyses ?? "Not applicable",
    fmtDateTime(p.last_ai_use, p.registered ? "Never" : "Not applicable"),
    planLabel(p.plan),
    p.plan_free_period ? planLabel(p.plan_free_period) : "Not applicable",
    p.plan_changes_on
      ? `${p.account_type === "agency_staff" ? "Becomes view-only" : `Moves to ${planLabel(p.plan_next)}`} on ${fmtDate(p.plan_changes_on)}`
      : "Not applicable",
    fmtDate(p.cycle_start, "Not applicable"),
    fmtDate(p.cycle_end, "Not applicable"),
    p.account_type === "talent" && p.plan ? storageCell(p) : "Not applicable",
    p.account_type === "talent" && p.plan
      ? usedOf(p.shares_used, p.shares_limit)
      : "Not applicable",
    p.account_type === "talent" && p.plan ? usedOf(p.ai_cycle_used, p.ai_limit) : "Not applicable",
    p.account_type !== "talent" || !p.plan
      ? "Not applicable"
      : fairUseFlag(p)
        ? "Fair-use flag"
        : (p.allowance_at ?? []).length
          ? "At limit"
          : (p.allowance_near ?? []).length
            ? "Near limit"
            : "Within allowance",
    fmtDate(p.left_agency_on, "Not applicable"),
    fmtDate(p.moved_to_free_on, "Not applicable"),
    p.account_type !== "talent" || !p.plan ? "Not applicable" : p.uploads_paused ? "Yes" : "No",
    p.email_reminders == null ? "Not applicable" : p.email_reminders ? "On" : "Off",
    p.email_marketing == null ? "Not applicable" : p.email_marketing ? "Opted in" : "Not opted in",
    p.quotes_sent ?? "Not applicable",
    p.invoices_sent ?? "Not applicable",
    p.account_type === "talent" && p.plan
      ? usedOf(p.quotes_cycle_used, p.quotes_limit)
      : "Not applicable",
    p.account_type === "talent" && p.plan
      ? usedOf(p.invoices_cycle_used, p.invoices_limit)
      : "Not applicable",
  ];
  return emails
    ? [...cells, p.email ?? "Not recorded"]
    : cells.map((v) => (typeof v === "string" ? withoutEmails(v) : v));
}
export function peopleCsv(rows: ReportsPerson[], emails: boolean) {
  const cell = (v: unknown) => {
    const text = String(v ?? "");
    const safe = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const columns = emails ? [...PEOPLE_COLUMNS, "Email"] : PEOPLE_COLUMNS;
  return [columns, ...rows.map((p) => peopleCells(p, emails))]
    .map((r) => r.map(cell).join(","))
    .join("\n");
}
