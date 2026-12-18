import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { AllowanceHistory } from "./reports-allowances";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { ReportsInput, reportDefaults, type ReportsFilters } from "./reports-contract";
import { assertReportPermission } from "./reports-access";
import { databaseError } from "./security-errors";
import { requestSignal } from "./request-abort.server";
import {
  HistorySnapshot,
  HistoryRecord,
  OfferConfigSchema,
  analyseHistory,
  DATASETS,
  datasetRows,
  SECTIONS,
  SECTION_IDS,
  sectionRows,
  type SectionId,
  type PlanPrices,
  type Spend,
} from "./reports-analytics";
import { redactReportEmails } from "./reports-launch-scope";
import { sastDay } from "./sign-in-metering";
const Input = ReportsInput.and(
  z.object({
    prior: z.object({ from: z.string(), to: z.string() }).nullable().default(null),
    firstDate: z.string(),
  }),
);
/** People-list refinements never narrow the section figures; a drill-down applies them afterwards. */
const sectionFilters = (f: ReportsFilters): ReportsFilters => ({
  ...f,
  people: [],
  search: "",
  stage: "all",
  activity: "all",
  offer: "all",
  ending: "all",
  allowance: "all",
  reminders: "all",
  marketing: "all",
});
async function loadHistory(
  from: string,
  to: string,
  filters: ReportsFilters,
  asOf: string,
  /** A screen load passes the request's signal: a superseded load starts no further query. */
  signal: AbortSignal = new AbortController().signal,
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  signal.throwIfAborted();
  // A lost Founding Member discount is recorded once, permanently, before anything is reported.
  const recorded = await supabaseAdmin.rpc("reports_record_discount_losses");
  if (recorded.error)
    throw databaseError(
      recorded.error,
      "Founding Member discounts could not be checked. Please try again.",
    );
  signal.throwIfAborted();
  const result = await supabaseAdmin
    .rpc("reports_history_snapshot", {
      _from: from,
      _to: to,
      _filters: filters,
      _as_of: asOf,
    })
    .abortSignal(signal);
  if (result.error)
    throw databaseError(result.error, "Historical reports could not be loaded. Please try again.");
  // Launch offer settings and AI filing usage (usage only, never contents) join the same history.
  signal.throwIfAborted();
  const [allowance, offer, ai, members, events, targets] = await Promise.all([
    supabaseAdmin.rpc("reports_allowance_history", { _as_of: asOf }).abortSignal(signal),
    supabaseAdmin.rpc("reports_launch_offer_config"),
    supabaseAdmin.rpc("reports_ai_usage", { _as_of: asOf }),
    supabaseAdmin
      .from("reports_launch_members")
      .select(
        "account_kind,account_id,account_name,source,reason,added_at,removed_at,removed_reason",
      )
      .order("added_at"),
    supabaseAdmin
      .from("reports_launch_discount_events")
      .select("account_kind,account_id,status,at,keep_by,reason")
      .order("at"),
    supabaseAdmin.from("reports_targets").select("onboarding_rate,active_users").maybeSingle(),
  ]);
  const failed =
    allowance.error ?? offer.error ?? ai.error ?? members.error ?? events.error ?? targets.error;
  if (failed)
    throw databaseError(
      failed,
      "Launch offers and AI usage could not be loaded. Please try again.",
    );
  const history = HistorySnapshot.parse(result.data);
  return {
    ...history,
    offer: OfferConfigSchema.parse(offer.data),
    allowance: AllowanceHistory.parse(allowance.data),
    targets: targets.data
      ? {
          onboarding_rate:
            targets.data.onboarding_rate === null ? null : Number(targets.data.onboarding_rate),
          active_users: targets.data.active_users,
        }
      : null,
    discount_log: { members: members.data ?? [], events: events.data ?? [] },
    records: [...history.records, ...z.array(HistoryRecord).parse(ai.data)],
  };
}
async function loadSpend(client: SupabaseClient<Database>): Promise<Spend[]> {
  const result = await client
    .from("reports_channel_spend")
    .select("channel,month,amount_cents")
    .order("month");
  if (result.error)
    throw databaseError(result.error, "Acquisition spend could not be loaded. Please try again.");
  return result.data.map((s) => ({
    channel: s.channel,
    month: s.month.slice(0, 7),
    amount_cents: Number(s.amount_cents),
  }));
}
async function loadPrices(client: SupabaseClient<Database>): Promise<PlanPrices> {
  const result = await client.from("reports_plan_prices").select("plan,monthly_cents");
  if (result.error)
    throw databaseError(result.error, "Plan prices could not be loaded. Please try again.");
  const price = (plan: string) => {
    const row = result.data.find((r) => r.plan === plan);
    return row ? Number(row.monthly_cents) : null;
  };
  return { talent: price("talent"), agency: price("agency") };
}
export const getReportsAnalytics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => Input.parse(d))
  .handler(async ({ context, data }) => {
    await assertReportPermission(context.supabase, "view_reports");
    const asOf = data.asOf ?? new Date().toISOString();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [h, spend, prices, email] = await Promise.all([
      loadHistory(data.from, data.to, sectionFilters(data.filters), asOf, requestSignal()),
      loadSpend(context.supabase),
      loadPrices(context.supabase),
      supabaseAdmin.from("email_centre_settings").select("domain_verified").maybeSingle(),
    ]);
    return {
      /** What the "Finish setting up reporting" checklist cannot read from the figures. */
      setup: { email_connected: email.data?.domain_verified === true },
      ...analyseHistory(
        h,
        data.from,
        data.to,
        data.prior,
        data.firstDate,
        spend,
        prices,
        sastDay(asOf),
      ),
      dataset_counts: Object.fromEntries(
        DATASETS.map((d) => [d.id, datasetRows(h, d.id, data.from, data.to, false).length]),
      ),
    };
  });
