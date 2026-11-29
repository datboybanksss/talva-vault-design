import { sastDay } from "./sign-in-metering";
import type { ReportsPerson } from "./reports-contract";
import type { Metric, RecordRow } from "./reports-analytics";

/** AI document filing has been recorded since this day. */
export const AI_USAGE_START = "2026-10-19";
export const AWAITING_SHEET = "Awaiting the verified launch sign-up sheet";
export const OFFER_GROUPS = ["founding", "launch_event", "none"] as const;
export type OfferGroup = (typeof OFFER_GROUPS)[number];
export const OFFER_GROUP_LABEL: Record<OfferGroup, string> = {
  founding: "First group member",
  launch_event: "Founding Member",
  none: "No launch offer",
};
const DISCOUNT_LABEL: Record<string, string> = {
  awaiting_sheet: AWAITING_SHEET,
  kept: "Kept",
  at_risk: "At risk",
  lost: "Lost",
  reinstated: "Reinstated",
  for_review: "For review",
  not_member: "Not a Founding Member",
};
export const offerGroupLabel = (group: string | null | undefined) => {
  const known = OFFER_GROUPS.find((g) => g === group);
  return known ? OFFER_GROUP_LABEL[known] : "Not applicable";
};
export const discountLabel = (code: string | null | undefined) =>
  code ? (DISCOUNT_LABEL[code] ?? "Not applicable") : "Not applicable";
export const daysLeftLabel = (days: number | null | undefined) =>
  days === null || days === undefined ? "Not applicable" : days < 0 ? "Ended" : String(days);
/** Free periods ending within this many days are "ending soon". */
export const ENDING_SOON_DAYS = 30;

/** Launch offer settings as stored: places, free months and the "count from" date. */
export type OfferConfig = {
  founding_from: string;
  default_from: string;
  custom: boolean;
  talent_places: number;
  agency_places: number;
  free_months: number;
  event_date: string;
  sheet_imported: boolean;
};
export type OfferAccount = {
  id: string;
  kind: "talent" | "agency";
  name: string;
  group: OfferGroup;
  place: number | null;
  registered_at: string | null;
  free_start: string | null;
  free_end: string | null;
  days_left: number | null;
  discount_status: string | null;
  keep_by: string | null;
  people: string[];
};
const unique = (ids: (string | null | undefined)[]) => [
  ...new Set(ids.filter((id): id is string => !!id)),
];
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : 0);
const inRange = (at: string, from: string, to: string) => sastDay(at) >= from && sastDay(at) <= to;

/**
 * One row per account (a talent, or an agency with its staff) from the People rows, in
 * registration order. Places and dates are worked out in the database; this only groups them.
 */
