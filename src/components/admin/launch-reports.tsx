import { privateReportCsv } from "@/lib/report-download";
import { Button } from "@/components/ui/button";
import { ReportDefinition } from "./report-definition";
import { roleCan, type ReportsFilters, type ReportRole } from "@/lib/reports-contract";
import { allReportRows } from "@/lib/report-download";
import { matchesSearch } from "@/lib/search";
import { proofDocumentId } from "@/lib/proof-display";
import { FilterBar } from "@/components/shared/filter-bar";
import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Download, Settings2 } from "lucide-react";
import {
  getLaunchReports,
  getLaunchSettings,
  updateLaunchSettings,
} from "@/lib/launch-reporting.functions";
import {
  FUNNEL_BUCKETS,
  LAUNCH_SETTING_KEYS,
  type LaunchSettings,
} from "@/lib/launch-reporting-core";
import {
  getReportPlanPrices,
  setReportPlanPrices,
  getReportOfferSettings,
  setReportFoundingFrom,
  getReportTargets,
  setReportTargets,
} from "@/lib/reports-analytics.functions";
import { statusLabel, statusPillClass } from "@/lib/status-labels";
import { friendlyError } from "@/lib/friendly-error";
import { PAGE_SIZE } from "@/lib/pagination";
import { ModalShell } from "@/components/shared/modal-shell";

/** Date invitation send times and sources started being recorded. */
const RECORDING_SINCE = "22 Oct 2026";

const SETTING_LABEL: Record<keyof LaunchSettings, string> = {
  launch_date: "Launch date",
  window_months: "Target window (months)",
  talent_target: "Talent target",
  agency_target: "Agency target",
  offer_free_months: "Free period (months)",
  offer_talent_places: "Offer places · talent",
  offer_agency_places: "Offer places · agencies",
};
const SOURCE_LABEL: Record<string, string> = {
  admin: "Admin",
  agency: "Agency",
  waiting_list: "Waiting list",
  not_recorded: `Not recorded before ${RECORDING_SINCE}`,
};

const fmtDate = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Africa/Johannesburg",
      })
    : "—";

