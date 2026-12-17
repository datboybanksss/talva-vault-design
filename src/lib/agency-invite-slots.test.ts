import { describe, expect, it } from "vitest";
import {
  AGENCY_INVITE_SLOTS,
  agencyInviteAsksForDocuments,
  missingAgencyInviteSlots,
  type AgencyInviteSlots,
} from "./agency-invite-slots";

describe("agency invitation documents", () => {
  it("asks for no document at all, for Formal and Informal", () => {
    expect(AGENCY_INVITE_SLOTS).toEqual({ formal: [], informal: [] });
    expect(agencyInviteAsksForDocuments()).toBe(false);
  });
  it("lets a formal and an informal invitation be sent with nothing uploaded", () => {
    expect(missingAgencyInviteSlots("formal", [])).toEqual([]);
    expect(missingAgencyInviteSlots("informal", [])).toEqual([]);
  });
  it("files uploaded earlier never block sending", () => {
    expect(missingAgencyInviteSlots("formal", ["cipc", "director_id"])).toEqual([]);
    expect(missingAgencyInviteSlots("informal", ["sa_id", "proof_of_address"])).toEqual([]);
  });
  it("if documents are switched back on, a missing one blocks sending again", () => {
    const again: AgencyInviteSlots = {
      formal: [{ key: "cipc", label: "CIPC registration document" }],
      informal: [],
    };
    expect(agencyInviteAsksForDocuments(again)).toBe(true);
    expect(missingAgencyInviteSlots("formal", [], again)).toEqual(["CIPC registration document"]);
    expect(missingAgencyInviteSlots("formal", ["cipc"], again)).toEqual([]);
    expect(missingAgencyInviteSlots("informal", [], again)).toEqual([]);
  });
});