export function offerAccounts(people: ReportsPerson[]): OfferAccount[] {
  const accounts = new Map<string, OfferAccount>();
  for (const p of people) {
    if (!p.registered || !p.offer_account_id) continue;
    const id = `${p.offer_account_kind}:${p.offer_account_id}`,
      existing = accounts.get(id);
    if (existing) existing.people.push(p.person_id);
    else
      accounts.set(id, {
        id,
        kind: p.offer_account_kind === "agency" ? "agency" : "talent",
        name: p.offer_account_name ?? p.name,
        group: OFFER_GROUPS.find((g) => g === p.offer_group) ?? "none",
        place: p.offer_place ?? null,
        registered_at: p.offer_registered_at ?? p.registered_at,
        free_start: p.free_start ?? null,
        free_end: p.free_end ?? null,
        days_left: p.free_days_left ?? null,
        discount_status: p.launch_discount_status,
        keep_by: p.keep_by,
        people: [p.person_id],
      });
  }
  return [...accounts.values()].sort(
    (a, b) =>
      (a.registered_at ?? "9").localeCompare(b.registered_at ?? "9") || a.id.localeCompare(b.id),
  );
}
export function offerSummary(
  people: ReportsPerson[],
  config: OfferConfig | null,
  prices: { talent: number | null; agency: number | null },
  discountRate: number,
) {
  const accounts = offerAccounts(people),
    peopleOf = (rows: OfferAccount[]) => unique(rows.flatMap((a) => a.people)),
    placed = (kind: "talent" | "agency") => accounts.filter((a) => a.kind === kind && a.place),
    inGroup = (group: OfferGroup) => accounts.filter((a) => a.group === group),
    members = inGroup("launch_event"),
    free = accounts.filter((a) => a.free_end),
    current = free.filter((a) => (a.days_left ?? -1) >= 0),
    ending = current.filter((a) => (a.days_left ?? 0) <= ENDING_SOON_DAYS),
    sheet = config?.sheet_imported ?? false,
    priced = prices.talent !== null && prices.agency !== null;
  const monthlyCents = (a: OfferAccount) => {
    const price = prices[a.kind] ?? 0;
    return a.group === "launch_event" && a.discount_status !== "lost"
      ? Math.round(price * (1 - discountRate))
      : price;
  };
  const status = (code: string) => members.filter((a) => a.discount_status === code);
  const keepBys = members
    .filter((a) => a.discount_status !== "lost" && a.keep_by)
    .map((a) => a.keep_by ?? "")
    .sort();
  const metric = (label: string, rows: OfferAccount[], helper: string): Metric => ({
    label,
    value: rows.length,
    people: peopleOf(rows),
    helper,
  });
  return {
    config,
    accounts,
    /** First group and Founding Member places in registration order. */
    list: accounts.filter((a) => a.group !== "none"),
    places: [
      {
        label: "Talent places used",
        value: placed("talent").length,
        ...(config ? { total: config.talent_places } : {}),
        people: peopleOf(placed("talent")),
      },
      {
        label: "Agency places used",
        value: placed("agency").length,
        ...(config ? { total: config.agency_places } : {}),
        people: peopleOf(placed("agency")),
      },
    ] satisfies Metric[],
    groups: [
      metric("First group members", inGroup("founding"), "First to register, 6 months free"),
      sheet
        ? metric("Founding Members", members, "6 months at no charge, then 20% off a paid plan")
        : {
            label: "Founding Members",
            value: "Awaiting sheet",
            people: [],
            helper: AWAITING_SHEET,
          },
      metric("No launch offer", inGroup("none"), "Registered without a launch offer"),
    ] satisfies Metric[],
    free: [
      metric("Accounts in free period", current, "Free period has not ended yet"),
      metric(
        `Free periods ending within ${ENDING_SOON_DAYS} days`,
        ending,
        "Ending soon, counted from today",
      ),
    ] satisfies Metric[],
    ending: { accounts: ending, people: peopleOf(ending) },
    months: unique(free.map((a) => sastDay(a.free_end ?? "").slice(0, 7)))
      .sort()
      .map((month) => {
        const rows = free.filter((a) => sastDay(a.free_end ?? "").slice(0, 7) === month);
        return {
          month,
          accounts: rows.length,
          talent: rows.filter((a) => a.kind === "talent").length,
          agencies: rows.filter((a) => a.kind === "agency").length,
          people: peopleOf(rows),
          revenue_cents: priced ? rows.reduce((n, a) => n + monthlyCents(a), 0) : null,
        };
      }),
    discount: {
      sheet_imported: sheet,
      figures: [
        metric("Founding Members", members, "Hold 20% off a paid plan while kept"),
        metric("Kept", status("kept"), "Signed in within the last 6 months"),
        metric("At risk", status("at_risk"), "Keep-by date within 30 days"),
        metric("Lost", status("lost"), "No sign-in by the keep-by date"),
        metric("Reinstated", status("reinstated"), "Given back by a Reports Owner"),
        metric(
          "For review",
          status("for_review"),
          "Sign-ins were not being recorded during the window",
        ),
      ] satisfies Metric[],
      at_risk: peopleOf(status("at_risk")),
      holding: peopleOf(members.filter((a) => a.discount_status !== "lost")),
      earliest_keep_by: keepBys[0] ?? null,
    },
    /** Accounts paying the discounted price, for the revenue figures. */
    discounted: {
      talent: members.filter((a) => a.kind === "talent" && a.discount_status !== "lost").length,
      agency: members.filter((a) => a.kind === "agency" && a.discount_status !== "lost").length,
    },
  };
}
export type OfferSummary = ReturnType<typeof offerSummary>;
/** One account's offer as download columns, in plain words. */
export function offerRow(a: OfferAccount) {
  return {
    Account: a.name,
    "Account type": a.kind === "agency" ? "Agency" : "Talent",
    "Offer group": OFFER_GROUP_LABEL[a.group],
    Place: a.place ?? "",
    Registered: a.registered_at ?? "",
    "Free period start": a.free_start ?? "",
    "Free period end": a.free_end ?? "",
    "Days left": a.free_end ? daysLeftLabel(a.days_left) : "",
    "Discount status": discountLabel(a.discount_status),
    "Keep-by date": a.keep_by ?? "",
    "People on the account": a.people.length,
  };
}

