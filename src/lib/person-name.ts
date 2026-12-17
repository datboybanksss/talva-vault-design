/**
 * Invitations ask for a first name and a surname (as the bulk list and self sign-up do)
 * and keep storing one full name, so earlier records and emails work unchanged.
 */
export function joinName(first: string, surname: string): string {
  return `${first.trim()} ${surname.trim()}`.trim().replace(/\s+/g, " ");
}

/** A stored full name shown back in the two fields: the last word is the surname. */
export function splitName(full: string | null | undefined): { first: string; surname: string } {
  const words = (full ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return { first: words[0] ?? "", surname: "" };
  return { first: words.slice(0, -1).join(" "), surname: words[words.length - 1] ?? "" };
}

/** Both parts are needed wherever a name is required. */
export function nameComplete(first: string, surname: string): boolean {
  return first.trim().length > 0 && surname.trim().length > 0;
}