const ExportInput = Input.and(
  z.object({ dataset: z.string(), fullHistory: z.boolean().default(false) }),
);
export const exportHistoricalReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => ExportInput.parse(d))
  .handler(async ({ context, data }) => {
    await assertReportPermission(context.supabase, "download_raw_data");
    if (data.includeEmails)
      await assertReportPermission(context.supabase, "include_email_addresses");
    if (data.dataset !== "all" && !DATASETS.some((d) => d.id === data.dataset))
      throw new Error("Choose an available dataset.");
    const asOf = data.asOf ?? new Date().toISOString();
    const to = data.fullHistory ? sastDay(asOf) : data.to;
    const from = data.fullHistory ? data.firstDate : data.from,
      filters = data.fullHistory
        ? { ...reportDefaults, accounts: "all" as const }
        : sectionFilters(data.filters);
    const h = await loadHistory(from, to, filters, asOf);
    const datasets = DATASETS.filter((d) => data.dataset === "all" || d.id === data.dataset).map(
      (d) => ({
        id: d.id,
        label: d.label,
        rows: datasetRows(h, d.id, from, to, data.includeEmails),
      }),
    );
    const receipt = await context.supabase.from("reports_export_history").insert({
      admin_id: context.userId,
      dataset: data.dataset,
      filters: { ...filters, from, to, full_history: data.fullHistory },
      email_included: data.includeEmails,
      row_count: datasets.reduce((n, d) => n + d.rows.length, 0),
    });
    if (receipt.error) throw databaseError(receipt.error, "The download could not be recorded.");
    await assertReportPermission(context.supabase, "download_raw_data");
    if (data.includeEmails)
      await assertReportPermission(context.supabase, "include_email_addresses");
    return data.includeEmails ? datasets : redactReportEmails(datasets);
  });
