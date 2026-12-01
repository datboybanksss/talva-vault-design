import { describe, expect, it } from "vitest";
import { overviewSummary, type SummaryFigures } from "./reports-summary";
import { fmtCount, fmtPercent, fmtRand, tidyPercents } from "./reports-format";
import { REPORTS_DEFINITIONS, REPORTS_DEFINITION_GROUPS } from "./reports-definitions";

const base: SummaryFigures = {
  talentRegistered: 12,
  talentRegisteredPrevious: 9,
  active: { value: 6, total: 12, previous: 4 },
  dormant: 5,
  places: { talent: 12, talentTotal: 100, agencies: 3, agenciesTotal: 5 },
  aiDocuments: { value: 18, previous: 12 },
};

describe("Overview summary", () => {
  it("writes each figure with its comparison", () => {
    expect(overviewSummary(base, "the previous 30 days")).toEqual([
      "12 talent registered, 3 more than the previous 30 days.",
      "6 of 12 people were active (50%), up from 4.",
      "First group places: 12 of 100 talent and 3 of 5 agencies taken.",
      "5 people have not signed in for 30 days or more.",
      "AI organised 18 documents, up 6.",
    ]);
  });
  it("says small sample when fewer than five people are behind a share", () => {
    const [, active] = overviewSummary({ ...base, active: { value: 1, total: 3 } }, null);
    expect(active).toBe("1 of 3 people were active (33%) — small sample.");
  });
  it("never states inactivity when sign-ins were not recorded", () => {
    const lines = overviewSummary({ ...base, dormant: null }, null);
    expect(lines[3]).toMatch(/cannot be counted/);
    expect(lines[0]).toBe("12 talent registered.");
  });
  it("uses calm wording for nothing", () => {
    const lines = overviewSummary(
      {
        ...base,
        talentRegistered: 0,
        talentRegisteredPrevious: 0,
        dormant: 0,
        aiDocuments: { value: 0 },
      },
      "the previous 30 days",
    );
    expect(lines[0]).toBe("No talent registered, the same as the previous 30 days.");
    expect(lines[3]).toBe("Everyone has signed in within the last 30 days.");
    expect(lines[4]).toBe("AI was not used to organise documents.");
  });
});

describe("Reports number formats", () => {
  it("separates thousands", () => {
    expect(fmtCount(1234)).toBe("1\u00a0234");
    expect(fmtCount(12)).toBe("12");
  });
  it("keeps a decimal only for percentages under 10", () => {
    expect(fmtPercent(33.3)).toBe("33");
    expect(fmtPercent(50)).toBe("50");
    expect(fmtPercent(8.3)).toBe("8.3");
    expect(fmtPercent(5)).toBe("5");
    expect(tidyPercents("1 of 3 · 33.3%")).toBe("1 of 3 · 33%");
    expect(tidyPercents("R 0,00 received")).toBe("R\u00a00 received");
  });
  it("writes rand as R 1 234", () => {
    expect(fmtRand(1234)).toBe("R\u00a01\u00a0234");
    expect(fmtRand(499.5)).toMatch(/^R\u00a0499[.,]50$/);
  });
});

describe("Definition groups", () => {
  it("place every definition under exactly one heading", () => {
    const placed = REPORTS_DEFINITION_GROUPS.flatMap((g) => g.terms);
    expect([...placed].sort()).toEqual(Object.keys(REPORTS_DEFINITIONS).sort());
    expect(new Set(placed).size).toBe(placed.length);
  });
});
