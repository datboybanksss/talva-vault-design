import { createFileRoute, Navigate, useNavigate } from "@tanstack/react-router";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { useIsFetching, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Download, Printer, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ReportsFilterBar } from "@/components/admin/reports-filter-bar";
import { ReportsPeople } from "@/components/admin/reports-people";
import { ReportsDataExports } from "@/components/admin/reports-data-exports";
import {
  OverviewPanels,
  GrowthPanels,
  EngagementPanels,
  AgencyPanels,
  BusinessPanels,
  ReportActionsProvider,
  type ReportActions,
} from "@/components/admin/reports-analytics-panels";
import {
  REPORT_TABS,
  REPORT_TAB_LABELS,
  REPORT_PRIMARY_TABS,
  REPORT_EXPLORE_TABS,
  REPORT_PRINT_TABS,
  ReportFilters,
  reportDefaults,
  reportPeriod,
  roleCan,
  type ReportsFilters,
} from "@/lib/reports-contract";
import {
  getReportsOptions,
  getReportsNorthStar,
  exportReportsEvidence,
} from "@/lib/reports.functions";
import {
  getReportsAnalytics,
  exportHistoricalReport,
  exportReportSection,
  exportInvestorPack,
} from "@/lib/reports-analytics.functions";
import { DATASETS, SECTION_IDS, type SectionId } from "@/lib/reports-analytics";
import { ReportsDrillPanel, type ReportDrill } from "@/components/admin/reports-drill-panel";
import { ReportSkeleton } from "@/components/admin/report-skeleton";
import { useStackedTables } from "@/hooks/use-stacked-tables";
import { downloadReportTables } from "@/lib/reports-export-browser";
import {
  REPORTS_DEFINITIONS,
  REPORTS_DEFINITIONS_DATE,
  REPORTS_DEFINITIONS_VERSION,
} from "@/lib/reports-definitions";
import { ReportDefinitionsAccordion } from "@/components/admin/report-definitions-accordion";
import { fmtDate } from "@/lib/display-dates";
import { toast } from "sonner";
import { friendlyError } from "@/lib/friendly-error";
import { useSessionReady } from "@/hooks/use-session-ready";
const text = (value: string) => fallback(z.string(), value).default(value);
const searchSchema = z.object({
  tab: text("overview"),
  preset: text("30d"),
  compare: text("previous"),
  accounts: text("real"),
  account_type: text("all"),
  agencies: fallback(z.array(z.string()), []).default([]),
  people: fallback(z.array(z.string()), []).default([]),
  talent: text("all"),
  source: text("all"),
  method: text("all"),
  joined: text(""),
  status: text("any"),
  from: text(""),
  to: text(""),
  search: text(""),
  stage: text("all"),
  activity: text("all"),
  offer: text("all"),
  ending: text("all"),
  allowance: text("all"),
  reminders: text("all"),
  marketing: text("all"),
  type: text(""),
  drill: text(""),
});
export const Route = createFileRoute("/admin/reporting")({
  validateSearch: zodValidator(searchSchema),
  head: () => ({
    meta: [
      { title: "Reports · TalVault Admin" },
      {
        name: "description",
        content:
          "Permission-controlled TalVault Reports with shared filters, sign-in activity and downloadable People records.",
      },
      { property: "og:title", content: "Reports · TalVault Admin" },
      {
        property: "og:description",
        content: "TalVault registration, sign-in activity and private reporting data.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ReportsPage,
});
function ReportsPage() {
  const sessionReady = useSessionReady(),
    search = Route.useSearch(),
    navigate = useNavigate({ from: "/admin/reporting" });
  const parsed = ReportFilters.safeParse(search),
    filters = parsed.success ? parsed.data : reportDefaults,
    tab = REPORT_TABS.find((t) => t === search.tab) ?? "overview";
  const optionsFn = useServerFn(getReportsOptions),
    analyticsFn = useServerFn(getReportsAnalytics),
    northFn = useServerFn(getReportsNorthStar),
    exportFn = useServerFn(exportHistoricalReport),
    sectionFn = useServerFn(exportReportSection),
    evidenceFn = useServerFn(exportReportsEvidence),
    investorFn = useServerFn(exportInvestorPack);
  const [printing, setPrinting] = useState(false),
    [drill, setDrill] = useState<ReportDrill | null>(null);
  const root = useRef<HTMLDivElement>(null);
  useStackedTables(root);
  const [busy, setBusy] = useState(false),
    [fullHistory, setFullHistory] = useState(false);
  const options = useQuery({
    queryKey: ["admin", "reports-options"],
    queryFn: () => optionsFn(),
    enabled: sessionReady,
    retry: false,
    staleTime: 30000,
  });
  const o = options.data,
    period = o ? reportPeriod(filters, o.as_of, o.launch_date, o.first_date) : null;
  // People-list refinements (a drill-down, search, stage, activity) never narrow the sections.
  const sectionFilters = {
    ...filters,
    people: [],
    search: "",
    stage: "all" as const,
    activity: "all" as const,
    offer: "all" as const,
    ending: "all" as const,
    allowance: "all" as const,
    reminders: "all" as const,
    marketing: "all" as const,
  };
  const analyticsFilters =
    tab === "business"
      ? { ...sectionFilters, accounts: "real" as const }
      : tab === "exports" && fullHistory
        ? { ...reportDefaults, accounts: "all" as const }
        : sectionFilters;
  const from = tab === "exports" && fullHistory ? (o?.first_date ?? period?.from) : period?.from;
  const input =
    period && o && from
      ? {
          filters: analyticsFilters,
          from,
          to: period.to,
          prior: period.prior,
          asOf: o.as_of,
          firstDate: o.first_date ?? from,
        }
      : null;
  const analytics = useQuery({
    queryKey: ["admin", "reports-historical-analytics", input],
    enabled: sessionReady && !!input,
    // A newer load (another tab, filter or date) cancels this one instead of leaving it running.
    queryFn: ({ signal }) => {
      if (!input) throw new Error("Choose valid reporting dates.");
      return analyticsFn({ data: input, signal });
    },
    retry: false,
  });
  const fetching = useIsFetching(),
    queryClient = useQueryClient();
  // Printing lays out every tab in order; the print dialog opens once their figures have loaded.
  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false);
    window.addEventListener("afterprint", done);
    return () => window.removeEventListener("afterprint", done);
  }, [printing]);
  useEffect(() => {
    if (!printing || fetching > 0) return;
    const timer = window.setTimeout(() => window.print(), 600);
    return () => window.clearTimeout(timer);
  }, [printing, fetching]);
  const north = useQuery({
    queryKey: ["admin", "reports-north-star", sectionFilters, period, o?.as_of],
    enabled: sessionReady && !!period && !!o && (tab === "overview" || printing),
    queryFn: ({ signal }) => {
      if (!period || !o) throw new Error("Choose valid reporting dates.");
      return northFn({
        data: { filters: sectionFilters, from: period.from, to: period.to, asOf: o.as_of },
        signal,
      });
    },
  });
  const previousNorth = useQuery({
    queryKey: ["admin", "reports-north-star-prior", sectionFilters, period?.prior, o?.as_of],
    enabled: sessionReady && !!period?.prior && !!o && (tab === "overview" || printing),
    queryFn: ({ signal }) => {
      if (!period?.prior || !o) throw new Error("Choose a comparison period.");
      return northFn({
        data: { filters: sectionFilters, ...period.prior, asOf: o.as_of },
        signal,
      });
    },
  });
  // Overview's own figures are only shown there: leaving the tab stops their requests.
  const overviewShown = tab === "overview" || printing;
  useEffect(() => {
    if (overviewShown) return;
    void queryClient.cancelQueries({ queryKey: ["admin", "reports-north-star"] });
    void queryClient.cancelQueries({ queryKey: ["admin", "reports-north-star-prior"] });
  }, [overviewShown, queryClient]);
  function change(next: ReportsFilters) {
    void navigate({ search: (prev) => ({ ...prev, ...next }), replace: true });
  }
  function openTab(next: (typeof REPORT_TABS)[number]) {
    void navigate({
      search: (prev) => ({
        ...prev,
        tab: next,
        // A drill-down belongs to People only; leaving it restores the full list.
        ...(next === "people" ? {} : { people: [], drill: "" }),
      }),
    });
  }
  /** A figure opens its people beside the report; the page, tab and filters stay as they are. */
  function showPeople(ids: string[], label: string) {
    setDrill({ ids: [...new Set(ids)], label, realOnly: tab === "business" });
  }
  function openPeople({ ids, label, realOnly }: ReportDrill) {
    const people = [...new Set(ids)];
    setDrill(null);
    void navigate({
      search: (prev) => ({
        ...prev,
        tab: "people",
        people: people.length ? people : ["no-matching-people"],
        drill: label,
        // Business always reports real accounts, so its people are opened in that scope.
        accounts: realOnly ? "real" : prev.accounts,
        stage: "all",
        activity: "all",
        offer: "all",
        ending: "all",
        allowance: "all",
        reminders: "all",
        marketing: "all",
        search: "",
      }),
    });
  }
  async function run(task: () => Promise<void>, failure: string) {
    setBusy(true);
    try {
      await task();
      toast.success("Report downloaded.");
    } catch (e) {
      toast.error(friendlyError(e, failure));
    } finally {
      setBusy(false);
    }
  }
  function download(
    dataset: string,
    format: "csv" | "xlsx",
    includeEmails: boolean,
    full: boolean,
  ) {
    if (!input) return;
    void run(async () => {
      const tables = await exportFn({
        data: { ...input, dataset, includeEmails, fullHistory: full },
      });
      await downloadReportTables(tables, format, dataset === "all");
    }, "The report could not be downloaded.");
  }
  function downloadSection(section: SectionId | "north_star") {
    if (!input || !period) return;
    void run(async () => {
      if (section === "north_star") {
        const evidence = await evidenceFn({
          data: {
            filters: sectionFilters,
            from: period.from,
            to: period.to,
            asOf: input.asOf,
            dataset: "relationships",
          },
        });
        const rows = evidence.rows.map((row) =>
          Object.fromEntries(evidence.columns.map((column, i) => [column, row[i] ?? ""])),
        );
        await downloadReportTables(
          [{ id: "two-sided-engagement", label: "Two-sided engagement", rows }],
          "csv",
        );
        return;
      }
      const table = await sectionFn({ data: { ...input, section } });
      await downloadReportTables([table], "csv");
    }, "This section could not be downloaded.");
  }
  /** The one visible download on a report tab: every section of that tab, as CSV files. */
  function downloadTab() {
    if (!input) return;
    const sections = SECTION_IDS.filter((id) => id.startsWith(`${tab}_`));
    void run(async () => {
      const tables = [];
      for (const section of sections) tables.push(await sectionFn({ data: { ...input, section } }));
      await downloadReportTables(tables, "csv", tables.length > 1);
    }, "This tab could not be downloaded.");
  }
  function downloadInvestorPack() {
    if (!o?.first_date) return;
    const firstDate = o.first_date;
    void run(async () => {
      const [pack, { buildInvestorPack }] = await Promise.all([
        investorFn({ data: { firstDate, asOf: o.as_of } }),
        import("@/lib/reports-investor-pack"),
      ]);
      await buildInvestorPack(pack, {
        version: REPORTS_DEFINITIONS_VERSION,
        date: REPORTS_DEFINITIONS_DATE,
        definitions: Object.values(REPORTS_DEFINITIONS),
        datasets: DATASETS.map((d) => ({ label: d.label, unit: d.unit, includes: d.includes })),
      });
    }, "The investor pack could not be created.");
  }
  const scope =
    filters.accounts === "all"
      ? "all accounts"
      : filters.accounts === "test"
        ? "test accounts"
        : "real accounts";
  const data = analytics.data,
    canDownload = !!o && roleCan(o.role, "download_raw_data") && !busy;
  // "the previous 30 days" — how the summary sentences name the comparison period.
  const periodDays = period
    ? Math.round((Date.parse(period.to) - Date.parse(period.from)) / 86400000) + 1
    : 0;
  const comparedWith = !period?.prior
    ? null
    : filters.compare === "last_month"
      ? "the same period last month"
      : `the previous ${periodDays} ${periodDays === 1 ? "day" : "days"}`;
  const actions: ReportActions = {
    onPeople: showPeople,
    onDownload: downloadSection,
    onTab: openTab,
    onAccounts: (accounts) => change({ ...filters, accounts, agencies: [] }),
    onInvestorPack: downloadInvestorPack,
    canDownload,
    canManageSpend: !!o && roleCan(o.role, "manage_spend"),
  };
  function renderTab(t: (typeof REPORT_TABS)[number]): ReactNode {
    if (!period || !o) return null;
    switch (t) {
      case "overview":
        return (
          panel && (
            <OverviewPanels
              {...panel}
              comparedWith={comparedWith}
              fewReal={filters.accounts === "real" && panel.data.total_users < 5}
              {...(north.data ? { north: north.data } : {})}
              {...(previousNorth.data ? { previousNorth: previousNorth.data } : {})}
            />
          )
        );
      case "growth":
        return panel && <GrowthPanels {...panel} />;
      case "engagement":
        return panel && <EngagementPanels {...panel} />;
      case "agencies":
        return panel && <AgencyPanels {...panel} />;
      case "people":
        return (
          <ReportsPeople
            key={JSON.stringify({ filters, period })}
            filters={filters}
            from={period.from}
            to={period.to}
            asOf={o.as_of}
            role={o.role}
            onChange={change}
            printing={printing}
            drill={search.drill}
            onClearDrill={() =>
              void navigate({ search: (prev) => ({ ...prev, people: [], drill: "" }) })
            }
          />
        );
      case "business":
        return panel && <BusinessPanels {...panel} />;
      case "exports":
        return (
          data && (
            <ReportsDataExports
              role={o.role}
              counts={data.dataset_counts}
              busy={busy}
              onFullHistory={setFullHistory}
              onDownload={download}
            />
          )
        );
    }
  }
  const panel = data ? { data } : null;
  const isReportTab = REPORT_PRIMARY_TABS.some((t) => t === tab);
  const filterSummary = period
    ? `${fmtDate(period.from)} – ${fmtDate(period.to)}${period.prior ? ` vs ${fmtDate(period.prior.from)} – ${fmtDate(period.prior.to)}` : ""} · ${scope.charAt(0).toUpperCase() + scope.slice(1)}`
    : "Choose valid dates";
  // Launch admin moved to Settings; old links still arrive here.
  if (search.tab === "launch") return <Navigate to="/admin/launch-admin" replace />;
  const tabButton = (t: (typeof REPORT_TABS)[number]) => (
    <Button
      key={t}
      variant="ghost"
      aria-current={tab === t ? "page" : undefined}
      onClick={() => openTab(t)}
    >
      {REPORT_TAB_LABELS[t]}
    </Button>
  );
  return (
    <div className="reports-foundation" ref={root}>
      <header className="report-page-head">
        <div>
          <h1>Reports</h1>
          <p className="mt-1">
            How TalVault is performing, for {scope}
            {filters.accounts === "real" ? " unless you change the filter." : "."}
          </p>
        </div>
        <div className="report-header-right">
          <p className="report-meta">
            {o &&
              `Data refreshed today, ${new Date(o.as_of).toLocaleTimeString("en-ZA", { timeZone: "Africa/Johannesburg", hour: "2-digit", minute: "2-digit" })}`}
          </p>
          <div>
            {isReportTab && (
              <Button variant="outline" disabled={!canDownload || !input} onClick={downloadTab}>
                <Download />
                Download CSV
              </Button>
            )}
            <Button disabled={printing} onClick={() => setPrinting(true)}>
              <Printer />
              Print or save PDF
            </Button>
          </div>
        </div>
      </header>
      {options.isPending && <ReportSkeleton label="Opening Reports" />}
      {options.isError && (
        <div className="flex flex-wrap gap-3 py-6">
          <p>Reports could not be opened. Please retry.</p>
          <Button variant="outline" onClick={() => void options.refetch()}>
            <RefreshCw />
            Retry
          </Button>
        </div>
      )}
      {o && (
        <>
          <ReportsFilterBar filters={filters} options={o} onChange={change} />
          <div className="report-print-summary">
            <p>
              <strong>Filters for this report.</strong>{" "}
              {period
                ? `Period ${fmtDate(period.from)} – ${fmtDate(period.to)}${period.prior ? `, compared with ${fmtDate(period.prior.from)} – ${fmtDate(period.prior.to)}` : ", no comparison"}`
                : "No valid period"}{" "}
              · {scope.charAt(0).toUpperCase() + scope.slice(1)} · Account type:{" "}
              {filters.account_type === "all" ? "all" : filters.account_type.replaceAll("_", " ")} ·
              Agencies:{" "}
              {filters.agencies.length
                ? o.agencies
                    .filter((a) => filters.agencies.includes(a.id))
                    .map((a) => a.name.trim())
                    .join(", ") || `${filters.agencies.length} selected`
                : "all"}{" "}
              · Talent: {filters.talent.replaceAll("_", " ")} · Invitation source:{" "}
              {filters.source.replaceAll("_", " ")} · How invited:{" "}
              {filters.method.replaceAll("_", " ")} · Joined: {filters.joined || "any month"} ·
              Account status: {filters.status} · South African time
            </p>
            <p>
              Business always uses real accounts. Definitions {REPORTS_DEFINITIONS_VERSION}. Printed{" "}
              {fmtDate(o.as_of)}.
            </p>
          </div>
          <div className="report-sticky">
            <nav className="report-tabs" aria-label="Reports tabs">
              {REPORT_PRIMARY_TABS.map(tabButton)}
              <div className="report-tabs-explore" role="group" aria-label="Explore data">
                <span className="report-tabs-label">Explore data</span>
                {REPORT_EXPLORE_TABS.map(tabButton)}
              </div>
            </nav>
            <p className="report-sticky-summary">{filterSummary}</p>
          </div>
          {!period ? (
            <p>Choose valid reporting dates.</p>
          ) : (
            <ReportActionsProvider value={actions}>
              {analytics.isPending && (printing || tab !== "people") && <ReportSkeleton />}
              {analytics.isError && (printing || tab !== "people") && (
                <div className="flex flex-wrap gap-3 py-6">
                  <p>Historical figures could not be loaded.</p>
                  <Button variant="outline" onClick={() => void analytics.refetch()}>
                    <RefreshCw />
                    Retry
                  </Button>
                </div>
              )}
              {(printing ? REPORT_PRINT_TABS : [tab]).map((t) => (
                <section key={t} className="report-print-section" data-report-tab={t}>
                  {printing && <h2 className="report-print-title">{REPORT_TAB_LABELS[t]}</h2>}
                  {renderTab(t)}
                </section>
              ))}
              <ReportsDrillPanel
                drill={drill}
                filters={sectionFilters}
                from={period.from}
                to={period.to}
                asOf={o.as_of}
                role={o.role}
                onClose={() => setDrill(null)}
                onOpenPeople={openPeople}
              />
            </ReportActionsProvider>
          )}
          <ReportDefinitionsAccordion />
        </>
      )}
    </div>
  );
}
