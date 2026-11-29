import { describe, it, expect } from "vitest";
import { ReportPerson } from "./reports-contract";
import { HistoryRecord } from "./reports-analytics";
import { aiSummary, daysLeftLabel, offerSummary, type OfferConfig } from "./reports-offers-ai";

const config: OfferConfig = {
  founding_from: "2026-11-17",
  default_from: "2026-11-17",
  custom: false,
  talent_places: 100,
  agency_places: 5,
  free_months: 6,
  event_date: "2026-11-18",
  sheet_imported: true,
};
const base = {
  email: null,
  agency_ids: [],
  agency_names: [],
  status: "active",
  registered: true,
  onboarded_at: null,
  stage: "registered",
  source: null,
  sign_ins: 0,
  active_days: 0,
  average_per_week: 0,
  first_sign_in: null,
  last_sign_in: null,
  days_since_last: null,
  dormant: null,
  documents: 0,
  capture_complete: true,
  launch_discount_status: "not_member",
  keep_by: null,
};
const person = (id: string, extra: Record<string, unknown>) =>
  ReportPerson.parse({
    ...base,
    person_id: id,
    name: id,
    account_type: "talent",
    registered_at: "2026-11-20T08:00:00Z",
    ai_enabled: true,
    ...extra,
  });
const talent = (id: string, extra: Record<string, unknown>) =>
  person(id, { offer_account_kind: "talent", offer_account_id: id, ...extra });
const people = [
  talent("founder", {
    offer_group: "founding",
    offer_place: 1,
    free_start: "2026-11-20T08:00:00Z",
    offer_registered_at: "2026-11-20T08:00:00Z",
    free_end: "2027-05-20T08:00:00Z",
    free_days_left: 172,
  }),
  talent("event", {
    offer_group: "launch_event",
    offer_place: 2,
    free_start: "2026-11-19T08:00:00Z",
    offer_registered_at: "2026-11-19T08:00:00Z",
    free_end: "2027-05-19T08:00:00Z",
    free_days_left: 20,
    launch_discount_status: "kept",
    keep_by: "2027-05-25T08:00:00Z",
  }),
  talent("late", { offer_group: "none" }),
  ...["owner", "staff"].map((id) =>
    person(id, {
      account_type: "agency_staff",
      offer_account_kind: "agency",
      offer_account_id: "agency-1",
      offer_account_name: "First Agency",
      offer_group: "founding",
      offer_place: 1,
      free_start: "2026-11-21T08:00:00Z",
      offer_registered_at: "2026-11-21T08:00:00Z",
      free_end: "2027-05-21T08:00:00Z",
      free_days_left: 173,
    }),
  ),
  person("invited", { registered: false, registered_at: null }),
];
describe("launch offers", () => {
  const o = offerSummary(people, config, { talent: 10000, agency: 50000 }, 0.2);
  it("counts an agency as one account that opens its staff", () => {
    expect(o.accounts).toHaveLength(4);
    expect(o.places[1]).toMatchObject({ value: 1, total: 5, people: ["owner", "staff"] });
  });
  it("launch-event members use a place but are never also founding members", () => {
    expect(o.places[0]).toMatchObject({ value: 2, total: 100 });
    expect(o.groups.map((g) => g.value)).toEqual([2, 1, 1]);
    expect(o.groups[0]?.people).not.toContain("event");
  });
  it("lists places in registration order and leaves out accounts with no offer", () => {
    expect(o.list.map((a) => a.name)).toEqual(["event", "founder", "First Agency"]);
  });
  it("free periods ending soon are within 30 days", () => {
    expect(o.ending.people).toEqual(["event"]);
    expect(daysLeftLabel(-1)).toBe("Ended");
  });
  it("revenue by free-period end month applies the 20% discount to launch-event members", () => {
    expect(o.months).toHaveLength(1);
    expect(o.months[0]).toMatchObject({ month: "2027-05", accounts: 3 });
    expect(o.months[0]?.revenue_cents).toBe(10000 + 8000 + 50000);
    expect(o.discounted).toEqual({ talent: 1, agency: 0 });
  });
  it("shows nothing calculated until prices are set, and awaits the sign-up sheet", () => {
    const waiting = offerSummary(
      people,
      { ...config, sheet_imported: false },
      { talent: null, agency: null },
      0.2,
    );
    expect(waiting.months[0]?.revenue_cents).toBeNull();
    expect(waiting.groups[1]?.helper).toBe("Awaiting the verified launch sign-up sheet");
    expect(typeof waiting.groups[1]?.value).toBe("string");
  });
});
describe("AI usage", () => {
  const record = (id: string, at: string, status: string, extra: Record<string, unknown> = {}) =>
    HistoryRecord.parse({ id, kind: "ai_analysis", at, person_id: "founder", status, ...extra });
  const summary = aiSummary({
    records: [
      record("a", "2026-11-03T10:00:00Z", "completed", { value: 3, source: "accepted" }),
      record("b", "2026-11-04T10:00:00Z", "completed", { source: "changed" }),
      record("c", "2026-11-05T10:00:00Z", "failed"),
      record("d", "2026-11-06T10:00:00Z", "skipped_opted_out"),
      record("e", "2026-10-20T10:00:00Z", "completed", { source: "not_used" }),
      record("f", "2026-11-07T10:00:00Z", "completed", { person_id: "stranger" }),
      record("g", "2026-10-01T10:00:00Z", "completed"),
    ],
    users: people.filter((p) => p.registered),
    agencies: [],
    from: "2026-11-01",
    to: "2026-11-30",
    prior: { from: "2026-10-02", to: "2026-10-31" },
    weeks: [{ from: "2026-11-02", to: "2026-11-08", label: "2026-11-02" }],
    uploads: 4,
  });
  const value = (label: string) => summary.metrics.find((m) => m.label === label);
  it("counts one analysis per document, however many attempts, and leaves out skipped", () => {
    expect(value("Documents analysed")).toMatchObject({ value: 3, previous: 1 });
    expect(summary.results.map((r) => r.value)).toEqual([2, 1, 0, 1]);
  });
  it("only counts people in the People list, from the first recorded day", () => {
    expect(summary.records.map((r) => r.id)).toEqual(["a", "b", "c", "d", "e"]);
  });
  it("works out success, acceptance and the share of documents filed with AI", () => {
    expect(value("Success rate")?.value).toBe(66.7);
    expect(value("Suggestions accepted as-is")?.value).toBe(50);
    expect(value("Documents filed with AI")?.value).toBe(50);
    expect(value("AI users")).toMatchObject({ value: 1, people: ["founder"] });
  });
  it("gives every profile a period total, the previous period, the change and use by month", () => {
    const row = summary.profiles.find((p) => p.person_id === "founder");
    expect(row).toMatchObject({ total: 3, previous: 1, change: 2, skipped: 1, completed: 2 });
    expect(row?.months.map((m) => [m.month, m.total])).toEqual([
      ["2026-10", 1],
      ["2026-11", 3],
    ]);
    expect(summary.profiles).toHaveLength(5);
    expect(summary.weeks[0]).toMatchObject({ analysed: 3, completed: 2 });
  });
});
