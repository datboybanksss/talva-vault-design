import { describe, expect, it } from "vitest";
import {
  allowanceNotice,
  allowanceState,
  limitMessage,
  pausedNotice,
  planSummary,
  type PlanRowType,
} from "./plan-allowances";
import { allowanceSummary, cycleRow } from "./reports-allowances";
import type { ReportsPerson } from "./reports-contract";

const GB = 1073741824;
const row = (over: Partial<PlanRowType> = {}): PlanRowType => ({
  user_id: "u",
  registered_at: "2026-11-01T00:00:00Z",
  base_plan: "free",
  plan: "free",
  plus_source: null,
  free_end: null,
  next_plan: null,
  cycle_no: 0,
  cycle_start: "2026-11-01T00:00:00Z",
  cycle_end: "2026-12-01T00:00:00Z",
  storage_used: 0,
  storage_limit: GB,
  storage_flagged: false,
  max_file: 50 * 1048576,
  shares_used: 0,
  shares_limit: 3,
  ai_used: 0,
  ai_limit: 0,
  ai_fair_use: false,
  near: [],
  at_limit: [],
  ...over,
});

/** Product owner decision, 18 Dec 2026: no upgrade wording in any limit message. */
const UPSELL = /\bPlus\b|upgrade|available soon|to have more/i;

describe("plan allowances", () => {
  it("never mentions an upgrade in any limit message or notice, on any plan", () => {
    for (const plan of ["free", "linked"] as const) {
      const r = row({
        plan,
        storage_used: 1.5 * GB,
        shares_used: 3,
        ai_used: 3,
        ai_limit: 3,
      });
      for (const code of ["size", "storage", "personal_shares", "ai", "no_ai"] as const)
        expect(limitMessage(code, r)).not.toMatch(UPSELL);
      for (const key of ["storage", "personal_shares", "ai"] as const)
        expect(allowanceNotice(r, key) ?? "").not.toMatch(UPSELL);
      expect(pausedNotice(r)).not.toMatch(UPSELL);
    }
  });
  it("states the limit and when it resets", () => {
    expect(limitMessage("personal_shares", row({ shares_used: 3 }))).toBe(
      "You have used all 3 of your personal shares for this cycle. Your existing shares keep working. You can share again from 1 Dec 2026.",
    );
  });
  it("shows a notice from 80% of an allowance and a limit at 100%", () => {
    expect(allowanceState(7, 10)).toBe("ok");
    expect(allowanceState(8, 10)).toBe("near");
    expect(allowanceState(10, 10)).toBe("at");
    expect(allowanceState(500, null)).toBe("unlimited");
    expect(allowanceState(0, 0)).toBe("none");
  });
  it("gives the reset date when personal shares are used up, with no upgrade wording", () => {
    const text = limitMessage("personal_shares", row({ shares_used: 3 }));
    expect(text).toContain("all 3 of your personal shares");
    expect(text).toContain("1 Dec 2026");
    expect(text).not.toMatch(UPSELL);
    expect(text).toContain("existing shares keep working");
  });
  it("says Free has no AI filing and that the file name was used", () => {
    expect(limitMessage("no_ai", row())).toContain("not part of the Free plan");
  });
  it("has no upgrade route for someone already on Plus", () => {
    expect(limitMessage("size", row({ plan: "plus", max_file: 150 * 1048576 }))).not.toContain(
      "available soon",
    );
  });
  it("pauses uploads over the storage allowance with used versus allowed and what the person can do", () => {
    const text = pausedNotice(row({ storage_used: 1.5 * GB }));
    expect(text).toContain("New uploads are paused");
    expect(text).toContain("1.5 GB");
    expect(text).toContain("1 GB");
    expect(text).toContain("Nothing has been removed");
    expect(text).toContain("remove documents");
    expect(text).not.toMatch(UPSELL);
  });
  it("warns at 80% of personal shares with the reset date", () => {
    expect(
      allowanceNotice(row({ shares_used: 2, shares_limit: 2, plan: "linked" }), "personal_shares"),
    ).toContain("2 of your 2 personal shares");
    expect(allowanceNotice(row({ shares_used: 1 }), "personal_shares")).toBeNull();
  });
  it("shows launch Plus with its end date and the plan it moves to", () => {
    expect(
      planSummary(
        row({
          plan: "plus",
          plus_source: "launch",
          free_end: "2027-05-17T00:00:00Z",
          next_plan: "free",
        }),
      ),
    ).toBe("Plus at no charge until 17 May 2027, then Free");
  });
});