/** One section's own records for the current filters. Email addresses are never included. */
export const exportReportSection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    Input.and(
      z.object({
        section: z.custom<SectionId>(
          (v) => typeof v === "string" && SECTION_IDS.some((id) => id === v),
          "Choose an available section.",
        ),
      }),
    ).parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertReportPermission(context.supabase, "download_raw_data");
    const asOf = data.asOf ?? new Date().toISOString();
    const filters = sectionFilters(
      data.section.startsWith("business_")
        ? { ...data.filters, accounts: "real" as const }
        : data.filters,
    );
    const [h, spend, prices] = await Promise.all([
      loadHistory(data.from, data.to, filters, asOf),
      loadSpend(context.supabase),
      loadPrices(context.supabase),
    ]);
    const analytics = analyseHistory(
      h,
      data.from,
      data.to,
      data.prior,
      data.firstDate,
      spend,
      prices,
    );
    const rows = redactReportEmails(sectionRows(h, analytics, data.section));
    const receipt = await context.supabase.from("reports_export_history").insert({
      admin_id: context.userId,
      dataset: `Section: ${SECTIONS[data.section]}`,
      filters: { ...filters, from: data.from, to: data.to, as_of: asOf },
      email_included: false,
      row_count: rows.length,
    });
    if (receipt.error) throw databaseError(receipt.error, "The download could not be recorded.");
    return { id: data.section.replaceAll("_", "-"), label: SECTIONS[data.section], rows };
  });
/** Board pack figures: always real accounts, from the first record to today. */
export const exportInvestorPack = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        firstDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        asOf: z.string().datetime({ offset: true }).optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertReportPermission(context.supabase, "download_raw_data");
    const asOf = data.asOf ?? new Date().toISOString(),
      to = sastDay(asOf),
      filters = { ...reportDefaults, accounts: "real" as const, preset: "all" as const };
    const [h, spend, prices] = await Promise.all([
      loadHistory(data.firstDate, to, filters, asOf),
      loadSpend(context.supabase),
      loadPrices(context.supabase),
    ]);
    const a = analyseHistory(h, data.firstDate, to, null, data.firstDate, spend, prices);
    const receipt = await context.supabase.from("reports_export_history").insert({
      admin_id: context.userId,
      dataset: "Investor pack",
      filters: { ...filters, from: data.firstDate, to, as_of: asOf },
      email_included: false,
      row_count: a.months.length,
    });
    if (receipt.error) throw databaseError(receipt.error, "The download could not be recorded.");
    const count = (
      figures: {
        label: string;
        value: number | string;
        total?: number;
        unit?: string;
        helper?: string;
      }[],
    ) =>
      figures.map((f) => ({
        label: f.label,
        value: `${f.value}${f.unit ?? ""}`,
        context:
          f.helper ?? (f.total !== undefined && typeof f.value === "number" ? `of ${f.total}` : ""),
      }));
    return {
      generated_at: asOf,
      from: data.firstDate,
      to,
      launch: a.launch,
      revenue: {
        set: a.revenue.set,
        rows: a.revenue.rows,
        committed_cents: a.revenue.committed_cents,
        average_cents: a.revenue.average_cents,
      },
      business: count(a.figures.business),
      launch_progress: count(a.figures.launch),
      network: count(a.figures.network),
      adoption: count(a.figures.adoption),
      trust: count(a.figures.trust),
      quality: count(a.figures.quality),
      agencies: count(a.figures.agencies),
      months: a.months.map((m) => ({
        month: m.month,
        talent: m.talent,
        agencies: m.agencies,
        total: m.total,
        active: m.active,
        invitations_sent: m.invitations_sent,
        invitations_accepted: m.invitations_accepted,
        documents: m.documents,
      })),
      acquisition: a.acquisition.map((r) => ({
        channel: r.channel,
        registered: r.registered,
        spend: r.spend,
        cost: r.cost,
      })),
    };
  });
export const setReportChannelSpend = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        channel: z.string().regex(/^[a-z_]{1,40}$/, "Choose a channel."),
        month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Choose a month."),
        amount: z.number().min(0).max(1_000_000_000).nullable(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertReportPermission(context.supabase, "manage_spend");
    const result = await context.supabase.rpc("reports_set_channel_spend", {
      _channel: data.channel,
      _month: `${data.month}-01`,
      // The database clears the entry when no amount is given.
      ...(data.amount === null ? {} : { _amount_cents: Math.round(data.amount * 100) }),
    });
    if (result.error)
      throw databaseError(result.error, "The spend could not be saved. Please try again.");
    return { ok: true };
  });
