import {
  Drill,
  MetricCards,
  ReportEmpty,
  ReportPanel,
  type PanelProps,
} from "./reports-analytics-panels";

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
  const a = d.allowances,
    limits = a.limits.filter((l) => l.near.length > 0 || l.at.length > 0);
  return (
    <ReportPanel
      title="Plan allowances"
      description="Talent near or at a plan allowance in their current cycle."
      definition="plan_allowances"
      section="engagement_allowances"
      notes={
        <p>
          Near a limit is 80% or more of an allowance. Use is counted in each person’s own 30-day
          cycle today. Agency staff have no set allowance. Nothing is removed at a limit: only new
          shares, new AI requests and uploads over the allowance stop.
        </p>
      }
    >
      {a.talent === 0 ? (
        <ReportEmpty>No registered talent match these filters.</ReportEmpty>
      ) : (
        <>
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
          {limits.length === 0 ? (
            <ReportEmpty>Nobody is near or at a limit.</ReportEmpty>
          ) : (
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
                  {limits.map((l) => (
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
          )}
        </>
      )}
    </ReportPanel>
  );
}
/** Business: who reached a plan limit in the period, by plan. */
export function UpgradeSignalsPanel({ data: d }: PanelProps) {
  const s = d.allowances.signals;
  return (
    <ReportPanel
      title="Upgrade signals"
      description="People who reached a plan limit in the period."
      definition="plan_allowances"
      section="business_upgrade"
      notes={
        <p>
          A limit is counted once per person, allowance and cycle, when an allowance was used up or
          a new action was stopped. Plus is not on sale yet, so these are signals of demand, not
          upgrades.
        </p>
      }
    >
      {s.rows.length === 0 ? (
        <ReportEmpty>Nobody reached a plan limit in this period.</ReportEmpty>
      ) : (
        <>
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
              </tbody>
            </table>
          </div>
        </>
      )}
    </ReportPanel>
  );
}
