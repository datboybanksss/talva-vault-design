/**
 * Reports: plan allowance tracking. Every figure is built from the People rows (so it
 * opens exactly those rows) plus the per-cycle history and limits-reached record.
 */
import { z } from "zod";
import { sastDay } from "./sign-in-metering";
import type { ReportsPerson } from "./reports-contract";
import type { Metric } from "./reports-analytics";
import {
  ALLOWANCE_KEYS,
  ALLOWANCE_LABEL,
  PLAN_KEYS,
  planLabel,
  sizeLabel,
  type AllowanceKey,
} from "./plan-allowances";

const Cycle = z.object({
  person_id: z.string(),
  cycle: z.number(),
  cycle_start: z.string(),
  cycle_end: z.string(),
  plan: z.string(),
  plus_source: z.string().nullable(),
  storage_used: z.number(),
  storage_limit: z.number().nullable(),
  storage_flagged: z.boolean(),
  shares_used: z.number(),
  shares_limit: z.number().nullable(),
  ai_used: z.number(),
  ai_limit: z.number().nullable(),
  ai_fair_use: z.boolean(),
  near: z.array(z.string()),
  at_limit: z.array(z.string()),
});
const LimitEvent = z.object({
  person_id: z.string(),
  kind: z.string(),
  plan: z.string().nullable(),
  at: z.string(),
});
export const AllowanceHistory = z.object({
  cycles: z.array(Cycle),
  events: z.array(LimitEvent),
  /** Each use of an allowance with the plan the person was on at that moment. */
  usage: z.array(LimitEvent).default([]),
});
export type AllowanceHistoryType = z.infer<typeof AllowanceHistory>;
/** As supplied: `usage` may be left out and reads as empty. */
export type AllowanceHistoryInput = z.input<typeof AllowanceHistory>;

const LIMIT_KIND: Record<string, string> = {
  limit_storage: "Storage",
  limit_size: "Largest document size",
  limit_personal_shares: "Personal shares",
  limit_ai: "AI-organised documents",
  limit_quotes: "Quotes sent",
  limit_invoices: "Invoices sent",
};
const unique = (ids: string[]) => [...new Set(ids)];
const ids = (rows: ReportsPerson[]) => rows.map((p) => p.person_id);
const limitText = (limit: number | null | undefined, show: (n: number) => string = String) =>
  limit === null || limit === undefined ? "Unlimited" : limit === 0 ? "Not included" : show(limit);
/** "2 of 3", "12 MB of 1 GB", "4 · unlimited": one allowance in a People cell. */
export const usedOf = (
  used: number | null | undefined,
  limit: number | null | undefined,
  show: (n: number) => string = String,
) =>
  used === null || used === undefined
    ? "Not applicable"
    : limit === 0
      ? "Not included"
      : `${show(used)} of ${limitText(limit, show).toLowerCase()}`;
export const storageCell = (p: ReportsPerson) => usedOf(p.storage_used, p.storage_limit, sizeLabel);
/** Fair use is flagged, never blocked: Plus storage above the flag level, or AI at the fair-use level. */
export const fairUseFlag = (p: ReportsPerson) =>
  p.storage_flagged === true || (p.ai_fair_use === true && (p.allowance_at ?? []).includes("ai"));

