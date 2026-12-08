import { describe, expect, it } from "vitest";
import {
  describeChange,
  metricPolarity,
  paceExpected,
  targetStatus,
  trendWord,
} from "./reports-polarity";

describe("comparison polarity", () => {
  it("treats the named figures as higher is worse", () => {
    for (const label of [
      "Dormant users",
      "Dormant",
      "Talent at a limit",
      "Uploads paused",
      "Failed",
    ])
      expect(metricPolarity(label)).toBe("worse");
    expect(metricPolarity("Active users")).toBe("better");
    expect(metricPolarity("Talent per agency")).toBe("neutral");
  });
  it("an increase in a higher-is-worse figure points up and reads as worse", () => {
    expect(describeChange(5, 3, "worse")).toEqual({
      direction: "up",
      tone: "worse",
      text: "2 more than previous",
    });
    expect(describeChange(1, 3, "worse")).toMatchObject({
      direction: "down",
      tone: "better",
      text: "2 fewer than previous",
    });
    expect(describeChange(5, 3, "better").tone).toBe("better");
    expect(describeChange(5, 3, "neutral").tone).toBe("neutral");
    expect(describeChange(3, 3, "worse")).toMatchObject({ direction: "flat", tone: "neutral" });
    expect(describeChange(40, 30, "better", "%").text).toBe("10 points higher than previous");
  });
});
describe("target status", () => {
  it("compares with what is expected by now", () => {
    expect(targetStatus(50, 50)).toBe("On track");
    expect(targetStatus(56, 50)).toBe("Ahead");
    expect(targetStatus(44, 50)).toBe("Behind");
    expect(targetStatus(1, 1.2)).toBe("On track");
    expect(targetStatus(3, 0)).toBeNull();
  });
  it("expects an even pace across the launch window", () => {
    expect(paceExpected(100, "2026-11-17", "2027-02-17", "2027-01-02")).toBe(50);
    expect(paceExpected(100, "2026-11-17", "2027-02-17", "2027-06-01")).toBe(100);
    expect(paceExpected(100, "2026-11-17", "2027-02-17", "2026-11-01")).toBeNull();
  });
});
describe("trend word", () => {
  it("describes a sparkline in words", () => {
    expect(trendWord([1, 1, 2, 4, 6, 8])).toBe("rising");
    expect(trendWord([8, 7, 5, 2, 1, 1])).toBe("falling");
    expect(trendWord([3, 3, null, 3, 3])).toBe("steady");
    expect(trendWord([null, 4])).toBeNull();
  });
});
