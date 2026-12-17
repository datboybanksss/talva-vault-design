import { describe, expect, it } from "vitest";
import { joinName, nameComplete, splitName } from "./person-name";

describe("first name and surname on invitations", () => {
  it("stores one full name from the two fields", () => {
    expect(joinName(" Thandi ", " Mokoena ")).toBe("Thandi Mokoena");
    expect(joinName("Thandi", "")).toBe("Thandi");
    expect(joinName("", "")).toBe("");
  });
  it("shows an earlier full name back in the two fields", () => {
    expect(splitName("Thandi Mokoena")).toEqual({ first: "Thandi", surname: "Mokoena" });
    expect(splitName("Mary Jane  Smith")).toEqual({ first: "Mary Jane", surname: "Smith" });
    expect(splitName("Thandi")).toEqual({ first: "Thandi", surname: "" });
    expect(splitName(null)).toEqual({ first: "", surname: "" });
  });
  it("keeps an earlier record's name unchanged when it is saved again untouched", () => {
    for (const name of ["Thandi Mokoena", "Mary Jane Smith", "Thandi"]) {
      const { first, surname } = splitName(name);
      expect(joinName(first, surname)).toBe(name);
    }
  });
  it("needs both parts where a name is required", () => {
    expect(nameComplete("Thandi", "Mokoena")).toBe(true);
    expect(nameComplete("Thandi", " ")).toBe(false);
    expect(nameComplete("", "Mokoena")).toBe(false);
  });
});