const RESULT_LABEL: Record<string, string> = {
  completed: "Completed",
  failed: "Failed",
  unavailable: "Unavailable",
  skipped_opted_out: "Skipped (AI switched off)",
  queued: "In progress",
  processing: "In progress",
};
const OUTCOME_LABEL: Record<string, string> = {
  accepted: "Accepted as-is",
  changed: "Changed",
  not_used: "Not used",
  not_filed: "Not filed yet",
};
export const aiResultLabel = (status: string | null | undefined) =>
  RESULT_LABEL[status ?? ""] ?? "Not recorded";
export const aiOutcomeLabel = (outcome: string | null | undefined) =>
  outcome ? (OUTCOME_LABEL[outcome] ?? "Not recorded") : "No suggestion";
/** Counts for a set of analyses. One row is one document; retries are in its attempts. */
export function aiCounts(rows: RecordRow[]) {
  const by = (status: string) => rows.filter((r) => r.status === status).length,
    used = (outcome: string) => rows.filter((r) => r.source === outcome).length,
    skipped = by("skipped_opted_out");
  return {
    total: rows.length - skipped,
    completed: by("completed"),
    failed: by("failed"),
    unavailable: by("unavailable"),
    skipped,
    in_progress: by("queued") + by("processing"),
    accepted: used("accepted"),
    changed: used("changed"),
    not_used: used("not_used"),
    not_filed: used("not_filed"),
  };
}
const monthsBetween = (from: string, to: string) => {
  const months: string[] = [];
  let [y, m] = [Number(from.slice(0, 4)), Number(from.slice(5, 7))];
  while (`${y}-${String(m).padStart(2, "0")}` <= to.slice(0, 7)) {
    months.push(`${y}-${String(m).padStart(2, "0")}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return months;
};
/** AI analyses requested by people in the People list, from the first recorded day. */
export const aiRecords = (records: RecordRow[]) =>
  records.filter(
    (r) => r.kind === "ai_analysis" && !!r.person_id && sastDay(r.at) >= AI_USAGE_START,
  );
export function aiSummary(input: {
  records: RecordRow[];
  /** Registered agency staff and talent in the People list. */
  users: ReportsPerson[];
  agencies: { id: string; name: string }[];
  from: string;
  to: string;
  prior: { from: string; to: string } | null;
  weeks: { from: string; to: string; label: string }[];
  /** Documents uploaded in the period, for the share filed with AI. */
  uploads: number;
}) {
  const { from, to, prior, users } = input,
    known = new Set(users.map((p) => p.person_id)),
    all = aiRecords(input.records).filter((r) => known.has(r.person_id ?? "")),
    upTo = all.filter((r) => sastDay(r.at) <= to),
    inPeriod = all.filter((r) => inRange(r.at, from, to)),
    before = prior ? all.filter((r) => inRange(r.at, prior.from, prior.to)) : null,
    requested = (rows: RecordRow[]) => rows.filter((r) => r.status !== "skipped_opted_out"),
    ids = (rows: RecordRow[]) => unique(rows.map((r) => r.person_id)),
    with_ = (rows: RecordRow[], status: string) => rows.filter((r) => r.status === status),
    used = (rows: RecordRow[], outcome: string) => rows.filter((r) => r.source === outcome),
    months = monthsBetween(AI_USAGE_START, to < AI_USAGE_START ? AI_USAGE_START : to);
  const c = aiCounts(inPeriod),
    finished = c.completed + c.failed + c.unavailable,
    filed = c.accepted + c.changed + c.not_used,
    on = users.filter((p) => p.ai_enabled === true),
    aiUsers = ids(requested(inPeriod)),
    withAi = [...used(inPeriod, "accepted"), ...used(inPeriod, "changed")];
  const byMonth = (rows: RecordRow[]) =>
    months.map((month) => ({
      month,
      ...aiCounts(rows.filter((r) => sastDay(r.at).slice(0, 7) === month)),
    }));
  const usage = (rows: RecordRow[]) => {
    const now = rows.filter((r) => inRange(r.at, from, to)),
      then = prior ? rows.filter((r) => inRange(r.at, prior.from, prior.to)) : null,
      counts = aiCounts(now),
      previous = then ? aiCounts(then).total : null;
    return {
      ...counts,
      previous,
      change: previous === null ? null : counts.total - previous,
      last_use:
        requested(rows.filter((r) => sastDay(r.at) <= to))
          .map((r) => r.at)
          .sort()
          .at(-1) ?? null,
      months: byMonth(rows.filter((r) => sastDay(r.at) <= to)),
    };
  };
  const rate = (label: string, n: RecordRow[], d: number, helper: string): Metric => ({
    label,
    value: pct(n.length, d),
    unit: "%",
    total: d,
    people: ids(n),
    helper: `${n.length} of ${d} ${helper} · ${pct(n.length, d)}%`,
  });
  const metrics: Metric[] = [
    {
      label: "AI filing switched on",
      value: on.length,
      total: users.length,
      people: on.map((p) => p.person_id),
    },
    {
      label: "AI users",
      value: aiUsers.length,
      total: users.length,
      people: aiUsers,
      ...(before ? { previous: ids(requested(before)).length } : {}),
      helper: "Requested at least one analysis in the period",
    },
    {
      label: "Documents analysed",
      value: c.total,
      people: aiUsers,
      ...(before ? { previous: aiCounts(before).total } : {}),
      helper: "One per document; retries count once",
    },
    rate("Success rate", with_(inPeriod, "completed"), finished, "finished analyses completed"),
    rate("Suggestions accepted as-is", used(inPeriod, "accepted"), filed, "filed suggestions"),
    rate("Documents filed with AI", withAi, input.uploads, "documents uploaded"),
  ];
  const count = (label: string, rows: RecordRow[], helper?: string): Metric => ({
    label,
    value: rows.length,
    people: ids(rows),
    ...(helper ? { helper } : {}),
  });
  return {
    started: AI_USAGE_START,
    months,
    metrics,
    results: [
      count("Completed", with_(inPeriod, "completed")),
      count("Failed", with_(inPeriod, "failed")),
      count("Unavailable", with_(inPeriod, "unavailable"), "The AI service could not be reached"),
      count(
        "Skipped because AI was switched off",
        with_(inPeriod, "skipped_opted_out"),
        "The file was never sent",
      ),
    ] satisfies Metric[],
    outcomes: [
      count("Accepted as-is", used(inPeriod, "accepted")),
      count("Changed", used(inPeriod, "changed")),
      count("Not used", used(inPeriod, "not_used")),
    ] satisfies Metric[],
    adoption: [metrics[0], metrics[1], metrics[5]].filter((m): m is Metric => !!m),
    weeks: input.weeks.map((w) => {
      const rows = requested(all.filter((r) => inRange(r.at, w.from, w.to)));
      return {
        ...w,
        analysed: rows.length,
        completed: with_(rows, "completed").length,
        people: ids(rows),
      };
    }),
    profiles: users
      .map((p) => ({
        person_id: p.person_id,
        name: p.name,
        account_type: p.account_type,
        agency_ids: p.agency_ids,
        agency_names: p.agency_names,
        enabled: p.ai_enabled ?? null,
        ...usage(all.filter((r) => r.person_id === p.person_id)),
      }))
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)),
    agencies: input.agencies.map((a) => {
      const rows = all.filter((r) => r.type === "agency" && r.agency_id === a.id);
      return {
        id: a.id,
        name: a.name,
        people: ids(requested(rows.filter((r) => inRange(r.at, from, to)))),
        ...usage(rows),
      };
    }),
    /** Every analysis up to the period end, for the downloads. */
    records: upTo,
  };
}
export type AiSummary = ReturnType<typeof aiSummary>;