/** Plan prices for the Launch admin settings form. */
export const getReportPlanPrices = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertReportPermission(context.supabase, "view_reports");
    return loadPrices(context.supabase);
  });
const Price = z.number().min(0).max(1_000_000).nullable();
/** Reports Owners only; the database checks again and records every change. */
export const setReportPlanPrices = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ talent: Price, agency: Price }).parse(d))
  .handler(async ({ context, data }) => {
    await assertReportPermission(context.supabase, "manage_prices");
    for (const plan of ["talent", "agency"] as const) {
      const amount = data[plan];
      const result = await context.supabase.rpc("reports_set_plan_price", {
        _plan: plan,
        // The database clears the price when no amount is given.
        ...(amount === null ? {} : { _monthly_cents: Math.round(amount * 100) }),
      });
      if (result.error)
        throw databaseError(result.error, "The plan prices could not be saved. Please try again.");
    }
    return { ok: true };
  });
/** The "First group places count from" date for the Launch admin settings form. */
export const getReportOfferSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertReportPermission(context.supabase, "view_reports");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("reports_launch_offer_config");
    if (result.error)
      throw databaseError(result.error, "Launch offer settings could not be loaded.");
    return OfferConfigSchema.parse(result.data);
  });
/** Optional onboarding-rate and active-users targets. */
export const getReportTargets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertReportPermission(context.supabase, "view_reports");
    const result = await context.supabase
      .from("reports_targets")
      .select("onboarding_rate,active_users")
      .maybeSingle();
    if (result.error) throw databaseError(result.error, "Reporting targets could not be loaded.");
    return {
      onboarding_rate:
        result.data?.onboarding_rate == null ? null : Number(result.data.onboarding_rate),
      active_users: result.data?.active_users ?? null,
    };
  });
/** Reports Owners only; the database checks again and records every change. */
export const setReportTargets = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        onboarding_rate: z.number().gt(0).max(100).nullable(),
        active_users: z.number().int().positive().max(10000000).nullable(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertReportPermission(context.supabase, "manage_offers");
    const result = await context.supabase.rpc("reports_set_targets", {
      ...(data.onboarding_rate === null ? {} : { _onboarding_rate: data.onboarding_rate }),
      ...(data.active_users === null ? {} : { _active_users: data.active_users }),
    });
    if (result.error)
      throw databaseError(result.error, "The targets could not be saved. Please try again.");
    return { ok: true };
  });
/** Reports Owners only; the database checks again and records every change. */
export const setReportFoundingFrom = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid date.")
          .nullable(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertReportPermission(context.supabase, "manage_offers");
    const result = await context.supabase.rpc("reports_set_founding_from", {
      // The database goes back to launch day when no date is given.
      ...(data.date === null ? {} : { _date: data.date }),
    });
    if (result.error)
      throw databaseError(
        result.error,
        "The first group places date could not be saved. Please try again.",
      );
    return { ok: true };
  });
const SheetRows = z
  .array(z.object({ name: z.string().max(200), email: z.string().max(320) }))
  .min(1, "The sheet has no rows.")
  .max(2000, "The sheet has more than 2,000 rows.");
