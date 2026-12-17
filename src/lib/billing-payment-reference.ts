/**
 * Payment details on an invoice carry exactly one reference line, naming the invoice
 * number. A sender's own instructions that only repeat that rule in general words
 * ("Please use the invoice number as your reference.") are left out, so it is said once.
 */
const GENERIC_REFERENCE =
  /^\s*(?:please\s+)?(?:use|quote)\s+(?:the|your|this)\s+invoice\s+number\s+as\s+(?:your|the|a)\s+(?:payment\s+)?reference\s*[.!]?\s*$/i;

export function paymentReferenceLine(number: string): string {
  return `Please use ${number} as your payment reference.`;
}

/** The sender's payment instructions without a generic copy of the reference line. */
export function paymentInstructionsToShow(instructions: string | null | undefined): string | null {
  if (!instructions) return null;
  const kept = instructions
    .split(/\r?\n/)
    .filter((line) => !GENERIC_REFERENCE.test(line))
    .join("\n")
    .trim();
  return kept || null;
}