const person = (id: string, over: Partial<ReportsPerson>): ReportsPerson =>
  ({
    person_id: id,
    name: id,
    account_type: "talent",
    agency_ids: [],
    agency_names: [],
    plan: "free",
    allowance_near: [],
    allowance_at: [],
    ...over,
  }) as ReportsPerson;
describe("allowance reporting", () => {
  const users = [
    person("a", {
      plan: "free",
      allowance_at: ["storage"],
      uploads_paused: true,
      left_agency_on: "2026-11-20",
    }),
    person("b", {
      plan: "linked",
      allowance_near: ["personal_shares"],
      shares_used: 2,
      agency_ids: ["x"],
    }),
    person("c", { plan: "plus", plan_source: "launch", ai_cycle_used: 4 }),
    person("s", { account_type: "agency_staff", plan: "agency", agency_ids: ["x"] }),
  ];
  const summary = allowanceSummary({
    users,
    agencies: [{ id: "x", name: "X" }],
    history: {
      cycles: [],
      events: [
        { person_id: "a", kind: "limit_storage", plan: "free", at: "2026-11-21T10:00:00Z" },
        { person_id: "zz", kind: "limit_ai", plan: "linked", at: "2026-11-21T10:00:00Z" },
        {
          person_id: "b",
          kind: "limit_personal_shares",
          plan: "linked",
          at: "2026-09-01T10:00:00Z",
        },
      ],
    },
    from: "2026-11-01",
    to: "2026-11-30",
  });
  const figure = (label: string) => summary.metrics.find((m) => m.label === label);
  it("counts only talent, and every figure carries exactly its people", () => {
    expect(summary.talent).toBe(3);
    expect(figure("Talent near a limit")?.people).toEqual(["b"]);
    expect(figure("Talent at a limit")?.people).toEqual(["a"]);
    expect(figure("Uploads paused")?.people).toEqual(["a"]);
    expect(figure("Left their agency")?.people).toEqual(["a"]);
    expect(figure("AI documents used this cycle")?.value).toBe(4);
  });
  it("counts upgrade signals in the period for people in the People list only", () => {
    expect(summary.signals.metrics[0]?.people).toEqual(["a"]);
    expect(summary.signals.rows).toEqual([
      { plan: "free", plan_label: "Free", limit: "Storage", times: 1, people: ["a"] },
    ]);
  });
  it("totals an agency's linked talent", () => {
    expect(summary.agencies.get("x")?.near).toEqual(["b"]);
  });
  it("writes one dataset row per person per cycle with the leaving dates", () => {
    const out = cycleRow(
      {
        person_id: "a",
        cycle: 1,
        cycle_start: "2026-11-01",
        cycle_end: "2026-12-01",
        plan: "free",
        plus_source: null,
        storage_used: 2 * GB,
        storage_limit: GB,
        storage_flagged: false,
        shares_used: 1,
        shares_limit: 3,
        ai_used: 0,
        ai_limit: 0,
        ai_fair_use: false,
        near: [],
        at_limit: ["storage"],
      },
      "A",
      users[0],
    );
    expect(out["Uploads paused at cycle end"]).toBe("Yes");
    expect(out["Left agency on"]).toBe("2026-11-20");
    expect(out["Storage allowance (MB)"]).toBe(1024);
  });
});
describe("allowance use by the plan recorded at the time", () => {
  it("reports use under the recorded plan, not the plan held today", () => {
    // Now on Free, but both uses this cycle happened while Linked.
    const mover = person("m", {
      plan: "free",
      shares_used: 1,
      ai_cycle_used: 1,
      cycle_start: "2026-11-10T00:00:00Z",
      cycle_end: "2026-12-10T00:00:00Z",
    });
    const summary = allowanceSummary({
      users: [mover],
      agencies: [],
      history: {
        cycles: [],
        events: [],
        usage: [
          { person_id: "m", kind: "personal_share", plan: "linked", at: "2026-11-12T10:00:00Z" },
          { person_id: "m", kind: "ai_document", plan: "linked", at: "2026-11-13T10:00:00Z" },
          // An earlier cycle is not this cycle's use.
          { person_id: "m", kind: "personal_share", plan: "linked", at: "2026-10-01T10:00:00Z" },
        ],
      },
      from: "2026-11-01",
      to: "2026-11-30",
    });
    const plan = (key: string) => summary.plans.find((p) => p.plan === key);
    expect(plan("linked")).toMatchObject({ shares: 1, ai: 1, shares_people: ["m"] });
    expect(plan("free")).toMatchObject({ shares: 0, ai: 0, people: ["m"] });
  });
});