function download(name: string, rows: (string | number | null | undefined)[][]) {
  const blob = new Blob(
    [
      privateReportCsv(
        (rows[0] ?? []).map((c) => String(c ?? "")),
        rows.slice(1),
      ),
    ],
    { type: "text/csv;charset=utf-8" },
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function LaunchReports({
  from,
  to,
  filters,
  role,
  asOf,
  legacy,
  places,
}: {
  /** The launch offer places list, shown inside Reports. */
  places?: ReactNode;
  from: string;
  to: string;
  filters?: ReportsFilters;
  role?: ReportRole;
  asOf?: string;
  legacy?: {
    type: "all" | "agency" | "talent";
    segment: "all" | "agency_linked" | "independent";
    accounts: "real" | "test" | "all";
    onChange: (key: string, value: string) => void;
    onClear: () => void;
  };
}) {
  const type = filters
    ? filters.account_type === "agency_staff"
      ? "agency"
      : filters.account_type === "talent"
        ? "talent"
        : "all"
    : (legacy?.type ?? "all");
  const segment = filters?.talent ?? legacy?.segment ?? "all";
  const accounts = filters?.accounts ?? legacy?.accounts ?? "real";
  const canDownload = !role || roleCan(role, "download_raw_data");
  const [viewing, setViewing] = useState<null | "talent" | "agencies" | "invitations">(null);
  const [offerOffset, setOfferOffset] = useState(0);
  const [termsOffset, setTermsOffset] = useState(0);
  const [outstandingOffset, setOutstandingOffset] = useState(0);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    setOfferOffset(0);
    setTermsOffset(0);
    setOutstandingOffset(0);
  }, [type, segment, accounts, from, to, filters]);

  const fn = useServerFn(getLaunchReports);
  const base = {
    from,
    to,
    type,
    segment: type === "agency" ? "all" : segment,
    accounts,
    ...(filters ? { reports: filters } : {}),
    ...(asOf ? { asOf } : {}),
  } as const;
  const q = useQuery({
    queryKey: ["admin", "launch-reports", base, offerOffset, termsOffset, outstandingOffset],
    queryFn: () =>
      fn({
        data: { ...base, offerOffset, termsOffset, outstandingOffset, limit: PAGE_SIZE },
      }),
  });
  const d = q.data;

  async function exportCsv(kind: "funnel" | "offer" | "terms" | "outstanding") {
    try {
      const first = await fn({ data: { ...base, download: true, limit: 200 } });
      const rows =
        kind === "offer"
          ? await allReportRows(async (offset) => {
              const page =
                offset === 0
                  ? first
                  : await fn({
                      data: { ...base, download: true, offerOffset: offset, limit: 200 },
                    });
              return { total: page.offer.total, rows: page.offer.rows };
            })
          : null;
      const acceptances =
        kind === "terms"
          ? await allReportRows(async (offset) => {
              const page =
                offset === 0
                  ? first
                  : await fn({
                      data: { ...base, download: true, termsOffset: offset, limit: 200 },
                    });
              return { total: page.terms.acceptancesTotal, rows: page.terms.acceptances };
            })
          : null;
      const outstanding =
        kind === "outstanding"
          ? await allReportRows(async (offset) => {
              const page =
                offset === 0
                  ? first
                  : await fn({
                      data: { ...base, download: true, outstandingOffset: offset, limit: 200 },
                    });
              return { total: page.terms.outstandingTotal, rows: page.terms.outstanding };
            })
          : null;
      const all = first;
      const stamp = `${from}_${to}`;
      if (kind === "funnel") {
        const f = all.funnel;
        download(`invitation-conversion_${stamp}.csv`, [
          ["Status", "Count", ...Object.keys(f.bySource).map((k) => SOURCE_LABEL[k] ?? k)],
          ...FUNNEL_BUCKETS.map((b) => [
            statusLabel("invitation", b),
            f.counts[b],
            ...Object.values(f.bySource).map((s) => s[b]),
          ]),
          [],
          ["Sent (left draft)", f.sent],
          ["Acceptance rate (%)", f.acceptanceRate ?? "—"],
          ["Median hours sent to accepted", f.medianHoursToAccept ?? "—"],
        ]);
      } else if (kind === "offer") {
        download(`launch-offer_${stamp}.csv`, [
          ["Place", "Type", "Name", "Email", "First sent", "Accepted", "Free until"],
          ...(rows ?? []).map((r) => [
            r.place,
            r.type,
            r.name,
            r.email,
            r.first_sent_at,
            r.accepted_at ?? "",
            r.freeUntil ?? "",
          ]),
        ]);
      } else if (kind === "terms") {
        download(`terms-acceptances_${stamp}.csv`, [
          [
            "Name",
            "Email",
            "Role",
            "Terms",
            "Version",
            "Current",
            "Accepted at",
            "Document ID",
            "Body SHA-256",
            "Proof reference",
            "Hash added later",
          ],
          ...(acceptances ?? []).map((a) => [
            a.user_full_name,
            a.user_email,
            a.user_role,
            a.doc_type,
            a.version,
            a.is_current ? "Yes" : "No",
            a.accepted_at,
            a.document_id,
            a.body_sha256,
            a.proof_ref,
            a.hash_retrospective ? "Yes" : "No",
          ]),
        ]);
      } else {
        download(`terms-not-accepted_${stamp}.csv`, [
          ["Name", "Email", "Terms", "Current version", "Last accepted version"],
          ...(outstanding ?? []).map((p) => [
            p.name,
            p.email,
            p.docType,
            p.currentVersion,
            p.lastAcceptedVersion ?? "None",
          ]),
        ]);
      }
    } catch (e) {
      toast.error(friendlyError(e, "We couldn't export the report."));
    }
  }

  const Pager = ({
    offset,
    total,
    set,
  }: {
    offset: number;
    total: number;
    set: (n: number) => void;
  }) =>
    total > PAGE_SIZE ? (
      <div className="tvp-footer-actions">
        <span className="tvp-muted">
          {offset + 1}–{Math.min(offset + PAGE_SIZE, total)} of {total}
        </span>
        <button
          className="tvp-secondary"
          disabled={offset === 0}
          onClick={() => set(offset - PAGE_SIZE)}
        >
          Previous
        </button>
        <button
          className="tvp-secondary"
          disabled={offset + PAGE_SIZE >= total}
          onClick={() => set(offset + PAGE_SIZE)}
        >
          Next
        </button>
      </div>
    ) : null;

  const Csv = ({ kind }: { kind: "funnel" | "offer" | "terms" | "outstanding" }) => (
    <Button
      variant="outline"
      onClick={() => void exportCsv(kind)}
      disabled={!d || !canDownload}
      title={
        !canDownload ? "Your Reports role does not allow downloads" : "Download every matching row"
      }
    >
      <Download className="h-4 w-4" /> Download CSV
    </Button>
  );

  return (
    <section className="report-launch" aria-label="Launch reports">
      <div className="report-launch-head">
        <div className="tvp-panel-head">
          <h2 className="tvp-h2">Launch reports</h2>
          <button className="tvp-secondary" onClick={() => setEditing(true)}>
            <Settings2 className="h-4 w-4" /> Launch settings
          </button>
        </div>
        {legacy && (
          <FilterBar
            active={type !== "all" || segment !== "all" || accounts !== "real"}
            onChange={legacy.onChange}
            onClear={legacy.onClear}
            filters={[
              {
                key: "type",
                label: "Type",
                value: type,
                options: [
                  { value: "all", label: "All users" },
                  { value: "agency", label: "Agency" },
                  { value: "talent", label: "Talent" },
                ],
              },
              {
                key: "talent",
                label: "Talent",
                value: segment,
                options: [
                  { value: "all", label: "All talent" },
                  { value: "agency_linked", label: "Agency-linked" },
                  { value: "independent", label: "Independent" },
                ],
              },
              {
                key: "accounts",
                label: "Accounts",
                value: accounts,
                options: [
                  { value: "real", label: "Real" },
                  { value: "test", label: "Test" },
                  { value: "all", label: "All" },
                ],
              },
            ]}
          />
        )}
        {q.isLoading && <p className="tvp-muted">Loading launch reports…</p>}
        {q.isError && (
          <p className="tvp-muted">
            {friendlyError(q.error, "We couldn't load the launch reports.")}
          </p>
        )}
      </div>

      {d && (
        <>
          <div className="report-card report-launch-card">
            <div className="tvp-panel-head">
              <div className="flex items-center">
                <h2 className="tvp-h2">Launch progress</h2>
                <ReportDefinition definition="registered" />
              </div>
              <span className="tvp-muted">
                Launch period: {fmtDate(d.progress.windowStart)} – {fmtDate(d.progress.windowEnd)}
              </span>
            </div>
            {filters && (
              <p className="text-xs text-muted-foreground mb-3">
                Showing the selected dates within the launch window. {d.missingRegistrationDates}{" "}
                talent have no recorded registration date; they are included in People without an
                invented date.
              </p>
            )}
            <div className="tvp-kpi-pair">
              {(
                [
                  [
                    "talent",
                    "Talent signed up",
                    d.progress.talent,
                    d.progress.talentTarget,
                    d.progress.talentPct,
                  ],
                  [
                    "agencies",
                    "Agencies signed up",
                    d.progress.agencies,
                    d.progress.agencyTarget,
                    d.progress.agencyPct,
                  ],
                ] as const
              ).map(([key, label, n, t, pct]) => (
                <div key={key} className="tvp-card tvp-kpi">
                  <div>
                    <div className="tvp-kpi-value">
                      {n} / {t}
                    </div>
                    <div className="tvp-kpi-label">{label}</div>
                    <div className="tvp-kpi-sub">{pct}% of target</div>
                    <button type="button" className="tvp-link" onClick={() => setViewing(key)}>
                      View data
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {places ?? (
            <div className="report-card report-launch-card">
              <div className="tvp-panel-head">
                <h2 className="tvp-h2">Launch offer places</h2>
              </div>
              <p className="tvp-muted">
                First group and Founding Member places are now given in order of registration. The
                full list, with free-period dates, is in Reports › Launch admin.
              </p>
            </div>
          )}

          <div className="report-card report-launch-card">
            <div className="tvp-panel-head">
              <div className="flex items-center">
                <h2 className="tvp-h2">Invitation conversion</h2>
                <ReportDefinition definition="funnel" />
              </div>
              <div className="tvp-actions">
                <button
                  type="button"
                  className="tvp-link"
                  onClick={() => setViewing("invitations")}
                >
                  View data
                </button>
                <Csv kind="funnel" />
              </div>
            </div>
            <p className="tvp-muted">
              Invitations first sent in the date range. Each invitation counts once, however often
              it was resent.
            </p>
            <div className="tvp-table-wrap">
              <table className="tvp-table">
                <thead>
                  <tr>
                    <th>Status</th>
                    <th>Total</th>
                    {Object.keys(d.funnel.bySource).map((k) => (
                      <th key={k}>{SOURCE_LABEL[k] ?? k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {d.funnel.total === 0 && (
                    <tr>
                      <td colSpan={2} className="tvp-muted">
                        No invitations in this date range.
                      </td>
                    </tr>
                  )}
                  {d.funnel.total > 0 &&
                    FUNNEL_BUCKETS.map((b) => (
                      <tr key={b}>
                        <td>
                          <span className={statusPillClass("invitation", b)}>
                            {statusLabel("invitation", b)}
                          </span>
                        </td>
                        <td>{d.funnel.counts[b]}</td>
                        {Object.values(d.funnel.bySource).map((s, i) => (
                          <td key={i}>{s[b]}</td>
                        ))}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <p className="tvp-muted">
              Acceptance rate:{" "}
              {d.funnel.acceptanceRate == null ? "—" : `${d.funnel.acceptanceRate}%`} of{" "}
              {d.funnel.sent} sent · Median time to accept:{" "}
              {d.funnel.medianHoursToAccept == null ? "—" : `${d.funnel.medianHoursToAccept} hours`}{" "}
              ({d.funnel.acceptedMeasured} measured
              {d.funnel.acceptedWithoutSendTime > 0
                ? `; ${d.funnel.acceptedWithoutSendTime} sent before ${RECORDING_SINCE}, send time not recorded`
                : ""}
              ). No waiting list exists yet, so no invitation has that source.
            </p>
          </div>

          <div className="report-card report-launch-card">
            <div className="tvp-panel-head">
              <h2 className="tvp-h2">Terms acceptances</h2>
              <Csv kind="terms" />
            </div>
            <p className="tvp-muted">
              Current:{" "}
              {d.terms.current
                .map((c) => `${c.doc_type === "agency" ? "Agency" : "Talent"} ${c.version}`)
                .join(" · ") || "None"}
              . Accepted in the date range: {d.terms.acceptancesTotal}.
            </p>
            <div className="tvp-table-wrap">
              <table className="tvp-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Terms</th>
                    <th>Version</th>
                    <th>Accepted</th>
                    <th>Proof</th>
                  </tr>
                </thead>
                <tbody>
                  {d.terms.acceptances.length === 0 && (
                    <tr>
                      <td colSpan={5} className="tvp-muted">
                        No Terms were accepted in this date range.
                      </td>
                    </tr>
                  )}
                  {d.terms.acceptances.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <strong>{a.user_full_name ?? "—"}</strong>
                        <div className="tvp-muted">{a.user_email}</div>
                      </td>
                      <td>{a.doc_type === "agency" ? "Agency" : "Talent"}</td>
                      <td>
                        {a.version}
                        {a.is_current ? "" : " (older)"}
                      </td>
                      <td>{fmtDate(a.accepted_at)}</td>
                      <td title={a.body_sha256 ?? ""}>
                        {proofDocumentId(a.document_id)} ·{" "}
                        {a.body_sha256 ? a.body_sha256.slice(0, 12) : "—"}
                        {a.hash_retrospective ? " · hash added later" : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager offset={termsOffset} total={d.terms.acceptancesTotal} set={setTermsOffset} />
          </div>

          <div className="report-card report-launch-card">
            <div className="tvp-panel-head">
              <h2 className="tvp-h2">
                Not yet accepted the current Terms · {d.terms.outstandingTotal}
              </h2>
              <Csv kind="outstanding" />
            </div>
            <p className="tvp-muted">
              Everyone who must accept today, regardless of the date range. Administrators are
              exempt.
            </p>
            <div className="tvp-table-wrap">
              <table className="tvp-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Terms</th>
                    <th>Current version</th>
                    <th>Last accepted</th>
                  </tr>
                </thead>
                <tbody>
                  {d.terms.outstanding.length === 0 && (
                    <tr>
                      <td colSpan={4} className="tvp-muted">
                        Everyone in this view has accepted the current Terms.
                      </td>
                    </tr>
                  )}
                  {d.terms.outstanding.map((p) => (
                    <tr key={`${p.user_id}-${p.docType}`}>
                      <td>
                        <strong>{p.name || "—"}</strong>
                        <div className="tvp-muted">{p.email}</div>
                      </td>
                      <td>{p.docType === "agency" ? "Agency" : "Talent"}</td>
                      <td>{p.currentVersion}</td>
                      <td>{p.lastAcceptedVersion ?? "None"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager
              offset={outstandingOffset}
              total={d.terms.outstandingTotal}
              set={setOutstandingOffset}
            />
          </div>
        </>
      )}

      {editing && <SettingsDialog onClose={() => setEditing(false)} {...(role ? { role } : {})} />}
      {viewing && d && (
        <RecordsDialog
          title={
            viewing === "talent"
              ? "Talent signed up"
              : viewing === "agencies"
                ? "Agencies signed up"
                : "Invitations counted"
          }
          rows={d.records[viewing]}
          fileName={`${viewing}_${accounts}_${from}_${to}.csv`}
          canDownload={canDownload}
          onClose={() => setViewing(null)}
        />
      )}
    </section>
  );
}

type RecordRow = {
  id: string | null;
  name: string;
  email: string;
  type: "agency" | "talent";
  is_test: boolean;
  agency: string | null;
  invited_at: string | null;
  signed_up_at: string | null;
  status: string;
  offer_place: number | null;
};

/** The exact records behind a report figure (row count = the figure). Admin only via the server function. */
function RecordsDialog({
  title,
  rows,
  fileName,
  onClose,
  canDownload,
}: {
  title: string;
  rows: RecordRow[];
  fileName: string;
  canDownload: boolean;
  onClose: () => void;
}) {
  const [term, setTerm] = useState("");
  const shown = term ? rows.filter((r) => matchesSearch([r.name, r.email, r.agency], term)) : rows;
  const statusText = (r: RecordRow) =>
    r.type === "agency" && r.status !== "accepted" && r.status !== "pending"
      ? statusLabel("agency", r.status)
      : statusLabel("invitation", r.status);
  const csv = () =>
    download(fileName, [
      [
        "Name",
        "Email",
        "Type",
        "Account",
        "Agency link",
        "Invited",
        "Accepted / signed up",
        "Status",
        "Launch-offer place",
      ],
      ...shown.map((r) => [
        r.name,
        r.email,
        r.type === "agency" ? "Agency" : "Talent",
        r.is_test ? "Test" : "Real",
        r.agency ?? "",
        r.invited_at ?? "",
        r.signed_up_at ?? "",
        statusText(r),
        r.offer_place ?? "",
      ]),
    ]);
  return (
    <ModalShell onClose={onClose} maxWidth={1040} labelledBy="lr-records-title">
      <div className="tvp-panel-head">
        <h2 className="tvp-h2" id="lr-records-title">
          {title} · {term ? `${shown.length} of ${rows.length}` : rows.length}
        </h2>
      </div>
      <FilterBar filters={[]} onChange={() => {}} search={{ value: term, onChange: setTerm }} />
      <div className="tvp-table-wrap">
        <table className="tvp-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Type</th>
              <th>Agency link</th>
              <th>Invited</th>
              <th>Signed up</th>
              <th>Status</th>
              <th>Offer place</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={7} className="tvp-muted">
                  {term ? (
                    <>
                      No results for ‘{term}’.{" "}
                      <button type="button" className="tvp-link" onClick={() => setTerm("")}>
                        Clear search
                      </button>
                    </>
                  ) : (
                    "No records match these filters."
                  )}
                </td>
              </tr>
            )}
            {shown.map((r) => (
              <tr key={r.id}>
                <td>
                  <strong>{r.name || "—"}</strong>
                  {r.is_test && <span className="tvp-status st-neutral tvp-test-label">Test</span>}
                  <div className="tvp-muted">{r.email}</div>
                </td>
                <td>
                  <span className="tvp-status st-neutral">
                    {r.type === "agency" ? "Agency" : "Talent"}
                  </span>
                </td>
                <td>{r.agency ?? "—"}</td>
                <td>{fmtDate(r.invited_at)}</td>
                <td>{fmtDate(r.signed_up_at)}</td>
                <td>{statusText(r)}</td>
                <td>{r.offer_place ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="tvp-footer-actions">
        <button className="tvp-secondary" onClick={csv} disabled={!canDownload}>
          <Download className="h-4 w-4" /> Download CSV
        </button>
        <button className="tvp-primary" onClick={onClose}>
          Close
        </button>
      </div>
    </ModalShell>
  );
}

/** Reporting settings shown on Launch admin: places date, plan prices and targets. */
export function ReportingSettings({ role }: { role: ReportRole }) {
  return (
    <section className="report-card report-settings" aria-labelledby="report-settings-title">
      <h2 id="report-settings-title">Reporting settings</h2>
      <FoundingFrom role={role} />
      <PlanPrices role={role} />
      <ReportTargets role={role} />
    </section>
  );
}
/** Optional onboarding-rate and active-users targets. Reports Owners only, audited. */
function ReportTargets({ role }: { role: ReportRole }) {
  const qc = useQueryClient();
  const getFn = useServerFn(getReportTargets);
  const saveFn = useServerFn(setReportTargets);
  const canSet = roleCan(role, "manage_offers");
  const q = useQuery({ queryKey: ["admin", "report-targets"], queryFn: () => getFn() });
  const [form, setForm] = useState<{ rate: string; active: string } | null>(null);
  useEffect(() => {
    if (q.data && !form)
      setForm({
        rate: q.data.onboarding_rate === null ? "" : String(q.data.onboarding_rate),
        active: q.data.active_users === null ? "" : String(q.data.active_users),
      });
  }, [q.data, form]);
  const save = useMutation({
    mutationFn: (v: { onboarding_rate: number | null; active_users: number | null }) =>
      saveFn({ data: v }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin"] });
      toast.success("Targets saved.");
    },
    onError: (e) => toast.error(friendlyError(e, "We couldn't save the targets.")),
  });
  const rate = form?.rate.trim() ? Number(form.rate.replace(",", ".")) : null,
    active = form?.active.trim() ? Number(form.active) : null,
    valid =
      (rate === null || (Number.isFinite(rate) && rate > 0 && rate <= 100)) &&
      (active === null || (Number.isInteger(active) && active > 0));
  return (
    <fieldset className="report-plan-prices" disabled={!canSet}>
      <legend>Onboarding and activity targets</legend>
      <p className="tvp-muted">
        {canSet
          ? "Optional. With a target set, Reports shows whether the figure is ahead, on track or behind. Leave a target empty to show no status. Every change is recorded in the audit log."
          : "Only a Reports Owner can change the targets."}
      </p>
      {q.isError && <p className="tvp-muted">The targets could not be loaded.</p>}
      <div className="tvp-form-group">
        <label htmlFor="target-onboarding">Onboarding rate target (%)</label>
        <input
          id="target-onboarding"
          inputMode="decimal"
          placeholder="No target"
          value={form?.rate ?? ""}
          onChange={(e) => setForm({ rate: e.target.value, active: form?.active ?? "" })}
        />
      </div>
      <div className="tvp-form-group">
        <label htmlFor="target-active">Active users target</label>
        <input
          id="target-active"
          inputMode="numeric"
          placeholder="No target"
          value={form?.active ?? ""}
          onChange={(e) => setForm({ rate: form?.rate ?? "", active: e.target.value })}
        />
      </div>
      {canSet && (
        <button
          type="button"
          className="tvp-secondary"
          disabled={!form || !valid || save.isPending}
          onClick={() => save.mutate({ onboarding_rate: rate, active_users: active })}
        >
          {save.isPending ? "Saving…" : "Save targets"}
        </button>
      )}
    </fieldset>
  );
}
/** The date first group places count from. Reports Owners only; shown inside Reports. */
function FoundingFrom({ role }: { role: ReportRole }) {
  const qc = useQueryClient();
  const getFn = useServerFn(getReportOfferSettings);
  const saveFn = useServerFn(setReportFoundingFrom);
  const canSet = roleCan(role, "manage_offers");
  const q = useQuery({ queryKey: ["admin", "report-offer-settings"], queryFn: () => getFn() });
  const [date, setDate] = useState<string | null>(null);
  useEffect(() => {
    if (q.data && date === null) setDate(q.data.founding_from);
  }, [q.data, date]);
  const save = useMutation({
    mutationFn: (v: string | null) => saveFn({ data: { date: v } }),
    onSuccess: (_result, v) => {
      if (v === null) setDate(null);
      qc.invalidateQueries({ queryKey: ["admin"] });
      toast.success("First group places date saved.");
    },
    onError: (e) => toast.error(friendlyError(e, "We couldn't save the first group places date.")),
  });
  return (
    <fieldset className="report-plan-prices" disabled={!canSet}>
      <legend>First group places</legend>
      <p className="tvp-muted">
        {canSet
          ? "Accounts registered before this date do not take a first group place. It starts as launch day. Every change is recorded in the audit log."
          : "Only a Reports Owner can change the date first group places count from."}
      </p>
      {q.isError && <p className="tvp-muted">The first group places date could not be loaded.</p>}
      {q.data && (
        <p className="report-founding-line" data-testid="founding-from-line">
          <strong>
            Founding places count from: {fmtDate(`${q.data.founding_from}T12:00:00Z`)}
          </strong>{" "}
          {q.data.custom ? "(set by a Reports Owner)" : "(launch day, default)"}
        </p>
      )}
      <div className="tvp-form-group">
        <label htmlFor="founding-from">
          {q.data?.custom ? "Change the date" : "Choose a different date"}
        </label>
        <input
          id="founding-from"
          type="date"
          value={date ?? ""}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>
      {canSet && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="tvp-secondary"
            disabled={!date || save.isPending || date === q.data?.founding_from}
            onClick={() => date && save.mutate(date)}
          >
            {save.isPending ? "Saving…" : "Save date"}
          </button>
          {q.data?.custom && (
            <button
              type="button"
              className="tvp-secondary"
              disabled={save.isPending}
              onClick={() => save.mutate(null)}
            >
              Reset to launch day
            </button>
          )}
        </div>
      )}
    </fieldset>
  );
}

/** Monthly plan prices in rand. Reports Owners only; shown inside Reports. */
function PlanPrices({ role }: { role: ReportRole }) {
  const qc = useQueryClient();
  const getFn = useServerFn(getReportPlanPrices);
  const saveFn = useServerFn(setReportPlanPrices);
  const canSet = roleCan(role, "manage_prices");
  const q = useQuery({ queryKey: ["admin", "report-plan-prices"], queryFn: () => getFn() });
  const [form, setForm] = useState<{ talent: string; agency: string } | null>(null);
  useEffect(() => {
    if (q.data && !form) {
      const text = (cents: number | null) => (cents === null ? "" : (cents / 100).toFixed(2));
      setForm({ talent: text(q.data.talent), agency: text(q.data.agency) });
    }
  }, [q.data, form]);
  const amount = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));
  const ok = (v: string) => {
    const n = amount(v);
    return n === null || (Number.isFinite(n) && n >= 0 && n <= 1_000_000);
  };
  const save = useMutation({
    mutationFn: (v: { talent: string; agency: string }) =>
      saveFn({ data: { talent: amount(v.talent), agency: amount(v.agency) } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin"] });
      toast.success("Plan prices saved.");
    },
    onError: (e) => toast.error(friendlyError(e, "We couldn't save the plan prices.")),
  });
  return (
    <fieldset className="report-plan-prices" disabled={!canSet}>
      <legend>Plan prices</legend>
      <p className="tvp-muted">
        {canSet
          ? "Monthly price in rand for each plan. Leave empty until decided. Every change is recorded in the audit log."
          : "Only a Reports Owner can set plan prices."}
      </p>
      {q.isError && <p className="tvp-muted">Plan prices could not be loaded.</p>}
      {form &&
        (["talent", "agency"] as const).map((k) => (
          <div key={k} className="tvp-form-group">
            <label htmlFor={`pp-${k}`}>
              {k === "talent" ? "Talent plan" : "Agency plan"} (R per month)
            </label>
            <input
              id={`pp-${k}`}
              inputMode="decimal"
              placeholder="Enter a price"
              value={form[k]}
              aria-invalid={!ok(form[k])}
              onChange={(e) => setForm({ ...form, [k]: e.target.value })}
            />
          </div>
        ))}
      {canSet && (
        <button
          type="button"
          className="tvp-secondary"
          disabled={!form || !ok(form.talent) || !ok(form.agency) || save.isPending}
          onClick={() => form && save.mutate(form)}
        >
          {save.isPending ? "Saving…" : "Save plan prices"}
        </button>
      )}
    </fieldset>
  );
}

function SettingsDialog({ onClose, role }: { onClose: () => void; role?: ReportRole }) {
  const qc = useQueryClient();
  const getFn = useServerFn(getLaunchSettings);
  const saveFn = useServerFn(updateLaunchSettings);
  const s = useQuery({
    queryKey: ["admin", "launch-settings"],
    queryFn: () => getFn(),
  });
  const [form, setForm] = useState<LaunchSettings | null>(null);
  useEffect(() => {
    if (s.data?.settings && !form) setForm(s.data.settings);
  }, [s.data, form]);
  const save = useMutation({
    mutationFn: (v: LaunchSettings) => saveFn({ data: v }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin"] });
      toast.success("Launch settings saved.");
      onClose();
    },
    onError: (e) => toast.error(friendlyError(e, "We couldn't save the launch settings.")),
  });
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Launch settings"
      className="tvp-modal-backdrop"
      onClick={onClose}
    >
      <div
        className="tvp-card tvp-panel tvp-modal report-settings-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="tvp-panel-head">
          <h2 className="tvp-h2">Launch settings</h2>
        </div>
        {!form && <p className="tvp-muted">Loading…</p>}
        {form &&
          LAUNCH_SETTING_KEYS.map((k) => (
            <div key={k} className="tvp-form-group">
              <label htmlFor={`ls-${k}`}>{SETTING_LABEL[k]}</label>
              <input
                id={`ls-${k}`}
                type={k === "launch_date" ? "date" : "number"}
                min={0}
                value={form[k]}
                onChange={(e) =>
                  setForm({
                    ...form,
                    [k]: k === "launch_date" ? e.target.value : Number(e.target.value),
                  })
                }
              />
            </div>
          ))}
        <div className="tvp-footer-actions">
          <button className="tvp-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            className="tvp-primary"
            disabled={!form || save.isPending}
            onClick={() => form && save.mutate(form)}
          >
            {save.isPending ? "Saving…" : "Save settings"}
          </button>
        </div>
      </div>
    </div>
  );
}
