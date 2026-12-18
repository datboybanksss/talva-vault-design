import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { exportReportsPeople, getReportsPeople } from "@/lib/reports.functions";
import {
  roleCan,
  type ReportRole,
  type ReportsFilters,
  type ReportsPerson,
} from "@/lib/reports-contract";
import { peopleCsv } from "@/lib/reports-download";
import { downloadCsv } from "@/lib/billing-reports";
import { SIGN_IN_TYPE_LABEL } from "@/lib/sign-in-metering";
import { planLabel } from "@/lib/plan-allowances";
import { fmtDate } from "@/lib/display-dates";
import { fmtCount } from "@/lib/reports-format";
import { friendlyError } from "@/lib/friendly-error";

export type ReportDrill = {
  ids: string[];
  label: string;
  /** Business always reports real accounts, whatever the page filter says. */
  realOnly: boolean;
};
const PAGE = 50;
/** The one figure shown beside each person, chosen from what the opened figure is about. */
export function drillKeyFigure(label: string): {
  heading: string;
  cell: (p: ReportsPerson) => string;
} {
  if (/document|\bvault\b|upload/i.test(label))
    return { heading: "Documents", cell: (p) => fmtCount(p.documents) };
  if (/\bAI\b/.test(label))
    return { heading: "AI analyses", cell: (p) => fmtCount(p.ai_analyses ?? 0) };
  if (/dormant/i.test(label))
    return {
      heading: "Days since last sign-in",
      cell: (p) => (p.days_since_last === null ? "Not recorded" : fmtCount(p.days_since_last)),
    };
  if (/place|offer|free period|founding/i.test(label))
    return {
      heading: "Free period ends",
      cell: (p) => (p.free_end ? fmtDate(p.free_end) : "Not applicable"),
    };
  if (/limit|allowance|plan|paused|left/i.test(label))
    return { heading: "Plan", cell: (p) => (p.plan ? planLabel(p.plan) : "Not applicable") };
  return {
    heading: "Sign-ins or visits",
    cell: (p) => (p.capture_complete || p.sign_ins > 0 ? fmtCount(p.sign_ins) : "Not tracked"),
  };
}
/** The people behind one figure, opened beside the report without leaving it. */
export function ReportsDrillPanel({
  drill,
  filters,
  from,
  to,
  asOf,
  role,
  onClose,
  onOpenPeople,
}: {
  drill: ReportDrill | null;
  /** The section filters the figure was calculated with. */
  filters: ReportsFilters;
  from: string;
  to: string;
  asOf: string;
  role: ReportRole;
  onClose: () => void;
  onOpenPeople: (drill: ReportDrill) => void;
}) {
  const load = useServerFn(getReportsPeople),
    exportAll = useServerFn(exportReportsPeople);
  const [offset, setOffset] = useState(0),
    [busy, setBusy] = useState(false);
  useEffect(() => setOffset(0), [drill]);
  const ids = drill ? [...new Set(drill.ids)].slice(0, 1000) : [];
  const input = {
    from,
    to,
    asOf,
    includeEmails: false,
    filters: {
      ...filters,
      accounts: drill?.realOnly ? ("real" as const) : filters.accounts,
      people: ids.length ? ids : ["no-matching-people"],
    },
  };
  const q = useQuery({
    queryKey: ["admin", "reports-drill", input, offset],
    enabled: !!drill,
    queryFn: ({ signal }) => load({ data: { ...input, limit: PAGE, offset }, signal }),
  });
  const key = drillKeyFigure(drill?.label ?? ""),
    total = q.data?.total ?? 0;
  async function download() {
    setBusy(true);
    try {
      const data = await exportAll({ data: input });
      downloadCsv(`talvault-people-${from}-to-${to}.csv`, peopleCsv(data.rows, false));
      toast.success(`${data.rows.length} people downloaded.`);
    } catch (e) {
      toast.error(friendlyError(e, "These people could not be downloaded."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet open={!!drill} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="report-drill-panel reports-foundation">
        <SheetHeader>
          <SheetTitle>{drill?.label}</SheetTitle>
          <SheetDescription>
            {drill?.realOnly ? "Real accounts · " : ""}
            {q.isPending ? (
              "Finding the people behind this figure"
            ) : (
              <span data-drill-total={total}>
                {fmtCount(total)} {total === 1 ? "person" : "people"}
              </span>
            )}
          </SheetDescription>
        </SheetHeader>
        <div className="report-drill-actions">
          <Button
            variant="outline"
            disabled={busy || !q.data || total === 0 || !roleCan(role, "download_raw_data")}
            onClick={() => void download()}
          >
            <Download />
            Download CSV
          </Button>
          <Button variant="outline" disabled={!drill} onClick={() => drill && onOpenPeople(drill)}>
            <Users />
            Open in People
          </Button>
        </div>
        <div className="report-drill-list">
          {q.isPending && (
            <div role="status" aria-label="Loading people" className="report-skeleton-list">
              {Array.from({ length: 6 }, (_, i) => (
                <span key={i} className="report-skeleton report-skeleton-row" />
              ))}
            </div>
          )}
          {q.isError && (
            <p className="report-empty">These people could not be loaded. Please try again.</p>
          )}
          {q.data && total === 0 && (
            <p className="report-empty">Nobody is behind this figure for these filters.</p>
          )}
          {q.data && total > 0 && (
            <ul>
              {q.data.rows.map((p) => (
                <li key={p.person_id}>
                  <strong>{p.name}</strong>
                  <dl>
                    <div>
                      <dt>Account type</dt>
                      <dd>{SIGN_IN_TYPE_LABEL[p.account_type]}</dd>
                    </div>
                    <div>
                      <dt>Agency</dt>
                      <dd>
                        {p.account_type === "trusted_contact"
                          ? "Not applicable"
                          : p.agency_names.join(", ") || "Independent"}
                      </dd>
                    </div>
                    <div>
                      <dt>{key.heading}</dt>
                      <dd>{key.cell(p)}</dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
          )}
        </div>
        {total > PAGE && (
          <div className="report-drill-pages">
            <Button
              variant="outline"
              disabled={offset === 0}
              onClick={() => setOffset(offset - PAGE)}
            >
              Previous
            </Button>
            <span className="report-meta">
              {offset + 1}–{Math.min(total, offset + PAGE)} of {fmtCount(total)}
            </span>
            <Button
              variant="outline"
              disabled={offset + PAGE >= total}
              onClick={() => setOffset(offset + PAGE)}
            >
              Next
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
