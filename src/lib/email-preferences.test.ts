import { describe, expect, it } from "vitest";
import { looksLikePreferenceToken } from "./email-preferences";

describe("email preferences link", () => {
  it("treats a missing or malformed key as a link that is not valid", () => {
    expect(looksLikePreferenceToken(undefined)).toBe(false);
    expect(looksLikePreferenceToken("")).toBe(false);
    expect(looksLikePreferenceToken("not-a-real-link")).toBe(false);
    expect(looksLikePreferenceToken("x".repeat(101))).toBe(false);
  });
  it("accepts a key of the length TalVault sends", () => {
    expect(looksLikePreferenceToken("a".repeat(43))).toBe(true);
  });
});
