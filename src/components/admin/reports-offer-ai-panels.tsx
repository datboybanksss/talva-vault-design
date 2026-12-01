import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  LabelList,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  Drill,
  MetricCards,
  ReportEmpty,
  ReportPanel,
  type PanelProps,
} from "./reports-analytics-panels";
import { fmtRand } from "@/lib/reports-format";
import {
  AWAITING_SHEET,
  OFFER_GROUP_LABEL,
  daysLeftLabel,
  type AiSummary,
} from "@/lib/reports-offers-ai";
import { fmtDate } from "@/lib/display-dates";

const monthLabel = (month: string) => fmtDate(`${month}-01T12:00:00Z`).replace(/^\d+ /, "");
const rand = fmtRand;
const TYPE_LABEL = { agency_staff: "Agency staff", talent: "Talent", trusted_contact: "" };

/** Business: places used, offer groups and free periods ending by month. */
export function BusinessOffersPanel({ data: d }: PanelProps) {
  const o = d.offers;
  return (
    <ReportPanel
      title="Launch offers"
      description="First group places, Founding Members and free periods."
      definition="launch_offers"
      section="business_offers"
      notes={
        <p>
          {o.config
            ? `First group places count from ${fmtDate(`${o.config.founding_from}T12:00:00Z`)}. Accounts registered before that date do not take a place. `
            : ""}
          An agency is one account and opens its staff in People, so the number of people can differ
          from the number of accounts.
          {o.config?.sheet_imported ? "" : ` Founding Member status: ${AWAITING_SHEET}.`}
        </p>
      }
    >
      <h3>Places used</h3>
      <MetricCards metrics={o.places} group="Launch offers" comparison={false} />
      <h3 className="mt-5">Members per offer group</h3>
      <MetricCards metrics={o.groups} group="Launch offers" comparison={false} />
      <h3 className="mt-5">Free periods</h3>
      <MetricCards metrics={o.free} group="Launch offers" comparison={false} />
      <h3 className="mt-5">Free periods ending by month</h3>
      <FreePeriodMonths data={d} />
    </ReportPanel>
  );
}
/** Accounts whose free period ends in each month, with the monthly revenue that starts then. */
export function FreePeriodMonths({ data: d }: PanelProps) {
  if (d.offers.months.length === 0)
    return <ReportEmpty>No account holds a launch offer for these filters yet.</ReportEmpty>;
  return (
    <div className="report-table-scroll">
      <table>
        <thead>
          <tr>
            <th>Free-period end month</th>
            <th>Accounts</th>
            <th>Talent</th>
            <th>Agencies</th>
            <th>Monthly revenue from then</th>
          </tr>
        </thead>
        <tbody>
          {d.offers.months.map((m) => (
            <tr key={m.month}>
              <td>{monthLabel(m.month)}</td>
              <td>
                <Drill people={m.people} label={`Free periods ending ${monthLabel(m.month)}`}>
                  {m.accounts}
                </Drill>
              </td>
              <td>{m.talent}</td>
              <td>{m.agencies}</td>
              <td>
                {m.revenue_cents === null
                  ? "Calculates once plan prices are set"
                  : rand(m.revenue_cents / 100)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
/** Launch admin: every first group and Founding Member place, in registration order. */
export function LaunchPlacesPanel({ data: d }: PanelProps) {
  const o = d.offers,
    [talent, agencies] = o.places;
  return (
    <ReportPanel
      title="Launch offer places"
      description="First group and Founding Member places in order of registration, with free-period dates."
      definition="launch_offers"
      section="launch_places"
    >
      <p className="report-meta">
        Talent: {talent?.value ?? 0} of {o.config?.talent_places ?? "—"} places used. Agencies:{" "}
        {agencies?.value ?? 0} of {o.config?.agency_places ?? "—"} places used.
        {o.config
          ? ` Places count from ${fmtDate(`${o.config.founding_from}T12:00:00Z`)}; the free period is ${o.config.free_months} months from registration.`
          : ""}
        {o.config?.sheet_imported ? "" : ` Founding Member status: ${AWAITING_SHEET}.`}
      </p>
      <div className="report-table-scroll mt-3">
        <table>
          <thead>
            <tr>
              <th>Place</th>
              <th>Account</th>
              <th>Type</th>
              <th>Offer group</th>
              <th>Registered</th>
              <th>Free period start</th>
              <th>Free period end</th>
              <th>Days left</th>
            </tr>
          </thead>
          <tbody>
            {o.list.map((a) => (
              <tr key={a.id}>
                <td>{a.place ?? "—"}</td>
                <td>
                  <Drill people={a.people} label={`Launch offer · ${a.name}`}>
                    {a.name}
                  </Drill>
                </td>
                <td>{a.kind === "agency" ? "Agency" : "Talent"}</td>
                <td>{OFFER_GROUP_LABEL[a.group]}</td>
                <td>{fmtDate(a.registered_at)}</td>
                <td>{fmtDate(a.free_start)}</td>
                <td>{fmtDate(a.free_end)}</td>
                <td>{daysLeftLabel(a.days_left)}</td>
              </tr>
            ))}
            {o.list.length === 0 && (
              <tr>
                <td colSpan={8}>
                  No account has taken a launch offer place for these filters yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </ReportPanel>
  );
}
/** Business: how widely AI document filing is used. */
export function AiAdoptionPanel({ data: d }: PanelProps) {
  return (
    <ReportPanel
      title="AI adoption"
      description="How many people have AI document filing switched on and use it."
      definition="ai_usage"
      section="business_ai"
    >
      <MetricCards metrics={d.ai.adoption} group="AI adoption" />
    </ReportPanel>
  );
}
type ProfileRow = AiSummary["profiles"][number];
const PROFILE_COLUMNS = [
  { key: "name", label: "Profile" },
  { key: "total", label: "Period total" },
  { key: "previous", label: "Previous period" },
  { key: "change", label: "Change" },
  { key: "completed", label: "Completed" },
  { key: "failed", label: "Failed" },
  { key: "skipped", label: "Skipped" },
  { key: "last_use", label: "Last AI use" },
] as const;
type SortKey = (typeof PROFILE_COLUMNS)[number]["key"];
const sortValue = (r: ProfileRow, key: SortKey) =>
  key === "name" ? r.name.toLowerCase() : key === "last_use" ? (r.last_use ?? "") : (r[key] ?? -1);
const change = (n: number | null) =>
  n === null ? "No comparison" : n > 0 ? `+${n}` : n === 0 ? "No change" : String(n);
/** Engagement: AI document filing usage. Usage only, never contents or suggestions. */
export function AiUsagePanel({ data: d }: PanelProps) {
  const ai = d.ai;
  // Nothing requested in this period or the one before it: one calm line, not tables of zeros.
  const unused = ai.profiles.every((r) => r.total === 0 && !r.previous);
  const [type, setType] = useState("all"),
    [agency, setAgency] = useState("all"),
    [sort, setSort] = useState<SortKey>("total"),
    [descending, setDescending] = useState(true),
    [open, setOpen] = useState<ProfileRow | null>(null);
  const rows = ai.profiles
    .filter(
      (r) =>
        (type === "all" || r.account_type === type) &&
        (agency === "all" || r.agency_ids.includes(agency)),
    )
    .sort((a, b) => {
      const x = sortValue(a, sort),
        y = sortValue(b, sort),
        order = x < y ? -1 : x > y ? 1 : a.name.localeCompare(b.name);
      return descending ? -order : order;
    });
  const agencies = d.agencyRows.map((a) => ({ id: a.id, name: a.name.trim() }));
  const cell = (r: ProfileRow, key: SortKey): ReactNode => {
    switch (key) {
      case "name":
        return (
          <>
            <Button variant="link" onClick={() => setOpen(r)}>
              {r.name}
            </Button>
            <span className="report-meta block">
              {TYPE_LABEL[r.account_type]}
              {r.agency_names.length > 0 ? ` · ${r.agency_names.join(", ")}` : ""}
            </span>
          </>
        );
      case "total":
        return (
          <Drill people={[r.person_id]} label={`AI use · ${r.name}`}>
            {r.total}
          </Drill>
        );
      case "previous":
        return r.previous ?? "No comparison";
      case "change":
        return change(r.change);
      case "last_use":
        return r.last_use ? fmtDate(r.last_use) : "Never";
      default:
        return r[key];
    }
  };
  return (
    <ReportPanel
      title="AI usage"
      description="Who uses AI document filing and how it performs."
      definition="ai_usage"
      section="engagement_ai"
      notes={
        <p>
          Usage only — never document contents or what the AI suggested. AI document filing is
          recorded from {fmtDate(`${ai.started}T12:00:00Z`)}. Agency totals count analyses requested
          by that agency’s staff. Unavailable analyses are included in the period total and listed
          in the download.
        </p>
      }
    >
      {unused ? <ReportEmpty>No AI use in this period.</ReportEmpty> : detail()}
    </ReportPanel>
  );
  function detail() {
    return (
      <>
        <MetricCards metrics={ai.metrics} group="AI usage" />
        <h3 className="mt-5">Analyses per week</h3>
        <div className="report-chart-legend">
          <span className="report-legend-bar" />
          Documents analysed
          <span className="report-legend-line" />
          Completed
        </div>
        <div className="report-chart">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={ai.weeks} margin={{ top: 25, right: 15, bottom: 10, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--report-divider)" />
              <XAxis
                dataKey="label"
                tick={{ fill: "var(--report-muted)", fontSize: 12 }}
                minTickGap={30}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: "var(--report-muted)", fontSize: 12 }}
                width={30}
              />
              <Tooltip
                contentStyle={{
                  background: "var(--report-surface)",
                  borderColor: "var(--report-border)",
                  color: "var(--report-ink)",
                }}
              />
              <Bar
                dataKey="analysed"
                name="Documents analysed"
                fill="var(--report-bar)"
                maxBarSize={34}
                radius={[3, 3, 0, 0]}
              >
                <LabelList
                  dataKey="analysed"
                  position="top"
                  fill="var(--report-muted)"
                  fontSize={12}
                />
              </Bar>
              <Line
                dataKey="completed"
                name="Completed"
                type="linear"
                stroke="var(--report-down)"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <details className="report-trend-data">
          <summary>View chart values</summary>
          <div className="report-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Week starting</th>
                  <th>Documents analysed</th>
                  <th>Completed</th>
                </tr>
              </thead>
              <tbody>
                {ai.weeks.map((w) => (
                  <tr key={w.from}>
                    <td>{w.label}</td>
                    <td>
                      <Drill people={w.people} label={`AI analyses · week of ${w.label}`}>
                        {w.analysed}
                      </Drill>
                    </td>
                    <td>{w.completed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
        <h3 className="mt-5">Results</h3>
        <MetricCards metrics={ai.results} group="AI results" comparison={false} />
        <h3 className="mt-5">How suggestions were used</h3>
        <MetricCards metrics={ai.outcomes} group="AI suggestions" comparison={false} />
        <h3 className="mt-5">AI use by profile</h3>
        <div className="report-chart-controls">
          <label>
            Account type
            <select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="all">All account types</option>
              <option value="agency_staff">Agency staff</option>
              <option value="talent">Talent</option>
            </select>
          </label>
          <label>
            Agency
            <select value={agency} onChange={(e) => setAgency(e.target.value)}>
              <option value="all">All agencies</option>
              {agencies.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="report-table-scroll">
          <table className="report-ai-table">
            <thead>
              <tr>
                {PROFILE_COLUMNS.map((c, i) => (
                  <th
                    key={c.key}
                    aria-sort={
                      sort === c.key ? (descending ? "descending" : "ascending") : undefined
                    }
                  >
                    <Button
                      variant="ghost"
                      className="report-sort"
                      onClick={() => {
                        setDescending(sort === c.key ? !descending : c.key !== "name");
                        setSort(c.key);
                      }}
                    >
                      {c.label}
                      {sort === c.key && (descending ? <ArrowDown /> : <ArrowUp />)}
                    </Button>
                    {i === 0 && (
                      <span className="sr-only"> (select a profile for use by month)</span>
                    )}
                  </th>
                ))}
                <th>AI filing</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.person_id}>
                  {PROFILE_COLUMNS.map((c) => (
                    <td key={c.key}>{cell(r, c.key)}</td>
                  ))}
                  <td>{r.enabled === null ? "Not recorded" : r.enabled ? "On" : "Off"}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={PROFILE_COLUMNS.length + 1}>No profiles match these filters.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="report-meta mt-2">Select a profile to see their AI use by month.</p>
        <h3 className="mt-5">AI use by agency</h3>
        <div className="report-table-scroll">
          <table>
            <thead>
              <tr>
                <th>Agency</th>
                <th>Period total</th>
                <th>Previous period</th>
                <th>Change</th>
                <th>Completed</th>
                <th>Failed</th>
                <th>Skipped</th>
                <th>Last AI use</th>
              </tr>
            </thead>
            <tbody>
              {ai.agencies.map((a) => (
                <tr key={a.id}>
                  <td>{a.name.trim()}</td>
                  <td>
                    <Drill people={a.people} label={`AI use · ${a.name.trim()}`}>
                      {a.total}
                    </Drill>
                  </td>
                  <td>{a.previous ?? "No comparison"}</td>
                  <td>{change(a.change)}</td>
                  <td>{a.completed}</td>
                  <td>{a.failed}</td>
                  <td>{a.skipped}</td>
                  <td>{a.last_use ? fmtDate(a.last_use) : "Never"}</td>
                </tr>
              ))}
              {ai.agencies.length === 0 && (
                <tr>
                  <td colSpan={8}>No agencies match these filters.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Dialog open={!!open} onOpenChange={(v) => !v && setOpen(null)}>
          <DialogContent className="max-h-[85dvh] overflow-y-auto">
            <DialogTitle>{open?.name} · AI use by month</DialogTitle>
            <DialogDescription>
              Since {fmtDate(`${ai.started}T12:00:00Z`)}. One analysis is one document; retries
              count once.
            </DialogDescription>
            <div className="report-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Month</th>
                    <th>Analysed</th>
                    <th>Completed</th>
                    <th>Failed</th>
                    <th>Unavailable</th>
                    <th>Skipped</th>
                  </tr>
                </thead>
                <tbody>
                  {open?.months.map((m) => (
                    <tr key={m.month}>
                      <td>{monthLabel(m.month)}</td>
                      <td>{m.total}</td>
                      <td>{m.completed}</td>
                      <td>{m.failed}</td>
                      <td>{m.unavailable}</td>
                      <td>{m.skipped}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </DialogContent>
        </Dialog>
      </>
    );
  }
}
