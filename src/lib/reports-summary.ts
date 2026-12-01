import { fmtCount, fmtPercent } from "./reports-format";

/** The figures the Overview summary is written from; every one already appears on a Reports card. */
export type SummaryFigures = {
  talentRegistered: number;
  /** Null when no comparison period is selected. */
  talentRegisteredPrevious: number | null;
  active: { value: number; total: number; previous?: number };
  /** Null when sign-ins were not fully recorded, so inactivity cannot be stated. */
  dormant: number | null;
  places: { talent: number; talentTotal?: number; agencies: number; agenciesTotal?: number };
  aiDocuments: { value: number; previous?: number };
};

const SMALL_SAMPLE = 5;
const people = (n: number) => `${fmtCount(n)} ${n === 1 ? "person" : "people"}`;

/**
 * Short plain-English sentences for the top of Overview. Wording only: each number is passed in
 * from the same calculation that feeds the cards below.
 */
export function overviewSummary(f: SummaryFigures, comparedWith: string | null): string[] {
  const out: string[] = [];
  const prev = f.talentRegisteredPrevious;
  const diff = prev === null ? null : f.talentRegistered - prev;
  out.push(
    `${f.talentRegistered === 0 ? "No" : fmtCount(f.talentRegistered)} talent registered` +
      (diff === null || !comparedWith
        ? "."
        : diff === 0
          ? `, the same as ${comparedWith}.`
          : `, ${fmtCount(Math.abs(diff))} ${diff > 0 ? "more" : "fewer"} than ${comparedWith}.`),
  );
  const a = f.active;
  if (a.total === 0) out.push("Nobody is registered yet, so there is no activity to show.");
  else {
    const share = fmtPercent((a.value / a.total) * 100);
    const change =
      a.previous === undefined
        ? ""
        : a.previous === a.value
          ? ", unchanged"
          : `, ${a.value > a.previous ? "up" : "down"} from ${fmtCount(a.previous)}`;
    out.push(
      `${fmtCount(a.value)} of ${people(a.total)} were active (${share}%)${change}${a.total < SMALL_SAMPLE ? " — small sample" : ""}.`,
    );
  }
  const p = f.places;
  if (p.talentTotal !== undefined && p.agenciesTotal !== undefined)
    out.push(
      `First group places: ${fmtCount(p.talent)} of ${fmtCount(p.talentTotal)} talent and ${fmtCount(p.agencies)} of ${fmtCount(p.agenciesTotal)} agencies taken.`,
    );
  out.push(
    f.dormant === null
      ? "Sign-ins were not fully recorded for the last 30 days, so inactive people cannot be counted."
      : f.dormant === 0
        ? "Everyone has signed in within the last 30 days."
        : `${people(f.dormant)} ${f.dormant === 1 ? "has" : "have"} not signed in for 30 days or more.`,
  );
  const ai = f.aiDocuments;
  const aiDiff = ai.previous === undefined ? null : ai.value - ai.previous;
  const aiChange =
    aiDiff === null
      ? ""
      : aiDiff === 0
        ? ", unchanged"
        : `, ${aiDiff > 0 ? "up" : "down"} ${fmtCount(Math.abs(aiDiff))}`;
  out.push(
    ai.value === 0
      ? `AI was not used to organise documents${aiDiff !== null && aiDiff < 0 ? `, down ${fmtCount(-aiDiff)}` : ""}.`
      : `AI organised ${fmtCount(ai.value)} ${ai.value === 1 ? "document" : "documents"}${aiChange}.`,
  );
  return out;
}
