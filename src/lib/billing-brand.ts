// The existing TalVault teal billing preset and database default.
export const DEFAULT_BILLING_ACCENT = "#064E58";

export function billingAccent(value: string | null): string {
  return value ?? DEFAULT_BILLING_ACCENT;
}

function luminance(hex: string): number | null {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!m) return null;
  const channel = (v: string) => {
    const c = parseInt(v, 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(m[1] ?? "") + 0.7152 * channel(m[2] ?? "") + 0.0722 * channel(m[3] ?? "");
}

/** WCAG contrast ratio between two #RRGGBB colours, or null when either is not a colour. */
export function contrastRatio(a: string, b: string): number | null {
  const la = luminance(a),
    lb = luminance(b);
  if (la === null || lb === null) return null;
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Text in the brand colour sits on white, and white text sits on it: both need 4.5:1. */
export const BRAND_CONTRAST_MINIMUM = 4.5;
export const BRAND_COLOUR_INVALID = "Choose a valid brand colour.";
export const BRAND_COLOUR_TOO_LIGHT =
  "That colour is too light to read on a white page. Please choose a darker one.";

/** Why a brand colour cannot be used on a quote or invoice, or null when it reads well. */
export function brandColourProblem(hex: string): string | null {
  const ratio = contrastRatio(hex, "#ffffff");
  if (ratio === null) return BRAND_COLOUR_INVALID;
  return ratio < BRAND_CONTRAST_MINIMUM ? BRAND_COLOUR_TOO_LIGHT : null;
}
