/**
 * One rule for every CSV download: a cell that starts with =, +, - or @ (after any
 * spaces, tabs or line breaks) would run as a formula when the file is opened in a
 * spreadsheet, so it is prefixed with an apostrophe and shown as text instead.
 * Plain numbers and phone numbers (-12.50, +27 82 000 0000) are left as they are.
 */
const FORMULA_START = /^[\s]*[=+\-@]/;
const PLAIN_NUMBER = /^[+-]?[\d][\d\s.,]*%?$/;

export function spreadsheetSafe(value: unknown): string {
  const text = value == null ? "" : String(value);
  return FORMULA_START.test(text) && !PLAIN_NUMBER.test(text.trim()) ? `'${text}` : text;
}

/** A formula-safe cell, quoted only when it needs to be. */
export function safeCsvCell(value: unknown): string {
  const safe = spreadsheetSafe(value);
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** A formula-safe cell that is always quoted. */
export function quotedCsvCell(value: unknown): string {
  return `"${spreadsheetSafe(value).replace(/"/g, '""')}"`;
}