export function allowanceSummary(input: {
  /** Registered people in the People list for the section filters. */
  users: ReportsPerson[];
  agencies: { id: string; name: string }[];
  history: AllowanceHistoryInput;
  from: string;
  to: string;
}) {
  const talent = input.users.filter((p) => p.account_type === "talent" && !!p.plan),
    known = new Set(ids(talent)),
    near = talent.filter((p) => (p.allowance_near ?? []).length > 0),
    at = talent.filter((p) => (p.allowance_at ?? []).length > 0),
    flagged = talent.filter(fairUseFlag),
    paused = talent.filter((p) => p.uploads_paused === true),
    left = talent.filter((p) => !!p.left_agency_on),
    shared = talent.filter((p) => (p.shares_used ?? 0) > 0),
    usedAi = talent.filter((p) => (p.ai_cycle_used ?? 0) > 0),
    sum = (rows: ReportsPerson[], key: "shares_used" | "ai_cycle_used") =>
      rows.reduce((n, p) => n + (p[key] ?? 0), 0);
  const has = (p: ReportsPerson, list: "allowance_near" | "allowance_at", key: AllowanceKey) =>
    (p[list] ?? []).includes(key);
  const metrics: Metric[] = [
    {
      label: "Talent near a limit",
      value: near.length,
      total: talent.length,
      people: ids(near),
      helper: "80% or more of an allowance used this cycle",
    },
    {
      label: "Talent at a limit",
      value: at.length,
      total: talent.length,
      people: ids(at),
      helper: "All of an allowance used this cycle",
    },
    {
      label: "Personal shares used this cycle",
      value: sum(shared, "shares_used"),
      people: ids(shared),
      helper: "Counted when started; stopping a share does not return it",
    },
    {
      label: "AI documents used this cycle",
      value: sum(usedAi, "ai_cycle_used"),
      people: ids(usedAi),
      helper: "One per document; retries count once",
    },
    {
      label: "Uploads paused",
      value: paused.length,
      total: talent.length,
      people: ids(paused),
      helper: "Over the storage allowance; nothing is removed, new uploads wait",
    },
    {
      label: "Left their agency",
      value: left.length,
      people: ids(left),
      helper: "No longer linked; on Free unless on Plus",
    },
    {
      label: "Fair-use flags",
      value: flagged.length,
      people: ids(flagged),
      helper: "Plus storage or AI above the fair-use level; never blocked",
    },
  ];
  // Use is reported under the plan recorded when it happened, not the plan held today.
  const cycleUse = (input.history.usage ?? []).flatMap((e) => {
    const p = talent.find((t) => t.person_id === e.person_id);
    return p?.cycle_start && e.at >= p.cycle_start && (!p.cycle_end || e.at <= p.cycle_end)
      ? [{ ...e, plan: e.plan ?? p.plan ?? null }]
      : [];
  });
  const usedOn = (plan: string, kind: string) =>
    cycleUse.filter((e) => e.plan === plan && e.kind === kind);
  const plans = PLAN_KEYS.map((plan) => {
    const rows = talent.filter((p) => p.plan === plan),
      shares = usedOn(plan, "personal_share"),
      ai = usedOn(plan, "ai_document");
    return {
      plan,
      label: planLabel(plan),
      people: ids(rows),
      launch_plus: ids(rows.filter((p) => p.plan_source === "launch")),
      near: ids(rows.filter((p) => (p.allowance_near ?? []).length > 0)),
      at: ids(rows.filter((p) => (p.allowance_at ?? []).length > 0)),
      shares: shares.length,
      shares_people: unique(shares.map((e) => e.person_id)),
      ai: ai.length,
      ai_people: unique(ai.map((e) => e.person_id)),
      flagged: ids(rows.filter(fairUseFlag)),
    };
  });
  const limits = PLAN_KEYS.flatMap((plan) =>
    ALLOWANCE_KEYS.map((key) => {
      const rows = talent.filter((p) => p.plan === plan);
      return {
        plan,
        plan_label: planLabel(plan),
        allowance: key,
        label: ALLOWANCE_LABEL[key],
        near: ids(rows.filter((p) => has(p, "allowance_near", key))),
        at: ids(rows.filter((p) => has(p, "allowance_at", key))),
      };
    }),
  );
  const events = input.history.events.filter(
      (e) => known.has(e.person_id) && sastDay(e.at) >= input.from && sastDay(e.at) <= input.to,
    ),
    signalPeople = unique(events.map((e) => e.person_id));
  const signals = {
    metrics: [
      {
        label: "People who reached a limit",
        value: signalPeople.length,
        total: talent.length,
        people: signalPeople,
        helper: "Used up an allowance, or had a new action stopped, in the period",
      },
      ...PLAN_KEYS.map((plan) => {
        const people = unique(events.filter((e) => e.plan === plan).map((e) => e.person_id));
        return { label: `On ${planLabel(plan)}`, value: people.length, people };
      }),
    ] satisfies Metric[],
    rows: PLAN_KEYS.flatMap((plan) =>
      Object.keys(LIMIT_KIND).map((kind) => {
        const matching = events.filter((e) => e.plan === plan && e.kind === kind);
        return {
          plan,
          plan_label: planLabel(plan),
          limit: LIMIT_KIND[kind] ?? kind,
          times: matching.length,
          people: unique(matching.map((e) => e.person_id)),
        };
      }),
    ).filter((r) => r.times > 0),
    events: events.map((e) => ({
      person_id: e.person_id,
      limit: LIMIT_KIND[e.kind] ?? e.kind,
      plan: planLabel(e.plan),
      at: e.at,
    })),
  };
  const staff = input.users.filter((p) => p.account_type === "agency_staff");
  const agencies = new Map(
    input.agencies.map((a) => {
      const linked = talent.filter((p) => p.agency_ids.includes(a.id));
      return [
        a.id,
        {
          near: ids(linked.filter((p) => (p.allowance_near ?? []).length > 0)),
          at: ids(linked.filter((p) => (p.allowance_at ?? []).length > 0)),
          view_only_on:
            staff.find((p) => p.agency_ids.includes(a.id) && p.plan_changes_on)?.plan_changes_on ??
            null,
        },
      ];
    }),
  );
  return {
    talent: talent.length,
    paused: ids(paused),
    metrics,
    plans,
    limits,
    signals,
    agencies,
    /** One row per person per cycle that overlaps the period, for the dataset. */
    cycles: input.history.cycles.filter(
      (c) =>
        known.has(c.person_id) &&
        sastDay(c.cycle_start) <= input.to &&
        sastDay(c.cycle_end) >= input.from,
    ),
  };
}
export type AllowanceSummary = ReturnType<typeof allowanceSummary>;
/** One cycle as download columns, in plain words. */
export function cycleRow(
  c: AllowanceHistoryType["cycles"][number],
  name: string,
  person?: ReportsPerson,
) {
  const state = (key: AllowanceKey) =>
    c.at_limit.includes(key)
      ? "At limit"
      : c.near.includes(key)
        ? "Near limit"
        : "Within allowance";
  return {
    "Person ID": c.person_id,
    Person: name,
    Cycle: c.cycle,
    "Cycle start": c.cycle_start,
    "Cycle end": c.cycle_end,
    Plan: planLabel(c.plan),
    "Plus during free period": c.plus_source === "launch" ? "Yes" : "No",
    "Storage used (MB)": Math.round((c.storage_used / 1048576) * 10) / 10,
    "Storage allowance (MB)":
      c.storage_limit === null ? "Unlimited" : Math.round(c.storage_limit / 1048576),
    "Storage status": c.storage_flagged ? "Fair-use flag" : state("storage"),
    "Personal shares used": c.shares_used,
    "Personal shares allowance": limitText(c.shares_limit),
    "Personal shares status": state("personal_shares"),
    "AI documents used": c.ai_used,
    "AI documents allowance": `${limitText(c.ai_limit)}${c.ai_fair_use ? " (fair use)" : ""}`,
    "AI documents status":
      c.ai_fair_use && c.at_limit.includes("ai") ? "Fair-use flag" : state("ai"),
    "Uploads paused at cycle end": c.at_limit.includes("storage") ? "Yes" : "No",
    "Left agency on": person?.left_agency_on ?? "",
    "Moved to Free on": person?.moved_to_free_on ?? "",
  };
}
