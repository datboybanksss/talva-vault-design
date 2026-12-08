/**
 * The documents an Admin must upload before an agency invitation can be sent. One list for the
 * invitation screen and the server check. No ID document is asked for (product owner, 8 Dec 2026);
 * files uploaded earlier for a retired slot stay and show as "No longer required".
 */
export type AgencyBusinessType = "formal" | "informal";
export type AgencyInviteSlot = { key: string; label: string };
export const AGENCY_INVITE_SLOTS: Record<AgencyBusinessType, AgencyInviteSlot[]> = {
  formal: [
    { key: "cipc", label: "CIPC registration document" },
    { key: "proof_of_address", label: "Proof of business address" },
  ],
  informal: [{ key: "proof_of_address", label: "Proof of residential address" }],
};
/** The required documents not yet uploaded (validated, not blocked), by label. */
export function missingAgencyInviteSlots(type: AgencyBusinessType, uploaded: Iterable<string>) {
  const have = new Set(uploaded);
  return AGENCY_INVITE_SLOTS[type].filter((s) => !have.has(s.key)).map((s) => s.label);
}
