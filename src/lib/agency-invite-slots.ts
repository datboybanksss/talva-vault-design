/**
 * The documents an Admin must upload before an agency invitation can be sent. One list for the
 * invitation screen, the bulk list and the server check. No document is asked for (product owner,
 * 17 Dec 2026; may be revisited): both lists are empty, and adding a slot here switches the
 * document step, the server check and the bulk "Documents needed" drafts back on. No ID document
 * is ever asked for. Files uploaded earlier stay and show as "No longer required".
 */
export type AgencyBusinessType = "formal" | "informal";
export type AgencyInviteSlot = { key: string; label: string };
export type AgencyInviteSlots = Record<AgencyBusinessType, AgencyInviteSlot[]>;
export const AGENCY_INVITE_SLOTS: AgencyInviteSlots = {
  formal: [],
  informal: [],
};
/** True while any business type still needs a document. */
export function agencyInviteAsksForDocuments(slots: AgencyInviteSlots = AGENCY_INVITE_SLOTS) {
  return Object.values(slots).some((list) => list.length > 0);
}
/** The required documents not yet uploaded (validated, not blocked), by label. */
export function missingAgencyInviteSlots(
  type: AgencyBusinessType,
  uploaded: Iterable<string>,
  slots: AgencyInviteSlots = AGENCY_INVITE_SLOTS,
) {
  const have = new Set(uploaded);
  return slots[type].filter((s) => !have.has(s.key)).map((s) => s.label);
}
