import { describe, expect, it } from "vitest";
import {
  BRAND_COLOUR_INVALID,
  BRAND_COLOUR_TOO_LIGHT,
  brandColourProblem,
  contrastRatio,
  DEFAULT_BILLING_ACCENT,
} from "./billing-brand";
import { BillingPlan, resetLine, sendMeters } from "./talent-billing";
import { PlanAllowances } from "./plan-allowances";
import { PEOPLE_COLUMNS, peopleCells } from "./reports-download";
import type { ReportsPerson } from "./reports-contract";

describe("brand colour contrast", () => {
  it("measures black on white as 21:1", () => {
    expect(Math.round(contrastRatio("#000000", "#ffffff") ?? 0)).toBe(21);
  });
  it("accepts the standard TalVault colour and other dark colours", () => {
    expect(brandColourProblem(DEFAULT_BILLING_ACCENT)).toBeNull();
    expect(brandColourProblem("#7A1F5C")).toBeNull();
  });
  it("refuses colours too light to read on a white page", () => {
    expect(brandColourProblem("#FFFFFF")).toBe(BRAND_COLOUR_TOO_LIGHT);
    expect(brandColourProblem("#FFD400")).toBe(BRAND_COLOUR_TOO_LIGHT);
    expect(brandColourProblem("#7FD1C7")).toBe(BRAND_COLOUR_TOO_LIGHT);
  });
  it("refuses anything that is not a colour", () => {
    expect(brandColourProblem("teal")).toBe(BRAND_COLOUR_INVALID);
  });
});

describe("sends used this cycle", () => {
  const free = BillingPlan.parse({
    access: true,
    plan: "free",
    cycle_end: "2027-01-14T10:00:00Z",
    quotes_used: 1,
    quotes_limit: 2,
    invoices_used: 2,
    invoices_limit: 2,
    invoices_message:
      "You've sent your 2 invoices for this cycle. Your allowance resets on 14 Jan 2027.",
  });
  it("shows used against the allowance and the refusal once it is used up", () => {
    const [quotes, invoices] = sendMeters(free);
    expect(quotes).toMatchObject({ text: "1 of 2 sent", state: "ok", percent: 50, message: null });
    expect(invoices).toMatchObject({ text: "2 of 2 sent", state: "at", percent: 100 });
    expect(invoices?.message).toBe(
      "You've sent your 2 invoices for this cycle. Your allowance resets on 14 Jan 2027.",
    );
    expect(resetLine(free)).toBe("Your allowance resets on 14 Jan 2027.");
  });
  it("shows Plus as unlimited, with no reset date and no bar", () => {
    const plus = BillingPlan.parse({
      access: true,
      plan: "plus",
      cycle_end: "2027-01-14T10:00:00Z",
      quotes_used: 7,
      quotes_limit: null,
      invoices_used: 3,
      invoices_limit: null,
      branding: true,
    });
    expect(sendMeters(plus).map((m) => [m.text, m.percent])).toEqual([
      ["7 sent · unlimited", null],
      ["3 sent · unlimited", null],
    ]);
    expect(resetLine(plus)).toBeNull();
  });
});

describe("plan settings and reports", () => {
  const base = {
    storage_mb: 1024,
    storage_flag_mb: null,
    max_file_mb: 50,
    personal_shares: 3,
    ai_documents: 0,
    ai_fair_use: false,
  };
  it("reads records from before the quotes and invoices allowance, and the new values", () => {
    const now = { ...base, quotes_sent: 2, invoices_sent: 2, billing_branding: false };
    const plus = { ...base, quotes_sent: null, invoices_sent: null, billing_branding: true };
    expect(
      PlanAllowances.safeParse({ cycle_days: 30, free: base, linked: base, plus: base }).success,
    ).toBe(true);
    const parsed = PlanAllowances.parse({ cycle_days: 30, free: now, linked: now, plus });
    expect(parsed.free.invoices_sent).toBe(2);
    expect(parsed.plus.quotes_sent).toBeNull();
    expect(parsed.plus.billing_branding).toBe(true);
  });
  it("adds quotes and invoices sent to the People columns and downloads", () => {
    const person = {
      person_id: "p",
      name: "Test talent",
      account_type: "talent",
      agency_ids: [],
      agency_names: [],
      status: "active",
      stage: "registered",
      registered: true,
      sign_ins: 0,
      active_days: 0,
      average_per_week: 0,
      documents: 0,
      capture_complete: true,
      plan: "free",
      quotes_sent: 3,
      invoices_sent: 1,
      quotes_cycle_used: 2,
      quotes_limit: 2,
      invoices_cycle_used: 1,
      invoices_limit: 2,
    } as unknown as ReportsPerson;
    const cells = peopleCells(person);
    const cell = (column: string) => cells[PEOPLE_COLUMNS.indexOf(column)];
    expect(cells).toHaveLength(PEOPLE_COLUMNS.length);
    expect(cell("Quotes sent")).toBe(3);
    expect(cell("Invoices sent")).toBe(1);
    expect(cell("Quotes sent this cycle / allowance")).toBe("2 of 2");
    expect(cell("Invoices sent this cycle / allowance")).toBe("1 of 2");
  });
});
