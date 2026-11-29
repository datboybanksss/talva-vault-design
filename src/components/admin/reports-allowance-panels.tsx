import { Drill, MetricCards, ReportPanel, type PanelProps } from "./reports-analytics-panels";

const count = (people: string[], label: string) =>
  people.length ? (
    <Drill people={people} label={label}>
      {people.length}
    </Drill>
  ) : (
    0
  );
/** Engagement: who is near or at each plan allowance, and what was used this cycle. */
export function PlanAllowancesPanel({ data: d }: PanelProps) {
  const a = d.allowances;
  return (
    <ReportPanel
      title="Plan allowances"
      description="Talent near (80% or more) or at each plan allowance in their current 30-day cycle."
      definition="plan_allowances"
      section="engagement_allowances"
    >
      <MetricCards metrics={a.metrics} group="Plan allowances" comparison={false} />
      <h3 className="mt-5">By plan</h3>
      <div className="report-table-scroll">
        <table>
          <thead>
            <tr>
              <th>Plan</th>
              <th>Talent</th>
              <th>Plus during free period</th>
              <th>Near a limit</th>
              <th>At a limit</th>
              <th>Personal shares used</th>
              <th>AI documents used</th>
              <th>Fair-use flags</th>
            </tr>
          </thead>
          <tbody>
            {a.plans.map((p) => (
              <tr key={p.plan}>
                <td>{p.label}</td>
                <td>{count(p.people, `${p.label} plan`)}</td>
                <td>
                  {p.plan === "plus"
                    ? count(p.launch_plus, "Plus during the free period")
                    : "Not applicable"}
                </td>
                <td>{count(p.near, `${p.label} · near a limit`)}</td>
                <td>{count(p.at, `${p.label} · at a limit`)}</td>
                <td>
                  {p.shares_people.length ? (
                    <Drill people={p.shares_people} label={`${p.label} · personal shares`}>
                      {p.shares}
                    </Drill>
                  ) : (
                    0
                  )}
                </td>
                <td>
                  {p.ai_people.length ? (
                    <Drill people={p.ai_people} label={`${p.label} · AI documents`}>
                      {p.ai}
                    </Drill>
                  ) : (
                    0
                  )}
                </td>
                <td>{count(p.flagged, `${p.label} · fair-use flags`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3 className="mt-5">By allowance</h3>
      <div className="report-table-scroll">
        <table>
          <thead>
            <tr>
              <th>Plan</th>
              <th>Allowance</th>
              <th>Near limit</th>
              <th>At limit</th>
            </tr>
          </thead>
          <tbody>
            {a.limits.map((l) => (
              <tr key={`${l.plan}-${l.allowance}`}>
                <td>{l.plan_label}</td>
                <td>{l.label}</td>
                <td>{count(l.near, `${l.plan_label} · ${l.label} · near limit`)}</td>
                <td>{count(l.at, `${l.plan_label} · ${l.label} · at limit`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="report-meta mt-3">
        {a.talent === 0 ? "No registered talent match these filters. " : ""}
        Use is counted in each person’s own cycle today. Agency staff have no set allowance. Nothing
        is removed at a limit: only new shares, new AI requests and uploads over the allowance stop.
      </p>
    </ReportPanel>
  );
}
/** Business: who reached a plan limit in the period, by plan. */
export function UpgradeSignalsPanel({ data: d }: PanelProps) {
  const s = d.allowances.signals;
  return (
    <ReportPanel
      title="Upgrade signals"
      description="People who used up an allowance, or had a new action stopped, in the period."
      definition="plan_allowances"
      section="business_upgrade"
    >
      <MetricCards metrics={s.metrics} group="Upgrade signals" comparison={false} />
      <div className="report-table-scroll mt-4">
        <table>
          <thead>
            <tr>
              <th>Plan at the time</th>
              <th>Limit reached</th>
              <th>People</th>
              <th>Times</th>
            </tr>
          </thead>
          <tbody>
            {s.rows.map((r) => (
              <tr key={`${r.plan}-${r.limit}`}>
                <td>{r.plan_label}</td>
                <td>{r.limit}</td>
                <td>{count(r.people, `${r.plan_label} · reached ${r.limit.toLowerCase()}`)}</td>
                <td>{r.times}</td>
              </tr>
            ))}
            {s.rows.length === 0 && (
              <tr>
                <td colSpan={4}>Nobody reached a plan limit in this period.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="report-meta mt-3">
        A limit is counted once per person, allowance and cycle. Plus is not on sale yet, so these
        are signals of demand, not upgrades.
      </p>
    </ReportPanel>
  );
}
