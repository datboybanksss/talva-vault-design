/** One number format for every Reports figure: display only, never used in a calculation. */
const group = (n: number, digits = 0) =>
  n
    .toLocaleString("en-ZA", { minimumFractionDigits: digits, maximumFractionDigits: digits })
    // The same thin gap everywhere, whatever separator the browser's locale data uses.
    .replace(/[\s,](?=\d{3})/g, "\u00a0");

/** Whole numbers with a thousands gap ("1 234"); other numbers keep one decimal. */
export const fmtCount = (n: number) => (Number.isInteger(n) ? group(n) : group(n, 1));

/** Percentages show no decimals, except under 10 where one decimal is kept when it matters. */
export function fmtPercent(n: number) {
  if (Math.abs(n) >= 10) return String(Math.round(n));
  const one = Math.round(n * 10) / 10;
  return Number.isInteger(one) ? String(one) : one.toFixed(1);
}

/** Rand as "R 1 234"; cents appear only when the amount is not a whole rand. */
export function fmtRand(n: number) {
  const whole = Math.abs(n - Math.round(n)) < 0.005;
  return `R\u00a0${group(whole ? Math.round(n) : n, whole ? 0 : 2)}`;
}

/** Applies the percentage and rand rules to figures already written into a sentence. */
export const tidyPercents = (text: string) =>
  text
    .replace(/(\d+(?:\.\d+)?)%/g, (_, n: string) => `${fmtPercent(Number(n))}%`)
    .replace(/R\s?(\d[\d\s]*)[.,]00(?!\d)/g, (_, n: string) => `R\u00a0${n.trim()}`);
