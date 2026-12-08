import { describe, expect, it } from "vitest";
import { AGENCY_INVITE_SLOTS, missingAgencyInviteSlots } from "./agency-invite-slots";

describe("agency invitation documents", () => {
  it("asks for no ID document", () => {
    const keys = Object.values(AGENCY_INVITE_SLOTS).flatMap((slots) => slots.map((s) => s.key));
    expect(keys).not.toContain("director_id");
    expect(keys).not.toContain("sa_id");
    expect(AGENCY_INVITE_SLOTS.formal.map((s) => s.label)).toEqual([
      "CIPC registration document",
      "Proof of business address",
    ]);
    expect(AGENCY_INVITE_SLOTS.informal.map((s) => s.label)).toEqual([
      "Proof of residential address",
    ]);
  });
  it("lets a formal invitation be sent with only CIPC and proof of address", () => {
    expect(missingAgencyInviteSlots("formal", ["cipc", "proof_of_address"])).toEqual([]);
  });
  it("lets an informal invitation be sent with only proof of address", () => {
    expect(missingAgencyInviteSlots("informal", ["proof_of_address"])).toEqual([]);
  });
  it("still blocks sending when a remaining document is missing", () => {
    expect(missingAgencyInviteSlots("formal", ["proof_of_address"])).toEqual([
      "CIPC registration document",
    ]);
    expect(missingAgencyInviteSlots("formal", ["cipc", "director_id"])).toEqual([
      "Proof of business address",
    ]);
    expect(missingAgencyInviteSlots("informal", ["sa_id"])).toEqual([
      "Proof of residential address",
    ]);
  });
});