const SheetMatch = z.array(
  z.object({
    row: z.number(),
    name: z.string(),
    email: z.string(),
    account_kind: z.string().nullable(),
    account_name: z.string().nullable(),
    result: z.enum(["matched", "not_eligible", "not_found"]),
    reason: z.string(),
  }),
);
const Reason = z.string().trim().min(3, "Give a short written reason.").max(500);
const Account = z.object({ kind: z.enum(["talent", "agency"]), accountId: z.string().max(100) });
/** Launch admin › Launch sign-up sheet: members, imports and the accounts that can be added. */
export const getLaunchSheet = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertReportPermission(context.supabase, "view_reports");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [members, imports, offers] = await Promise.all([
      context.supabase
        .from("reports_launch_members")
        .select("id,account_kind,account_id,account_name,source,reason,added_at")
        .is("removed_at", null)
        .order("added_at"),
      context.supabase
        .from("reports_launch_sheet_imports")
        .select("id,file_name,counts,imported_at,cleared_at")
        .order("imported_at", { ascending: false })
        .limit(5),
      supabaseAdmin.rpc("reports_launch_offers"),
    ]);
    const failed = members.error ?? imports.error ?? offers.error;
    if (failed) throw databaseError(failed, "The launch sign-up sheet could not be loaded.");
    const accounts = new Map<
      string,
      { kind: string; id: string; name: string; status: string; keep_by: string | null }
    >();
    for (const o of offers.data ?? [])
      accounts.set(`${o.account_kind}:${o.account_id}`, {
        kind: o.account_kind,
        id: o.account_id,
        name: o.account_name,
        status: o.discount_status,
        keep_by: o.keep_by,
      });
    return {
      members: (members.data ?? []).map((m) => {
        const a = accounts.get(`${m.account_kind}:${m.account_id}`);
        return { ...m, status: a?.status ?? "not_member", keep_by: a?.keep_by ?? null };
      }),
      imports: imports.data ?? [],
      /** Real registered accounts that are not members yet, for adding one by hand. */
      candidates: [...accounts.values()]
        .filter((a) => !(members.data ?? []).some((m) => m.account_id === a.id))
        .map((a) => ({ kind: a.kind, id: a.id, name: a.name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  });
export const previewLaunchSheet = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ rows: SheetRows }).parse(d))
  .handler(async ({ context, data }) => {
    await assertReportPermission(context.supabase, "manage_offers");
    const result = await context.supabase.rpc("reports_sheet_preview", { _rows: data.rows });
    if (result.error)
      throw databaseError(result.error, "The sheet could not be checked. Please try again.");
    return SheetMatch.parse(result.data);
  });
export const importLaunchSheet = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        fileName: z.string().trim().min(1).max(200),
        rows: SheetRows,
        replace: z.boolean(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertReportPermission(context.supabase, "manage_offers");
    const result = await context.supabase.rpc("reports_sheet_import", {
      _file: data.fileName,
      _rows: data.rows,
      _replace: data.replace,
    });
    if (result.error)
      throw databaseError(result.error, "The sheet could not be imported. Please try again.");
    return z
      .object({
        rows: z.number(),
        matched: z.number(),
        not_eligible: z.number(),
        not_found: z.number(),
      })
      .parse(result.data);
  });
export const clearLaunchSheet = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ reason: Reason }).parse(d))
  .handler(async ({ context, data }) => {
    await assertReportPermission(context.supabase, "manage_offers");
    const result = await context.supabase.rpc("reports_sheet_clear", { _reason: data.reason });
    if (result.error)
      throw databaseError(result.error, "The sheet could not be removed. Please try again.");
    return { removed: result.data };
  });
export const setLaunchMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => Account.extend({ add: z.boolean(), reason: Reason }).parse(d))
  .handler(async ({ context, data }) => {
    await assertReportPermission(context.supabase, "manage_offers");
    const result = await context.supabase.rpc("reports_member_set", {
      _kind: data.kind,
      _account_id: data.accountId,
      _add: data.add,
      _reason: data.reason,
    });
    if (result.error)
      throw databaseError(result.error, "The member could not be changed. Please try again.");
    return { ok: true };
  });
export const reinstateLaunchDiscount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => Account.extend({ reason: Reason }).parse(d))
  .handler(async ({ context, data }) => {
    await assertReportPermission(context.supabase, "manage_offers");
    const result = await context.supabase.rpc("reports_discount_reinstate", {
      _kind: data.kind,
      _account_id: data.accountId,
      _reason: data.reason,
    });
    if (result.error)
      throw databaseError(result.error, "The discount could not be reinstated. Please try again.");
    return { ok: true };
  });
export const listReportDownloads = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertReportPermission(context.supabase, "view_reports");
    const result = await context.supabase
      .from("reports_export_history")
      .select("id,dataset,row_count,email_included,created_at")
      .eq("admin_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (result.error) throw databaseError(result.error, "Download history could not be loaded.");
    return result.data;
  });
