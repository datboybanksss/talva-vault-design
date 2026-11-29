import { useMyPlan } from "@/hooks/use-my-plan";
import {
  allowanceMeters,
  pausedNotice,
  planSummary,
  sizeLabel,
  UPGRADE_NOTE,
} from "@/lib/plan-allowances";
import { fmtDate } from "@/lib/display-dates";
import { Gauge } from "lucide-react";
import { SectionHeader } from "@/components/account/section-header";

/** Talent Settings: the plan, the 30-day cycle and how much of each allowance is used. */
export function PlanAllowanceCard() {
  const q = useMyPlan(),
    row = q.data?.plan ?? null;
  return (
    <div className="tvp-card" aria-label="Plan and allowances">
      <SectionHeader
        icon={<Gauge className="h-4 w-4" />}
        tone="teal"
        title="Plan and allowances"
        subtitle="Your plan, your 30-day cycle and how much of each allowance is used."
      />
      {q.isPending && <p className="tvp-muted">Loading your plan…</p>}
      {q.isError && (
        <p className="tvp-muted">
          Your plan could not be loaded.{" "}
          <button type="button" className="tvp-link" onClick={() => void q.refetch()}>
            Try again
          </button>
        </p>
      )}
      {q.isSuccess && !row && <p className="tvp-muted">No plan is recorded for this account.</p>}
      {row && (
        <>
          <p className="tvp-plan-line">
            <strong>{planSummary(row)}</strong>
          </p>
          <p className="tvp-muted">
            Allowances run in 30-day cycles from the day you registered. This cycle started on{" "}
            {fmtDate(row.cycle_start)} and everything resets together on {fmtDate(row.cycle_end)}.
            The largest single document is {sizeLabel(row.max_file ?? 0)}.
          </p>
          {row.left_agency_on && (
            <p className="tvp-muted">
              Your link with your agency ended on {fmtDate(row.left_agency_on)}.
              {row.moved_to_free_on
                ? ` Your account moved to the Free plan on ${fmtDate(row.moved_to_free_on)}.`
                : ""}{" "}
              You keep everything in your Private Vault, and can still view what that agency shared
              with you.
            </p>
          )}
          {row.uploads_paused && (
            <p className="tvp-plan-paused" role="status">
              {pausedNotice(row)}
            </p>
          )}
          <ul className="tvp-plan-meters">
            {allowanceMeters(row).map((m) => (
              <li key={m.key} data-state={m.state}>
                <div className="tvp-plan-meter-head">
                  <span>{m.label}</span>
                  <span>{m.text}</span>
                </div>
                {m.percent !== null && (
                  <div
                    className="tvp-plan-meter"
                    role="progressbar"
                    aria-label={m.label}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={m.percent}
                  >
                    <span style={{ width: `${m.percent}%` }} />
                  </div>
                )}
              </li>
            ))}
          </ul>
          <p className="tvp-muted">
            Sharing with your agency and answering its requests never count. Nothing you already
            have is removed when an allowance is used up.
            {row.plan !== "plus" ? ` Plus gives you more. ${UPGRADE_NOTE}` : ""}
          </p>
        </>
      )}
    </div>
  );
}
