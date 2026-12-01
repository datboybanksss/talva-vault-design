import { createContext, useContext, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChevronRight, Download, ArrowUp, ArrowDown, Minus, Columns3, Plus } from "lucide-react";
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
  Cell,
} from "recharts";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { ReportDefinition } from "./report-definition";
import {
  pct as ratio,
  channelLabel,
  CHANNEL_KEYS,
  SIGN_IN_HISTORY_NOTE,
  type Analytics,
  type Metric,
  type SectionId,
} from "@/lib/reports-analytics";
import { setReportChannelSpend } from "@/lib/reports-analytics.functions";
import type { ReportDefinitionKey } from "@/lib/reports-definitions";
import { fmtDate } from "@/lib/display-dates";
import { friendlyError } from "@/lib/friendly-error";
import { AiAdoptionPanel, AiUsagePanel, BusinessOffersPanel } from "./reports-offer-ai-panels";
import { PlanAllowancesPanel, UpgradeSignalsPanel } from "./reports-allowance-panels";
import { openReportDefinitions } from "@/lib/reports-definitions-open";
import { fmtCount, fmtPercent, fmtRand, tidyPercents } from "@/lib/reports-format";
import { overviewSummary } from "@/lib/reports-summary";

export type ReportActions = {
  /** Opens People filtered to exactly these people. */
  onPeople: (ids: string[], label: string) => void;
  onDownload: (section: SectionId | "north_star") => void;
  onTab: (tab: "growth") => void;
  onInvestorPack: () => void;
  canDownload: boolean;
  canManageSpend: boolean;
};
const Actions = createContext<ReportActions | null>(null);
export const ReportActionsProvider = Actions.Provider;
function useActions() {
  const actions = useContext(Actions);
  if (!actions) throw new Error("Report sections need their actions.");
  return actions;
}
export type PanelProps = { data: Analytics };
const FILE_TYPES: Record<string, string> = {
  "application/pdf": "PDF",
  "image/jpeg": "Photo (JPEG)",
  "image/png": "Image (PNG)",
  "image/webp": "Image (WebP)",
  "image/heic": "Photo (HEIC)",
  "application/msword": "Word document",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "Word document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "Excel spreadsheet",
};
const fileTypeLabel = (mime: string) => FILE_TYPES[mime] ?? mime;
/** "Sep 2026" — the same month names as every other date in the app. */
const monthLabel = (month: string) => fmtDate(`${month}-01T12:00:00Z`).replace(/^\d+ /, "");
const figure = fmtCount;
const rand = fmtRand;
/** A share as it is shown: no decimals unless under 10. */
const pct = (n: number, d: number) => fmtPercent(ratio(n, d));

