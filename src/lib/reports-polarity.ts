/**
 * Reports comparisons: whether a higher figure is good news, bad news or neither, the words and
 * direction of a change, target status and the trend word under a sparkline. Display rules only.
 */
import { fmtCount } from "./reports-format";

export type Polarity = "better" | "worse" | "neutral";
/** Figures where an increase is bad news. */
const HIGHER_IS_WORSE =
  /dormant|at a limit|near a limit|at limit|near limit|uploads paused|failed|unavailable|awaiting validation|not yet accepted|no documents|fair-use|left their agency|left in period|at risk|lost|no joining date|no device information|other currencies|expiring|skipped/i;
/** Figures where a change is neither good nor bad on its own. */
const NEUTRAL =
  /per agency|kept in private|reached a limit|^on (free|linked|plus)|new-device|changed|not used|free periods? ending|month-on-month/i;
/** "Higher is better" unless the figure is listed as higher-is-worse or neutral. */
export function metricPolarity(label: string): Polarity {
  if (HIGHER_IS_WORSE.test(label)) return "worse";
  if (NEUTRAL.test(label)) return "neutral";
  return "better";
}
export type Change = {
  direction: "up" | "down" | "flat";
  /** What the change means for the business; never shown by colour alone. */
  tone: "better" | "worse" | "neutral";
  text: string;
};
/** "2 more than previous", with the direction and whether that is good or bad news. */
export function describeChange(
  value: number,
  previous: number,
  polarity: Polarity,
  unit = "",
): Change {
  const delta = Math.round((value - previous) * 10) / 10;
  if (delta === 0) return { direction: "flat", tone: "neutral", text: "Same as previous" };
  const up = delta > 0,
    amount = fmtCount(Math.abs(delta)),
    text =
      unit === "%"
        ? `${amount} ${Math.abs(delta) === 1 ? "point" : "points"} ${up ? "higher" : "lower"} than previous`
        : `${amount} ${up ? "more" : "fewer"} than previous`;
  return {
    direction: up ? "up" : "down",
    tone: polarity === "neutral" ? "neutral" : up === (polarity === "better") ? "better" : "worse",
    text,
  };
}
export type TargetStatus = "Ahead" | "On track" | "Behind";
/** Within one unit or 10% of what is expected by now is on track. */
export function targetStatus(value: number, expected: number): TargetStatus | null {
  if (!Number.isFinite(expected) || expected <= 0) return null;
  const margin = Math.max(1, expected * 0.1);
  return value > expected + margin ? "Ahead" : value < expected - margin ? "Behind" : "On track";
}
/** How much of a total is expected by `today` at an even pace between two dates. */
export function paceExpected(total: number, start: string, end: string, today: string) {
  const at = (d: string) => new Date(`${d}T12:00:00Z`).getTime(),
    span = at(end) - at(start);
  if (!(span > 0) || today < start) return null;
  return total * Math.min(1, (at(today) - at(start)) / span);
}
/** The text alternative for a sparkline. */
export function trendWord(series: (number | null)[]): "rising" | "falling" | "steady" | null {
  const known = series.filter((n): n is number => n !== null);
  if (known.length < 2) return null;
  const half = Math.floor(known.length / 2),
    mean = (rows: number[]) => rows.reduce((a, b) => a + b, 0) / (rows.length || 1),
    early = mean(known.slice(0, half)),
    late = mean(known.slice(known.length - half)),
    margin = Math.max(0.5, Math.abs(early) * 0.1);
  return late > early + margin ? "rising" : late < early - margin ? "falling" : "steady";
}
