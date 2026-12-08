import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { LaunchReports, ReportingSettings } from "@/components/admin/launch-reports";
import { LaunchPlacesPanel } from "@/components/admin/reports-offer-ai-panels";
import { LaunchSheetPanel } from "@/components/admin/reports-launch-sheet";
import { PlanSettings } from "@/components/admin/plan-settings";
import {
  ReportActionsProvider,
  type ReportActions,
} from "@/components/admin/reports-analytics-panels";
import { ReportsDrillPanel, type ReportDrill } from "@/components/admin/reports-drill-panel";
import { ReportSkeleton } from "@/components/admin/report-skeleton";
import { reportDefaults, reportPeriod, roleCan } from "@/lib/reports-contract";
import { getReportsOptions } from "@/lib/reports.functions";
import { exportReportSection, getReportsAnalytics } from "@/lib/reports-analytics.functions";
import { downloadReportTables } from "@/lib/reports-export-browser";
import { friendlyError } from "@/lib/friendly-error";
import { useSessionReady } from "@/hooks/use-session-ready";
import { useStackedTables } from "@/hooks/use-stacked-tables";

const searchSchema = z.object({ accounts: fallback(z.string(), "real").default("real") });
const SCOPES = ["real", "test", "all"] as const;
export const Route = createFileRoute("/admin/launch-admin")({
  validateSearch: zodValidator(searchSchema),
  head: () => ({
    meta: [
      { title: "Launch admin · TalVault Admin" },
      {
        name: "description",
        content:
          "Launch offer places, the launch sign-up sheet, plan prices, targets and plan allowances.",
      },
      { property: "og:title", content: "Launch admin · TalVault Admin" },
      {
        property: "og:description",
        content: "Owner-controlled, audited launch and reporting settings for TalVault.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LaunchAdminPage,
});
function LaunchAdminPage() {
  const sessionReady = useSessionReady(),
    search = Route.useSearch(),
    navigate = useNavigate({ from: "/admin/launch-admin" });
  const accounts = SCOPES.find((s) => s === search.accounts) ?? "real";
  const optionsFn = useServerFn(getReportsOptions),
    analyticsFn = useServerFn(getReportsAnalytics),
    sectionFn = useServerFn(exportReportSection);
  const [drill, setDrill] = useState<ReportDrill | null>(null),
    [busy, setBusy] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useStackedTables(root);
  const options = useQuery({
    queryKey: ["admin", "reports-options"],
    queryFn: () => optionsFn(),
    enabled: sessionReady,
    retry: false,
    staleTime: 30000,
  });
  const o = options.data,
    // Launch admin always covers the time since launch (or since the first record before launch).
    filters = { ...reportDefaults, accounts, compare: "none" as const },
    period = o
      ? (reportPeriod({ ...filters, preset: "launch" }, o.as_of, o.launch_date, o.first_date) ??
        reportPeriod({ ...filters, preset: "all" }, o.as_of, o.launch_date, o.first_date))
      : null;
  const input =
    period && o
      ? {
          filters,
          from: period.from,
          to: period.to,
          prior: null,
          asOf: o.as_of,
          firstDate: o.first_date ?? period.from,
        }
      : null;
  const analytics = useQuery({
    queryKey: ["admin", "reports-historical-analytics", input],
    enabled: sessionReady && !!input,
    queryFn: () => {
      if (!input) throw new Error("Choose valid reporting dates.");
      return analyticsFn({ data: input });
    },
    retry: false,
  });
  const actions: ReportActions = {
    onPeople: (ids, label) => setDrill({ ids: [...new Set(ids)], label, realOnly: false }),
    onDownload: (section) => {
      if (!input || section === "north_star") return;
      setBusy(true);
      sectionFn({ data: { ...input, section } })
        .then((table) => downloadReportTables([table], "csv"))
        .then(() => toast.success("Report downloaded."))
        .catch((e) => toast.error(friendlyError(e, "This section could not be downloaded.")))
        .finally(() => setBusy(false));
    },
    onTab: (tab) => void navigate({ to: "/admin/reporting", search: (prev) => ({ ...prev, tab }) }),
    onAccounts: (scope) => void navigate({ search: { accounts: scope } }),
    onInvestorPack: () => undefined,
    canDownload: !!o && roleCan(o.role, "download_raw_data") && !busy,
    canManageSpend: !!o && roleCan(o.role, "manage_spend"),
  };
  return (
    <div className="reports-foundation" ref={root}>
      <header className="report-page-head">
        <div>
          <h1>Launch admin</h1>
          <p className="mt-1">
            Launch offer places, the sign-up sheet, plan prices, targets and plan allowances.
          </p>
        </div>
        <div className="report-filter-label">
          Accounts
          <div className="report-segment" role="group" aria-label="Accounts">
            {SCOPES.map((scope) => (
              <Button
                key={scope}
                variant="ghost"
                aria-pressed={accounts === scope}
                onClick={() => void navigate({ search: { accounts: scope } })}
              >
                {scope === "real" ? "Real" : scope === "test" ? "Test" : "All"}
              </Button>
            ))}
          </div>
        </div>
      </header>
      {options.isPending && <ReportSkeleton cards={0} label="Opening Launch admin" />}
      {options.isError && (
        <div className="flex flex-wrap gap-3 py-6">
          <p>Launch admin could not be opened. Please retry.</p>
          <Button variant="outline" onClick={() => void options.refetch()}>
            <RefreshCw />
            Retry
          </Button>
        </div>
      )}
      {o && period && (
        <ReportActionsProvider value={actions}>
          <ReportingSettings role={o.role} />
          <LaunchReports
            places={
              analytics.data ? (
                <>
                  <LaunchPlacesPanel data={analytics.data} />
                  <LaunchSheetPanel role={o.role} />
                  <PlanSettings />
                </>
              ) : analytics.isError ? (
                <p className="report-empty">Launch offer places could not be loaded.</p>
              ) : (
                <ReportSkeleton cards={0} label="Loading launch offer places" />
              )
            }
            from={period.from}
            to={period.to}
            filters={filters}
            role={o.role}
            asOf={o.as_of}
          />
          <ReportsDrillPanel
            drill={drill}
            filters={filters}
            from={period.from}
            to={period.to}
            asOf={o.as_of}
            role={o.role}
            onClose={() => setDrill(null)}
            onOpenPeople={(d) =>
              void navigate({
                to: "/admin/reporting",
                search: (prev) => ({
                  ...prev,
                  tab: "people",
                  accounts,
                  preset: "launch",
                  people: d.ids.length ? d.ids : ["no-matching-people"],
                  drill: d.label,
                }),
              })
            }
          />
        </ReportActionsProvider>
      )}
    </div>
  );
}