/** Any number on the page: opens People with exactly the people behind it. */
export function Drill({
  people,
  label,
  children,
  className = "",
}: {
  people: string[];
  label: string;
  children: ReactNode;
  className?: string;
}) {
  const { onPeople } = useActions();
  return (
    <Button
      variant="link"
      className={`report-drill ${className}`}
      data-drill={people.length}
      title={`See the ${people.length} ${people.length === 1 ? "person" : "people"} behind this figure`}
      onClick={() => onPeople(people, label)}
    >
      {children}
    </Button>
  );
}
/** A sub-heading that groups related sections on a tab. */
export function ReportGroup({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="report-group">
      <header className="report-group-head">
        <h2>{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}
/** The calm one-line empty state used instead of a table or cards of zeros. */
export function ReportEmpty({ children }: { children: ReactNode }) {
  return <p className="report-empty">{children}</p>;
}
export function ReportPanel({
  title,
  description,
  definition,
  section,
  note,
  notes,
  children,
}: {
  title: string;
  /** One short line. Anything longer belongs in `notes`. */
  description: string;
  definition: ReportDefinitionKey;
  section: SectionId;
  /** A caveat stated once per tab, at the top of the section it concerns. */
  note?: ReactNode;
  /** Longer notes, shown in the section's info dialog. */
  notes?: ReactNode;
  children: ReactNode;
}) {
  const { onDownload, canDownload } = useActions();
  return (
    <section className="report-card">
      <header className="report-section-head">
        <div>
          <h2>{title}</h2>
          <p className="report-meta">{description}</p>
        </div>
        <div className="report-head-actions">
          <ReportDefinition definition={definition} {...(notes ? { notes } : {})} />
          <Button
            variant="ghost"
            className="report-csv"
            disabled={!canDownload}
            onClick={() => onDownload(section)}
          >
            <Download />
            Download CSV
          </Button>
        </div>
      </header>
      {note && <p className="report-note">{note}</p>}
      {children}
    </section>
  );
}
export function Comparison({ value, previous }: { value: number | string; previous?: number }) {
  if (typeof value !== "number" || previous === undefined)
    return <span className="report-change report-change-none">No comparison</span>;
  const delta = Math.round((value - previous) * 10) / 10,
    Icon = delta > 0 ? ArrowUp : delta < 0 ? ArrowDown : Minus;
  return (
    <span
      className={`report-change ${delta > 0 ? "report-change-up" : delta < 0 ? "report-change-down" : "report-change-flat"}`}
    >
      <Icon />
      {delta === 0 ? "No change" : `${figure(Math.abs(delta))} vs previous`}
    </span>
  );
}
const peopleWord = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;
export function MetricCards({
  metrics,
  group = "",
  comparison = true,
}: {
  metrics: Metric[];
  group?: string;
  comparison?: boolean;
}) {
  const { onPeople } = useActions();
  return (
    <div className="report-kpi-grid">
      {metrics.map((m) => {
        const numeric = typeof m.value === "number";
        // Card order everywhere: title, big number, one context line, comparison chip.
        const context = [
          m.helper
            ? tidyPercents(m.helper)
            : m.total === 0 && numeric
              ? "No one to count yet"
              : m.total !== undefined && typeof m.value === "number"
                ? `${figure(m.value)} of ${figure(m.total)} · ${pct(m.value, m.total)}%`
                : numeric && m.value !== m.people.length
                  ? `From ${peopleWord(m.people.length)}`
                  : numeric
                    ? "In the selected period"
                    : "",
          numeric && m.total !== undefined && m.total > 0 && m.total < 5 ? "small sample" : "",
        ]
          .filter(Boolean)
          .join(" · ");
        const body = (
          <>
            <span className="report-kpi-label">
              {m.label}
              {numeric && <ChevronRight />}
            </span>
            <strong className={numeric ? "" : "report-kpi-text"}>
              {typeof m.value === "number"
                ? m.unit === "%"
                  ? fmtPercent(m.value)
                  : figure(m.value)
                : m.value}
              {m.unit}
            </strong>
            <span className="report-meta">{context}</span>
            {comparison && numeric && (
              <Comparison
                value={m.value}
                {...(m.previous !== undefined ? { previous: m.previous } : {})}
              />
            )}
          </>
        );
        return numeric ? (
          <Button
            variant="ghost"
            key={m.label}
            className="report-kpi"
            data-drill={m.people.length}
            title={`See the ${peopleWord(m.people.length)} behind this figure`}
            onClick={() => onPeople(m.people, group ? `${group} · ${m.label}` : m.label)}
          >
            {body}
          </Button>
        ) : (
          <div key={m.label} className="report-kpi report-kpi-static">
            {body}
          </div>
        );
      })}
    </div>
  );
}
function Bars({ rows, group }: { rows: Metric[]; group: string }) {
  if (rows.every((r) => !r.total)) return <ReportEmpty>No registered talent yet.</ReportEmpty>;
  return (
    <div className="report-depth">
      {rows.map((r) => (
        <div key={r.label}>
          <span className="report-depth-label">{r.label}</span>
          <progress value={Number(r.value)} max={r.total || 1} />
          <Drill people={r.people} label={`${group} · ${r.label}`}>
            {figure(Number(r.value))} of {figure(r.total ?? 0)} ·{" "}
            {pct(Number(r.value), r.total ?? 0)}%
          </Drill>
        </div>
      ))}
    </div>
  );
}
function Funnel({
  rows,
  group,
  compact = false,
}: {
  rows: Analytics["funnels"]["talent"];
  group: string;
  compact?: boolean;
}) {
  if (rows.every((r) => r.count === 0))
    return <ReportEmpty>No invitations were sent in this period.</ReportEmpty>;
  return (
    <div className={`report-funnel ${compact ? "report-funnel-compact" : ""}`}>
      {rows.map((r, i) => (
        <div key={r.label} className="report-funnel-row">
          <div className="report-funnel-label">
            <span className="report-step">{i + 1}</span>
            <strong>{r.label}</strong>
          </div>
          <div className="report-funnel-bar">
            <progress max={100} value={r.sent} />
            <Drill people={r.people} label={`${group} · ${r.label}`}>
              {figure(r.count)} · {fmtPercent(r.previous)}% of previous step
            </Drill>
          </div>
          {!compact && (
            <div className="report-meta">
              {fmtPercent(r.sent)}% of sent
              <br />
              {r.median === null ? "—" : `${r.median} days from previous step`}
            </div>
          )}
          {!compact && i > 0 && (
            <Drill
              people={r.stopped}
              label={`${group} · have not ${i === 1 ? "registered" : i === 2 ? "onboarded" : "returned"}`}
            >
              {r.stopped.length} have not{" "}
              {i === 1 ? "registered" : i === 2 ? "onboarded" : "returned"}
              <ChevronRight />
            </Drill>
          )}
        </div>
      ))}
    </div>
  );
}
type TrendRow = Analytics["trends"]["week"][number];
function Trend({ data, invites = false }: { data: Analytics; invites?: boolean }) {
  const { onPeople } = useActions();
  const [group, setGroup] = useState<"week" | "day" | "month">("week"),
    [chosen, setMeasure] = useState("active");
  const measure = invites ? "invitations_registrations" : chosen;
  const pick = (r: TrendRow) =>
    measure === "documents"
      ? { bar: r.documents, line: null, barPeople: r.people.documents, linePeople: [] }
      : measure === "invitations"
        ? {
            bar: r.sent,
            line: r.accepted,
            barPeople: r.people.sent,
            linePeople: r.people.accepted,
          }
        : measure === "invitations_registrations"
          ? {
              bar: r.sent,
              line: r.registrations,
              barPeople: r.people.sent,
              linePeople: r.people.registrations,
            }
          : measure === "sign_ins"
            ? {
                bar: r.sign_ins,
                line: r.days_active,
                barPeople: r.people.active,
                linePeople: r.people.active,
              }
            : {
                bar: r.active,
                line: r.registrations,
                barPeople: r.people.active,
                linePeople: r.people.registrations,
              };
  const rows = data.trends[group].map((r) => ({
    ...r,
    ...pick(r),
    label: group === "month" ? monthLabel(r.label) : fmtDate(r.from),
  }));
  const barLabel =
      measure === "documents"
        ? "Documents uploaded"
        : measure === "invitations" || measure === "invitations_registrations"
          ? "Invitations sent"
          : measure === "sign_ins"
            ? "Sign-ins"
            : "Active users",
    lineLabel =
      measure === "invitations"
        ? "Invitations accepted"
        : measure === "sign_ins"
          ? "Days active"
          : "New registrations";
  return (
    <>
      <div className="report-chart-controls">
        {!invites && (
          <label>
            Measure
            <select value={chosen} onChange={(e) => setMeasure(e.target.value)}>
              <option value="active">Active users and registrations</option>
              <option value="sign_ins">Sign-ins and days active</option>
              <option value="documents">Documents uploaded</option>
              <option value="invitations">Invitations sent and accepted</option>
            </select>
          </label>
        )}
        <label>
          Group by
          <select
            value={group}
            onChange={(e) =>
              setGroup(
                e.target.value === "day" ? "day" : e.target.value === "month" ? "month" : "week",
              )
            }
          >
            <option value="week">Week</option>
            <option value="day">Day</option>
            <option value="month">Month</option>
          </select>
        </label>
      </div>
      <div className="report-chart-legend">
        <span className="report-legend-bar" />
        {barLabel}
        {measure !== "documents" && (
          <>
            <span className="report-legend-line" />
            {lineLabel}
          </>
        )}
      </div>
      <div className="report-chart">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 25, right: 15, bottom: 10, left: 0 }}>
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
              formatter={(v: number, name: string) => [v, name]}
            />
            <Bar
              dataKey="bar"
              name={barLabel}
              fill="var(--report-bar)"
              maxBarSize={34}
              onClick={(r: { barPeople?: string[]; label?: string }) =>
                onPeople(r.barPeople ?? [], `${barLabel} · ${r.label ?? ""}`)
              }
              radius={[3, 3, 0, 0]}
            >
              {rows.map((r) => (
                <Cell
                  key={r.from}
                  fill={r.ongoing ? "var(--report-bar-light)" : "var(--report-bar)"}
                />
              ))}
              <LabelList dataKey="bar" position="top" fill="var(--report-muted)" fontSize={12} />
            </Bar>
            {measure !== "documents" && (
              <Line
                dataKey="line"
                name={lineLabel}
                type="linear"
                stroke="var(--report-down)"
                strokeWidth={2}
                dot={{ r: 3 }}
                connectNulls={false}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <details className="report-trend-data">
        <summary>View chart values</summary>
        <div className="report-table-scroll">
          <table>
            <thead>
              <tr>
                <th>Period</th>
                <th>{barLabel}</th>
                {measure !== "documents" && <th>{lineLabel}</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.from}>
                  <td>{r.label}</td>
                  <td>
                    {r.bar === null ? (
                      "Not recorded"
                    ) : (
                      <Drill people={r.barPeople} label={`${barLabel} · ${r.label}`}>
                        {r.bar}
                      </Drill>
                    )}
                  </td>
                  {measure !== "documents" && (
                    <td>
                      {r.line === null ? (
                        "Not recorded"
                      ) : (
                        <Drill people={r.linePeople} label={`${lineLabel} · ${r.label}`}>
                          {r.line}
                        </Drill>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
export function OverviewPanels({
  data: d,
  north,
  previousNorth,
  comparedWith = null,
}: {
  north?: { active: number; total: number; people: string[] };
  previousNorth?: { active: number; total: number };
  /** How the summary names the comparison period, e.g. "the previous 30 days". */
  comparedWith?: string | null;
} & PanelProps) {
  const { onDownload, onTab, onPeople, canDownload } = useActions();
  const [active, , , , dormant] = d.metrics,
    [talentPlaces, agencyPlaces] = d.offers.places,
    aiDocuments = d.ai.metrics.find((m) => m.label === "Documents analysed");
  const summary = overviewSummary(
    {
      talentRegistered: d.summary.talent_registered.length,
      talentRegisteredPrevious: d.summary.talent_registered_previous,
      active: {
        value: typeof active?.value === "number" ? active.value : 0,
        total: active?.total ?? 0,
        ...(active?.previous !== undefined ? { previous: active.previous } : {}),
      },
      dormant: typeof dormant?.value === "number" ? dormant.value : null,
      places: {
        talent: Number(talentPlaces?.value ?? 0),
        agencies: Number(agencyPlaces?.value ?? 0),
        ...(talentPlaces?.total !== undefined ? { talentTotal: talentPlaces.total } : {}),
        ...(agencyPlaces?.total !== undefined ? { agenciesTotal: agencyPlaces.total } : {}),
      },
      aiDocuments: {
        value: typeof aiDocuments?.value === "number" ? aiDocuments.value : 0,
        ...(aiDocuments?.previous !== undefined ? { previous: aiDocuments.previous } : {}),
      },
    },
    comparedWith,
  );
  const attention = d.attention.filter((r) => r.people.length > 0);
  return (
    <>
      <section className="report-card report-summary" aria-labelledby="report-summary-title">
        <h2 id="report-summary-title">
          Summary for {fmtDate(d.period.from)} – {fmtDate(d.period.to)}
        </h2>
        <ul>
          {summary.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
      <ReportGroup
        title="Headline figures"
        action={
          <Button
            variant="ghost"
            className="report-csv"
            disabled={!canDownload}
            onClick={() => onDownload("overview_kpis")}
          >
            <Download />
            Download CSV
          </Button>
        }
      >
        <section className="report-card report-north">
          <div>
            <span className="report-eyebrow">NORTH STAR</span>
            <h2>Two-sided engagement</h2>
            <p>Agency and talent both active in their relationship.</p>
            <div className="report-head-actions">
              <ReportDefinition definition="north_star" />
              <Button
                variant="ghost"
                className="report-csv"
                disabled={!canDownload}
                onClick={() => onDownload("north_star")}
              >
                <Download />
                Download CSV
              </Button>
            </div>
          </div>
          <div className="report-north-result">
            {north ? (
              <Drill people={north.people} label="Two-sided engagement">
                <strong>{pct(north.active, north.total)}%</strong>
              </Drill>
            ) : (
              <strong>—</strong>
            )}
            <p>
              {north?.active ?? "—"} of {north?.total ?? "—"} relationships
              {north && north.total < 5 ? " · small sample" : ""}
            </p>
            <Comparison
              value={north ? ratio(north.active, north.total) : "—"}
              {...(previousNorth
                ? { previous: ratio(previousNorth.active, previousNorth.total) }
                : {})}
            />
          </div>
        </section>
        <div className="report-kpi-headline">
          <MetricCards metrics={d.metrics} />
        </div>
        <p className="report-meta">Select any figure to see the people behind it.</p>
      </ReportGroup>
      <ReportGroup title="Activity over time">
        <ReportPanel
          title="Weekly trend"
          description="Activity and new registrations over the selected period."
          definition="sign_ins"
          section="overview_trend"
          note={SIGN_IN_HISTORY_NOTE}
          notes={<p>Periods with missing sign-ins are shown as “Not recorded”, never as zero.</p>}
        >
          <Trend data={d} />
        </ReportPanel>
      </ReportGroup>
      <ReportGroup title="Onboarding and follow-up">
        <div className="report-two-columns">
          <ReportPanel
            title="Talent onboarding"
            description="From the first invitation to returning on a second day."
            definition="funnel"
            section="overview_funnel"
          >
            <Funnel rows={d.funnels.talent} group="Talent onboarding" compact />
            <Button variant="link" onClick={() => onTab("growth")}>
              Open full funnel
              <ChevronRight />
            </Button>
          </ReportPanel>
          <ReportPanel
            title="Needs attention"
            description="People and agencies that may need support."
            definition="dormant"
            section="overview_attention"
            notes={
              <p>
                {d.offers.discount.sheet_imported
                  ? "Founding Member discounts at risk are listed once the first one is at risk."
                  : "Founding Member discounts at risk: awaiting the verified launch sign-up sheet."}
              </p>
            }
          >
            {attention.length === 0 && (
              <ReportEmpty>Nothing needs attention right now.</ReportEmpty>
            )}
            {attention.map((r) => (
              <Button
                variant="ghost"
                className="report-attention-row"
                key={r.label}
                data-drill={r.people.length}
                onClick={() => onPeople(r.people, r.label)}
              >
                <span>
                  <strong>{r.label}</strong>
                  <span className="report-meta">
                    {peopleWord(r.people.length)} · {r.helper}
                  </span>
                </span>
                <ChevronRight />
              </Button>
            ))}
          </ReportPanel>
        </div>
      </ReportGroup>
    </>
  );
}
export function GrowthPanels({ data: d }: PanelProps) {
  const [type, setType] = useState<"talent" | "agency">("talent");
  return (
    <>
      <ReportGroup title="Against launch targets">
        <ReportPanel
          title="Launch progress"
          description="Registered accounts against the targets in Launch settings."
          definition="registered"
          section="growth_launch"
          notes={
            <p>
              {d.launch.projection !== null
                ? "The projection uses the pace of the last four weeks."
                : "Set a launch window in Launch settings to calculate a projection."}{" "}
              An agency opens its staff in People, so the number of people can differ from the
              number of agencies.
            </p>
          }
        >
          <div className="report-two-columns">
            {d.figures.launch.map((r) => (
              <div key={r.label} className="report-launch-progress">
                <h3>{r.label}</h3>
                <Drill people={r.people} label={`Launch progress · ${r.label}`}>
                  {r.total === undefined
                    ? `${figure(Number(r.value))} · target not set`
                    : `${figure(Number(r.value))} of ${figure(r.total)} target · ${pct(Number(r.value), r.total)}%`}
                </Drill>
                <progress value={Number(r.value)} max={r.total ?? 1} />
              </div>
            ))}
          </div>
          <p className="report-meta mt-4">
            Launch window: {fmtDate(d.launch.settings?.launch_date)} – {fmtDate(d.launch.end)}
            {d.launch.projection !== null &&
              ` · on pace for ${figure(d.launch.projection)} talent by the end`}
          </p>
        </ReportPanel>
      </ReportGroup>
      <ReportGroup title="Invitations and onboarding">
        <ReportPanel
          title="Where invitations come from"
          description="First sends only; drafts and connection requests are separate."
          definition="funnel"
          section="growth_sources"
          notes={
            <p>An invitation sent to someone who already has a row in People opens that person.</p>
          }
        >
          {d.sources.length === 0 ? (
            <ReportEmpty>No invitations were sent in this period.</ReportEmpty>
          ) : (
            <div className="report-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Source</th>
                    <th>Sent</th>
                    <th>Accepted</th>
                    <th>Rate</th>
                    <th>Median to accept</th>
                  </tr>
                </thead>
                <tbody>
                  {d.sources.map((r) => (
                    <tr key={r.source}>
                      <td>{channelLabel(r.source)}</td>
                      <td>
                        <Drill
                          people={r.people}
                          label={`Invitations sent · ${channelLabel(r.source)}`}
                        >
                          {r.sent}
                        </Drill>
                      </td>
                      <td>
                        <Drill
                          people={r.accepted_people}
                          label={`Invitations accepted · ${channelLabel(r.source)}`}
                        >
                          {r.accepted} of {r.sent}
                        </Drill>
                      </td>
                      <td>{fmtPercent(r.rate)}%</td>
                      <td>{r.median === null ? "—" : `${r.median} days`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {d.sources.map((r) => (
            <p className="report-meta report-status-line" key={r.source}>
              {channelLabel(r.source)}:
              {r.statuses.map((s) => (
                <Drill
                  key={s.status}
                  people={s.people}
                  label={`Invitations ${s.status} · ${channelLabel(r.source)}`}
                >
                  {s.count} {s.status}
                </Drill>
              ))}
            </p>
          ))}
          {d.funnel_unlisted > 0 && (
            <p className="report-meta mt-2">
              {d.funnel_unlisted} invitations went to people who are not in the People list for
              these filters.
            </p>
          )}
        </ReportPanel>
        <ReportPanel
          title="Onboarding funnel"
          description="Every dated step from invitation to a second active day."
          definition="funnel"
          section="growth_funnel"
          note={SIGN_IN_HISTORY_NOTE}
          notes={<p>Returning figures use recorded sign-in days only.</p>}
        >
          <div className="report-segment report-local-segment">
            <Button
              variant="ghost"
              aria-pressed={type === "talent"}
              onClick={() => setType("talent")}
            >
              Talent
            </Button>
            <Button
              variant="ghost"
              aria-pressed={type === "agency"}
              onClick={() => setType("agency")}
            >
              Agencies
            </Button>
          </div>
          <Funnel
            rows={d.funnels[type]}
            group={type === "talent" ? "Talent funnel" : "Agency funnel"}
          />
        </ReportPanel>
      </ReportGroup>
      <ReportGroup title="Over time">
        <ReportPanel
          title="Registrations and invitations by week"
          description="Sent invitations and new registrations throughout the selected period."
          definition="registered"
          section="growth_weekly"
        >
          <Trend data={d} invites />
        </ReportPanel>
      </ReportGroup>
    </>
  );
}
const ACTIVITY_GROUPS = [
  { id: "agency_staff", label: "Agency staff" },
  { id: "talent", label: "Talent" },
  { id: "trusted_contact", label: "Trusted contacts" },
] as const;
export function EngagementPanels({ data: d }: PanelProps) {
  const [type, setType] = useState<(typeof ACTIVITY_GROUPS)[number]["id"]>("talent"),
    g = d.activity.find((a) => a.type === type),
    groupLabel = ACTIVITY_GROUPS.find((t) => t.id === type)?.label ?? "",
    quiet = !!g && g.weekdays.every((day) => day.count === 0),
    // Months nobody joined in say nothing about retention, so they are left out.
    cohorts = d.cohorts.filter((r) => r.count > 0);
  return (
    <>
      <ReportGroup title="Sign-ins and retention">
        <ReportPanel
          title="Sign-in activity"
          description="Account sign-ins, and visits by trusted contacts."
          definition="sign_ins"
          section="engagement_activity"
          note={SIGN_IN_HISTORY_NOTE}
          notes={
            <p>
              Trusted-contact visits are recorded from {fmtDate(d.contacts_started_at)}. A visit is
              a successful access-code entry, not an account sign-in. Busiest hours use South
              African time.
            </p>
          }
        >
          <div className="report-segment report-local-segment">
            {ACTIVITY_GROUPS.map((t) => (
              <Button
                key={t.id}
                variant="ghost"
                aria-pressed={type === t.id}
                onClick={() => setType(t.id)}
              >
                {t.label}
              </Button>
            ))}
          </div>
          {g && (
            <>
              <MetricCards metrics={g.metrics} group={groupLabel} comparison={false} />
              {quiet ? (
                <ReportEmpty>
                  {type === "trusted_contact"
                    ? "No visits in this period."
                    : "No sign-ins in this period."}
                </ReportEmpty>
              ) : (
                <>
                  <h3 className="mt-5">
                    {type === "trusted_contact" ? "When people visit" : "When people sign in"}
                  </h3>
                  <div className="report-weekdays">
                    {g.weekdays.map((day) => (
                      <div
                        key={day.label}
                        className={day.count > 0 ? "report-day-active" : "report-day-empty"}
                      >
                        <span>{day.label}</span>
                        <Drill people={day.people} label={`${groupLabel} · ${day.label}`}>
                          {day.count}
                        </Drill>
                      </div>
                    ))}
                  </div>
                  <p className="report-meta report-status-line">
                    Busiest hours:
                    {g.hours.length
                      ? g.hours.map((h) => (
                          <Drill
                            key={h.hour}
                            people={h.people}
                            label={`${groupLabel} · ${String(h.hour).padStart(2, "0")}:00`}
                          >
                            {String(h.hour).padStart(2, "0")}:00 · {h.count}
                          </Drill>
                        ))
                      : " none recorded"}
                  </p>
                  <h3 className="mt-4">Devices</h3>
                  <div className="report-device-bar">
                    {g.devices.map((device) => (
                      <span key={device.device} className={`report-device-${device.device}`}>
                        <Drill
                          people={device.people}
                          label={`${groupLabel} · ${device.device} device`}
                        >
                          {device.device === "unknown"
                            ? "Not recorded"
                            : device.device === "mobile"
                              ? "Mobile"
                              : "Desktop"}
                          : {device.count}
                        </Drill>
                      </span>
                    ))}
                  </div>
                  <p className="report-meta report-status-line">
                    <Drill
                      people={g.new_device_people}
                      label={`${groupLabel} · new-device sign-ins`}
                    >
                      {figure(g.new_devices)} new-device sign-ins
                    </Drill>
                  </p>
                </>
              )}
            </>
          )}
        </ReportPanel>
        <ReportPanel
          title="Retention by joining month"
          description="People who signed in around their 30-, 60- and 90-day milestones."
          definition="retention"
          section="engagement_retention"
        >
          {cohorts.length === 0 ? (
            <ReportEmpty>Nobody has joined yet.</ReportEmpty>
          ) : (
            <div className="report-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Joining month</th>
                    <th>Users</th>
                    <th>30 days</th>
                    <th>60 days</th>
                    <th>90 days</th>
                  </tr>
                </thead>
                <tbody>
                  {cohorts.map((r) => (
                    <tr key={r.month}>
                      <td>{monthLabel(r.month)}</td>
                      <td>
                        <Drill people={r.people} label={`Joined ${monthLabel(r.month)}`}>
                          {r.count}
                        </Drill>
                      </td>
                      {r.cells.map((c, i) => (
                        <td
                          key={i}
                          className={
                            c.status === "known"
                              ? `report-retention-${c.percent >= 75 ? "high" : c.percent >= 25 ? "medium" : "low"}`
                              : ""
                          }
                        >
                          {c.status === "known" ? (
                            <Drill
                              people={c.people}
                              label={`Joined ${monthLabel(r.month)} · active at ${[30, 60, 90][i]} days`}
                            >
                              {fmtPercent(c.percent)}% · {c.n} of {c.m}
                            </Drill>
                          ) : (
                            c.status
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </ReportPanel>
      </ReportGroup>
      <ReportGroup title="Documents and sharing">
        <ReportPanel
          title="Vault depth"
          description="Documents held per registered talent at the selected cut-off."
          definition="onboarded"
          section="engagement_depth"
        >
          {d.total_talent === 0 ? (
            <ReportEmpty>No registered talent yet.</ReportEmpty>
          ) : (
            <>
              <Bars
                group="Vault depth"
                rows={d.depth.map((r) => ({
                  label: r.label,
                  value: r.count,
                  total: r.total,
                  people: r.people,
                }))}
              />
              <MetricCards metrics={d.figures.depth} group="Vault depth" comparison={false} />
            </>
          )}
        </ReportPanel>
        <ReportPanel
          title="Documents"
          description="Document dates, types and sharing — never file contents."
          definition="onboarded"
          section="engagement_documents"
        >
          <MetricCards metrics={d.figures.documents} group="Documents" comparison={false} />
          {d.documentTypes.length === 0 ? (
            <ReportEmpty>No documents were uploaded in this period.</ReportEmpty>
          ) : (
            <div className="report-table-scroll mt-4">
              <table>
                <thead>
                  <tr>
                    <th>Document type</th>
                    <th>Uploaded</th>
                    <th>Talent with one</th>
                    <th>Shared</th>
                    <th>Private</th>
                  </tr>
                </thead>
                <tbody>
                  {d.documentTypes.map((r) => (
                    <tr key={r.type}>
                      <td>{fileTypeLabel(r.type)}</td>
                      <td>
                        <Drill people={r.people} label={`${fileTypeLabel(r.type)} · uploaded`}>
                          {r.uploaded}
                        </Drill>
                      </td>
                      <td>
                        <Drill
                          people={r.people}
                          label={`${fileTypeLabel(r.type)} · talent with one`}
                        >
                          {r.talent}
                        </Drill>
                      </td>
                      <td>
                        <Drill people={r.shared_people} label={`${fileTypeLabel(r.type)} · shared`}>
                          {r.shared}
                        </Drill>
                      </td>
                      <td>
                        <Drill
                          people={r.private_people}
                          label={`${fileTypeLabel(r.type)} · private`}
                        >
                          {r.private}
                        </Drill>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </ReportPanel>
        <ReportPanel
          title="Trusted contacts"
          description="People given access and their successful visits."
          definition="trusted_contacts"
          section="engagement_contacts"
          notes={<p>Visits are recorded from {fmtDate(d.contacts_started_at)}.</p>}
        >
          <MetricCards metrics={d.figures.contacts} group="Trusted contacts" comparison={false} />
        </ReportPanel>
      </ReportGroup>
      <ReportGroup title="AI and plan allowances">
        <AiUsagePanel data={d} />
        <PlanAllowancesPanel data={d} />
      </ReportGroup>
    </>
  );
}
const AGENCY_COLUMNS = [
  "Staff",
  "Staff active",
  "Talent invited",
  "Registered",
  "Active talent",
  "Documents",
  "Invoiced",
  "Last activity",
  "Health",
  "AI analyses",
  "Last AI use",
  "Talent near a limit",
  "Talent at a limit",
  "Left in period",
  "Becomes view-only on",
];
/** The columns shown until more are chosen with "Columns". */
const AGENCY_CORE_COLUMNS = [
  "Staff",
  "Talent invited",
  "Registered",
  "Active talent",
  "Documents",
  "Last activity",
  "Health",
];
export function AgencyPanels({ data: d }: PanelProps) {
  const [search, setSearch] = useState(""),
    [health, setHealth] = useState("all"),
    [choose, setChoose] = useState(false),
    [columns, setColumns] = useState(AGENCY_CORE_COLUMNS);
  const rows = d.agencyRows.filter(
    (a) =>
      a.name.toLowerCase().includes(search.toLowerCase()) &&
      (health === "all" || a.health === health),
  );
  return (
    <>
      <ReportGroup title="At a glance">
        <MetricCards metrics={d.figures.agencies} group="Agencies" comparison={false} />
      </ReportGroup>
      <ReportGroup title="Agency by agency">
        <ReportPanel
          title="Agency performance"
          description="Each agency’s people, activity and health."
          definition="health"
          section="agencies_performance"
          notes={
            <p>
              Use Columns to add billing, AI use, plan limits, talent who left in the period and the
              date an agency becomes view-only. The download always includes every column.
            </p>
          }
        >
          <div className="report-chart-controls">
            <label>
              Search agencies
              <input value={search} onChange={(e) => setSearch(e.target.value)} />
            </label>
            <label>
              Health
              <select value={health} onChange={(e) => setHealth(e.target.value)}>
                <option value="all">All health</option>
                {[...new Set(d.agencyRows.map((a) => a.health))].map((h) => (
                  <option key={h}>{h}</option>
                ))}
              </select>
            </label>
            <Button variant="outline" onClick={() => setChoose(true)}>
              <Columns3 />
              Columns ({columns.length} of {AGENCY_COLUMNS.length})
            </Button>
          </div>
          <div className="report-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Agency</th>
                  {columns.map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => {
                  const drill = (people: string[], what: string, text: ReactNode) => (
                    <Drill people={people} label={`${a.name.trim()} · ${what}`}>
                      {text}
                    </Drill>
                  );
                  const values: Record<string, ReactNode> = {
                    Staff: drill(a.people_by.staff, "staff", a.staff),
                    "Staff active": drill(
                      a.people_by.staff_active,
                      "active staff",
                      `${figure(a.staff_active)} of ${figure(a.staff)} · ${pct(a.staff_active, a.staff)}%`,
                    ),
                    "Talent invited": drill(a.people_by.invited, "talent invited", a.invited),
                    Registered: drill(a.people_by.registered, "registered talent", a.registered),
                    "Active talent": drill(
                      a.people_by.active,
                      "active talent",
                      `${figure(a.active)} of ${figure(a.registered)} · ${pct(a.active, a.registered)}%`,
                    ),
                    Documents: drill(a.people_by.documents, "documents", a.documents),
                    Invoiced: drill(a.people_by.invoiced, "quotes and invoices", rand(a.invoiced)),
                    "Last activity": fmtDate(a.last_activity),
                    "AI analyses": drill(a.people_by.ai, "AI analyses", a.ai_total),
                    "Last AI use": a.ai_last_use ? fmtDate(a.ai_last_use) : "Never",
                    "Talent near a limit": drill(
                      a.people_by.near_limit,
                      "talent near a plan limit",
                      a.people_by.near_limit.length,
                    ),
                    "Talent at a limit": drill(
                      a.people_by.at_limit,
                      "talent at a plan limit",
                      a.people_by.at_limit.length,
                    ),
                    "Left in period": drill(
                      a.people_by.left,
                      "talent who left in the period",
                      a.people_by.left.length,
                    ),
                    "Becomes view-only on": a.view_only_on
                      ? fmtDate(a.view_only_on)
                      : "Not applicable",
                    Health: (
                      <span
                        className={`report-health report-health-${a.health.toLowerCase().replaceAll(" ", "-")}`}
                      >
                        {a.health}
                      </span>
                    ),
                  };
                  return (
                    <tr key={a.id}>
                      <td>
                        <Link to="/admin/agencies/$id" params={{ id: a.id }}>
                          {a.name}
                        </Link>
                      </td>
                      {columns.map((c) => (
                        <td key={c}>{values[c]}</td>
                      ))}
                    </tr>
                  );
                })}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={columns.length + 1}>No agencies match these filters.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </ReportPanel>
      </ReportGroup>
      <Dialog open={choose} onOpenChange={setChoose}>
        <DialogContent>
          <DialogTitle>Agency columns</DialogTitle>
          {AGENCY_COLUMNS.map((c) => (
            <label key={c} className="flex gap-3 items-center min-h-11">
              <Checkbox
                checked={columns.includes(c)}
                onCheckedChange={(v) =>
                  setColumns(
                    v
                      ? AGENCY_COLUMNS.filter((x) => x === c || columns.includes(x))
                      : columns.filter((x) => x !== c),
                  )
                }
              />
              {c}
            </label>
          ))}
        </DialogContent>
      </Dialog>
    </>
  );
}
function SpendDialog({
  data: d,
  open,
  onOpenChange,
}: {
  data: Analytics;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const save = useServerFn(setReportChannelSpend),
    client = useQueryClient();
  const [channel, setChannel] = useState("admin"),
    [month, setMonth] = useState(d.period.to.slice(0, 7)),
    [amount, setAmount] = useState(""),
    [busy, setBusy] = useState(false);
  const channels = [...new Set([...CHANNEL_KEYS, ...d.spend.map((s) => s.channel)])];
  async function submit(value: number | null, target = { channel, month }) {
    setBusy(true);
    try {
      await save({ data: { ...target, amount: value } });
      await client.invalidateQueries({ queryKey: ["admin", "reports-historical-analytics"] });
      toast.success(value === null ? "Spend entry removed." : "Monthly spend saved.");
      setAmount("");
    } catch (e) {
      toast.error(friendlyError(e, "The spend could not be saved. Please try again."));
    } finally {
      setBusy(false);
    }
  }
  const parsed = Number(amount.replace(",", ".")),
    valid =
      amount.trim() !== "" && Number.isFinite(parsed) && parsed >= 0 && /^\d{4}-\d{2}$/.test(month);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogTitle>Monthly spend</DialogTitle>
        <p className="report-meta">
          Record what was spent on a channel in a month, in rand. Saving again for the same channel
          and month replaces the amount. Every change is recorded in the audit log.
        </p>
        <form
          className="report-spend-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) void submit(parsed);
          }}
        >
          <label>
            Channel
            <select value={channel} onChange={(e) => setChannel(e.target.value)}>
              {channels.map((c) => (
                <option key={c} value={c}>
                  {channelLabel(c)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Month
            <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
          </label>
          <label>
            Amount (R)
            <input
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
            />
          </label>
          <Button type="submit" disabled={!valid || busy}>
            Save spend
          </Button>
        </form>
        <h3 className="mt-2">Recorded spend</h3>
        {d.spend.length === 0 ? (
          <p className="report-meta">No spend has been recorded yet.</p>
        ) : (
          <div className="report-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Month</th>
                  <th>Channel</th>
                  <th>Amount</th>
                  <th>
                    <span className="sr-only">Remove</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {d.spend.map((s) => (
                  <tr key={`${s.channel}-${s.month}`}>
                    <td>{monthLabel(s.month)}</td>
                    <td>{channelLabel(s.channel)}</td>
                    <td>{rand(s.amount_cents / 100)}</td>
                    <td>
                      <Button
                        variant="link"
                        disabled={busy}
                        onClick={() => void submit(null, { channel: s.channel, month: s.month })}
                      >
                        Remove
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
export function BusinessPanels({ data: d }: PanelProps) {
  const { onInvestorPack, canDownload, canManageSpend } = useActions();
  const [spendOpen, setSpendOpen] = useState(false);
  return (
    <>
      <section className="report-card report-investor">
        <div>
          <h2>Investor pack</h2>
          <p>A board-ready PDF of these figures. Business always uses real accounts.</p>
        </div>
        <div className="report-head-actions">
          <Button variant="outline" onClick={openReportDefinitions}>
            View definitions
          </Button>
          <Button variant="outline" disabled={!canDownload} onClick={onInvestorPack}>
            <Download />
            Download investor pack
          </Button>
        </div>
      </section>
      <ReportGroup title="Headline and revenue">
        <MetricCards
          group="Business"
          comparison={false}
          metrics={[
            ...d.figures.business,
            d.revenue.committed_cents === null
              ? {
                  label: "Committed monthly revenue",
                  value: "Not set",
                  people: [],
                  helper: "Calculates once plan prices are set",
                }
              : {
                  label: "Committed monthly revenue",
                  value: rand(d.revenue.committed_cents / 100),
                  people: d.revenue.people,
                  helper: "From registered accounts at the set plan prices, once free periods end",
                },
          ]}
        />
        <ReportPanel
          title="Revenue"
          description={
            d.revenue.set
              ? "Paid plans start in 2027, at the plan prices set in Launch admin."
              : "Paid plans start in 2027; plan prices have not been set."
          }
          definition="accounts"
          section="business_revenue"
          notes={
            <p>
              The 20% Founding Member discount applies to Founding Members once the verified launch
              sign-up sheet is imported. Revenue by free-period end month is listed under Launch
              offers.
            </p>
          }
        >
          <MetricCards
            group="Revenue"
            comparison={false}
            metrics={[
              {
                label: "Paying accounts",
                value: 0,
                people: [],
                helper: "Paid plans start in 2027",
              },
              ...d.offers.free.slice(0, 1),
              d.offers.discount.sheet_imported
                ? {
                    label: "Hold the 20% Founding Member discount",
                    value: d.revenue.rows.reduce((n, r) => n + r.discounted, 0),
                    people: [
                      ...(d.offers.discount.figures[1]?.people ?? []),
                      ...(d.offers.discount.figures[2]?.people ?? []),
                    ],
                    helper: "Founding Members who have kept their discount",
                  }
                : {
                    label: "Hold the 20% Founding Member discount",
                    value: "Awaiting sheet",
                    people: [],
                    helper: "Awaiting the verified launch sign-up sheet",
                  },
              d.revenue.average_cents === null
                ? {
                    label: "Average revenue per account",
                    value: "Not set",
                    people: [],
                    helper: d.revenue.set
                      ? "No registered accounts yet"
                      : "Calculates once plan prices are set",
                  }
                : {
                    label: "Average revenue per account",
                    value: rand(d.revenue.average_cents / 100),
                    people: d.revenue.people,
                    helper: "Committed monthly revenue divided by registered accounts",
                  },
            ]}
          />
          <div className="report-table-scroll mt-4">
            <table>
              <thead>
                <tr>
                  <th>Plan</th>
                  <th>Registered accounts</th>
                  <th>Monthly price</th>
                  <th>Hold the 20% Founding Member discount</th>
                  <th>Monthly revenue</th>
                </tr>
              </thead>
              <tbody>
                {d.revenue.rows.map((r) => (
                  <tr key={r.plan}>
                    <td>{r.label}</td>
                    <td>
                      <Drill people={d.revenue.plan_people[r.plan]} label={`${r.label} · accounts`}>
                        {r.accounts}
                      </Drill>
                    </td>
                    <td>{r.price_cents === null ? "Not set" : rand(r.price_cents / 100)}</td>
                    <td>{d.offers.discount.sheet_imported ? r.discounted : "Awaiting sheet"}</td>
                    <td>
                      {!d.revenue.set || r.monthly_cents === null
                        ? "Calculates once plan prices are set"
                        : rand(r.monthly_cents / 100)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ReportPanel>
      </ReportGroup>
      <ReportGroup title="Offers and discounts">
        <BusinessOffersPanel data={d} />
        <ReportPanel
          title="Founding Member discount"
          description="20% off a paid plan after the free 6 months, kept by signing in."
          definition="launch_offers"
          section="business_discount"
        >
          {d.offers.discount.sheet_imported ? (
            <>
              <MetricCards
                metrics={d.offers.discount.figures}
                group="Founding Member discount"
                comparison={false}
              />
              <p className="report-meta mt-3">
                Earliest keep-by date:{" "}
                {d.offers.discount.earliest_keep_by
                  ? fmtDate(d.offers.discount.earliest_keep_by)
                  : "none yet"}
                .
              </p>
            </>
          ) : (
            <ReportEmpty>Awaiting the verified launch sign-up sheet.</ReportEmpty>
          )}
        </ReportPanel>
      </ReportGroup>
      <ReportGroup title="Growth and acquisition">
        <ReportPanel
          title="Growth by month"
          description="Every joining month since the first record."
          definition="registered"
          section="business_months"
          notes={
            <p>
              An agency opens its staff in People, so the number of people can differ from the
              number of agencies.
            </p>
          }
        >
          <div className="report-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Month</th>
                  <th>Talent</th>
                  <th>Agencies</th>
                  <th>New accounts</th>
                  <th>Active users</th>
                </tr>
              </thead>
              <tbody>
                {d.months.map((r) => (
                  <tr key={r.month}>
                    <td>{monthLabel(r.month)}</td>
                    <td>
                      <Drill people={r.talent_people} label={`${monthLabel(r.month)} · new talent`}>
                        {r.talent}
                      </Drill>
                    </td>
                    <td>
                      <Drill
                        people={r.agency_people}
                        label={`${monthLabel(r.month)} · new agencies`}
                      >
                        {r.agencies}
                      </Drill>
                    </td>
                    <td>
                      <Drill people={r.people} label={`${monthLabel(r.month)} · new accounts`}>
                        {r.total}
                      </Drill>
                    </td>
                    <td>
                      {r.active === null ? (
                        "Not recorded"
                      ) : (
                        <Drill
                          people={r.active_people}
                          label={`${monthLabel(r.month)} · active users`}
                        >
                          {r.active}
                        </Drill>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ReportPanel>
        <ReportPanel
          title="Network effect"
          description="Connections between talent, agencies and trusted contacts."
          definition="north_star"
          section="business_network"
        >
          <MetricCards metrics={d.figures.network} group="Network effect" comparison={false} />
        </ReportPanel>
        <ReportPanel
          title="Acquisition cost by channel"
          description="Cost per registered account, from recorded monthly spend."
          definition="registered"
          section="business_acquisition"
          notes={<p>Reports Owners and Operations administrators can record monthly spend.</p>}
        >
          {d.acquisition.length === 0 ? (
            <ReportEmpty>No invitations or spend in this period.</ReportEmpty>
          ) : (
            <div className="report-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Channel</th>
                    <th>Registered</th>
                    <th>Spend in period</th>
                    <th>Cost per registration</th>
                  </tr>
                </thead>
                <tbody>
                  {d.acquisition.map((r) => (
                    <tr key={r.channel}>
                      <td>{channelLabel(r.channel)}</td>
                      <td>
                        <Drill people={r.people} label={`Registered · ${channelLabel(r.channel)}`}>
                          {r.registered}
                        </Drill>
                      </td>
                      <td>{r.spend === null ? "Not supplied" : rand(r.spend)}</td>
                      <td>{r.cost === null ? "Not available" : rand(r.cost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {canManageSpend && (
            <Button variant="outline" className="mt-3" onClick={() => setSpendOpen(true)}>
              <Plus />
              Add monthly spend
            </Button>
          )}
          {spendOpen && <SpendDialog data={d} open onOpenChange={setSpendOpen} />}
        </ReportPanel>
      </ReportGroup>
      <ReportGroup title="Product use and trust">
        <ReportPanel
          title="Feature adoption"
          description="Talent using documents and sharing at the selected cut-off."
          definition="onboarded"
          section="business_adoption"
        >
          <Bars rows={d.figures.adoption} group="Feature adoption" />
        </ReportPanel>
        <AiAdoptionPanel data={d} />
        <UpgradeSignalsPanel data={d} />
        <ReportPanel
          title="Trust and security"
          description="Terms acceptances and document validation, without private contents."
          definition="privacy"
          section="business_trust"
        >
          <MetricCards metrics={d.figures.trust} group="Trust and security" comparison={false} />
        </ReportPanel>
        <ReportPanel
          title="Data quality"
          description="What is excluded and why."
          definition="privacy"
          section="business_quality"
        >
          <ul className="report-quality">
            <li>Administrators and deleted profiles are excluded from usage figures.</li>
            <li>Test accounts are excluded from Business.</li>
            <li>{SIGN_IN_HISTORY_NOTE} Missing sign-ins never count as inactivity.</li>
            {d.figures.quality.map((f) => (
              <li key={f.label}>
                {f.label}:{" "}
                <Drill people={f.people} label={f.label}>
                  {f.value}
                </Drill>
                {f.label.startsWith("Billing") &&
                  " — left out of rand totals; original currencies remain in downloads."}
                {f.label.startsWith("People") && " — no date is invented."}
              </li>
            ))}
            {!d.offers.discount.sheet_imported && (
              <li>Founding Member status awaits the verified sign-up sheet.</li>
            )}
            <li>
              Free periods run from each account’s registration date; test accounts never take a
              place.
            </li>
            {!d.revenue.set && <li>Plan prices have not been supplied.</li>}
          </ul>
        </ReportPanel>
      </ReportGroup>
    </>
  );
}
