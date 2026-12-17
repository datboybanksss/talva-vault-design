import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  cancelPlanAllowances,
  getPlanSettings,
  schedulePlanAllowances,
  setPlusPlan,
} from "@/lib/plan-allowances.functions";
import {
  PLAN_KEYS,
  PlanAllowances,
  planLabel,
  type PlanAllowancesType,
  type PlanValuesType,
} from "@/lib/plan-allowances";
import { fmtDate } from "@/lib/display-dates";
import { friendlyError } from "@/lib/friendly-error";
import { useConfirm } from "@/components/shared/use-confirm";
import { ReportDefinition } from "./report-definition";

type NumberKey =
  | "storage_mb"
  | "storage_flag_mb"
  | "max_file_mb"
  | "personal_shares"
  | "ai_documents"
  | "quotes_sent"
  | "invoices_sent";
/** Each allowance row: its label, the unit typed on screen and how many stored units that is. */
const ROWS: { key: NumberKey; label: string; unit: string; per: number; empty: string }[] = [
  { key: "storage_mb", label: "Storage", unit: "GB", per: 1024, empty: "Unlimited" },
  { key: "storage_flag_mb", label: "Fair-use flag above", unit: "GB", per: 1024, empty: "No flag" },
  { key: "max_file_mb", label: "Largest document", unit: "MB", per: 1, empty: "Not set" },
  {
    key: "personal_shares",
    label: "Personal shares per cycle",
    unit: "",
    per: 1,
    empty: "Unlimited",
  },
  {
    key: "ai_documents",
    label: "AI-organised documents per cycle",
    unit: "",
    per: 1,
    empty: "Unlimited",
  },
  { key: "quotes_sent", label: "Quotes sent per cycle", unit: "", per: 1, empty: "Unlimited" },
  { key: "invoices_sent", label: "Invoices sent per cycle", unit: "", per: 1, empty: "Unlimited" },
];
const BRANDING_LABEL = "Logo and brand colour on quotes and invoices";
const shown = (v: PlanValuesType, r: (typeof ROWS)[number]) => {
  const n = v[r.key];
  if (n === null || n === undefined) return r.empty;
  if (n === 0 && r.key === "ai_documents") return "None";
  const text = `${Math.round((n / r.per) * 10) / 10}${r.unit ? ` ${r.unit}` : ""}`;
  return r.key === "ai_documents" && v.ai_fair_use ? `${text} (fair use: flag, never block)` : text;
};
/** The earliest date a change may apply: one calendar month after today. */
function earliest(today: string) {
  const [y = 0, m = 1, d = 1] = today.split("-").map(Number);
  const date = new Date(Date.UTC(y, m, d));
  if (date.getUTCDate() !== d) date.setUTCDate(0);
  return date.toISOString().slice(0, 10);
}
type Form = Record<(typeof PLAN_KEYS)[number], Record<NumberKey, string> & { branding: boolean }>;
const toForm = (a: PlanAllowancesType): Form => {
  const plan = (v: PlanValuesType) =>
    Object.fromEntries(
      ROWS.map((r) => [
        r.key,
        v[r.key] == null ? "" : String(Math.round(((v[r.key] ?? 0) / r.per) * 10) / 10),
      ]),
    ) as Record<NumberKey, string>;
  const both = (v: PlanValuesType) => ({ ...plan(v), branding: v.billing_branding === true });
  return { free: both(a.free), linked: both(a.linked), plus: both(a.plus) };
};
function fromForm(form: Form, base: PlanAllowancesType) {
  const plan = (key: (typeof PLAN_KEYS)[number]) => ({
    ...base[key],
    ...Object.fromEntries(
      ROWS.map((r) => {
        const raw = form[key][r.key].trim().replace(",", ".");
        return [r.key, raw === "" ? null : Math.round(Number(raw) * r.per)];
      }),
    ),
    billing_branding: form[key].branding,
  });
  return PlanAllowances.safeParse({
    cycle_days: base.cycle_days,
    free: plan("free"),
    linked: plan("linked"),
    plus: plan("plus"),
  });
}

/** Launch admin → Plan settings: allowances per plan, dated changes and Plus set by hand. */
export function PlanSettings() {
  const qc = useQueryClient(),
    { confirm, dialog } = useConfirm();
  const loadFn = useServerFn(getPlanSettings),
    scheduleFn = useServerFn(schedulePlanAllowances),
    cancelFn = useServerFn(cancelPlanAllowances),
    plusFn = useServerFn(setPlusPlan);
  const q = useQuery({ queryKey: ["admin", "plan-settings"], queryFn: () => loadFn() });
  const [form, setForm] = useState<Form | null>(null),
    [date, setDate] = useState(""),
    [note, setNote] = useState(""),
    [who, setWho] = useState(""),
    [reason, setReason] = useState("");
  const done = (text: string) => {
    void qc.invalidateQueries({ queryKey: ["admin"] });
    toast.success(text);
  };
  const d = q.data,
    min = d ? earliest(d.today) : "",
    parsed = form && d?.current ? fromForm(form, d.current.allowances) : null;
  const schedule = useMutation({
    mutationFn: () => {
      if (!parsed?.success)
        throw new Error("Check the values: whole numbers, or empty for unlimited.");
      return scheduleFn({
        data: { allowances: parsed.data, effective_from: date, ...(note.trim() ? { note } : {}) },
      });
    },
    onSuccess: () => {
      setForm(null);
      setDate("");
      setNote("");
      done("Change saved. It applies from the date you chose, not before.");
    },
    onError: (e) => toast.error(friendlyError(e, "The change could not be saved.")),
  });
  const cancel = useMutation({
    mutationFn: (id: string) => cancelFn({ data: { id } }),
    onSuccess: () => done("Scheduled change cancelled."),
    onError: (e) => toast.error(friendlyError(e, "The change could not be cancelled.")),
  });
  const plus = useMutation({
    mutationFn: (v: { user_id: string; on: boolean; reason: string }) => plusFn({ data: v }),
    onSuccess: (_r, v) => {
      setWho("");
      setReason("");
      done(v.on ? "Plus set for this talent." : "Plus ended for this talent.");
    },
    onError: (e) => toast.error(friendlyError(e, "The plan could not be changed.")),
  });
  const picked = d?.talent.find((t) => t.user_id === who) ?? null,
    hasPlus = !!d?.plus.some((g) => g.user_id === who && !g.ends_at);
  return (
    <section className="report-card" aria-label="Plan settings">
      <header className="report-section-head">
        <div>
          <h2>Plan settings</h2>
          <p className="report-meta">
            The allowances each talent plan gives in a 30-day cycle. Agency staff have no set
            allowance (fair use).
          </p>
        </div>
        <div className="report-head-actions">
          <ReportDefinition definition="plan_allowances" />
        </div>
      </header>
      {q.isPending && (
        <p role="status" className="report-meta">
          Loading plan settings…
        </p>
      )}
      {q.isError && (
        <div className="flex flex-wrap gap-3 items-center">
          <p className="report-meta">Plan settings could not be loaded.</p>
          <Button variant="outline" onClick={() => void q.refetch()}>
            Retry
          </Button>
        </div>
      )}
      {d?.current && (
        <>
          <p className="report-meta">In force since {fmtDate(d.current.effective_from)}.</p>
          <div className="report-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Allowance</th>
                  {PLAN_KEYS.map((p) => (
                    <th key={p}>{planLabel(p)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ROWS.map((r) => (
                  <tr key={r.key}>
                    <td>{r.label}</td>
                    {PLAN_KEYS.map((p) => (
                      <td key={p}>
                        {form ? (
                          <input
                            className="plan-settings-input"
                            inputMode="decimal"
                            aria-label={`${r.label} for ${planLabel(p)}${r.unit ? ` in ${r.unit}` : ""}`}
                            placeholder={r.empty}
                            value={form[p][r.key]}
                            onChange={(e) =>
                              setForm({ ...form, [p]: { ...form[p], [r.key]: e.target.value } })
                            }
                          />
                        ) : (
                          shown(d.current!.allowances[p], r)
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <td>{BRANDING_LABEL}</td>
                  {PLAN_KEYS.map((p) => (
                    <td key={p}>
                      {form ? (
                        <label className="plan-settings-check">
                          <input
                            type="checkbox"
                            aria-label={`${BRANDING_LABEL} for ${planLabel(p)}`}
                            checked={form[p].branding}
                            onChange={(e) =>
                              setForm({ ...form, [p]: { ...form[p], branding: e.target.checked } })
                            }
                          />
                          Included
                        </label>
                      ) : d.current!.allowances[p].billing_branding ? (
                        "Included"
                      ) : (
                        "Not included"
                      )}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
          {d.can_edit ? (
            form ? (
              <div className="plan-settings-form">
                <p className="report-meta">
                  Storage is in GB and the largest document in MB. Leave a value empty for
                  unlimited. Customers must be told one calendar month before a change applies, so
                  the earliest date is {fmtDate(min)}.
                </p>
                <label>
                  Applies from
                  <input
                    type="date"
                    min={min}
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </label>
                <label>
                  Note for the record (optional)
                  <input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
                </label>
                <div className="flex flex-wrap gap-2">
                  <Button
                    disabled={!parsed?.success || !date || date < min || schedule.isPending}
                    onClick={() => schedule.mutate()}
                  >
                    {schedule.isPending ? "Saving…" : "Schedule change"}
                  </Button>
                  <Button variant="outline" onClick={() => setForm(null)}>
                    Discard
                  </Button>
                </div>
                {parsed && !parsed.success && (
                  <p className="report-meta">
                    Check the values: whole numbers, with the largest document between 1 and 150 MB.
                  </p>
                )}
              </div>
            ) : (
              <Button
                variant="outline"
                className="mt-3"
                onClick={() => setForm(toForm(d.current!.allowances))}
              >
                Change allowances
              </Button>
            )
          ) : (
            <p className="report-meta mt-3">Only a Reports Owner can change plan settings.</p>
          )}
          <h3 className="mt-5">Scheduled changes</h3>
          {d.scheduled.length === 0 ? (
            <p className="report-meta">No changes are scheduled.</p>
          ) : (
            <div className="report-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Applies from</th>
                    <th>What changes</th>
                    <th>Note</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {d.scheduled.map((v) => {
                    const changes = PLAN_KEYS.flatMap((p) =>
                      ROWS.filter(
                        (r) => v.allowances[p][r.key] !== d.current!.allowances[p][r.key],
                      ).map(
                        (r) =>
                          `${planLabel(p)} · ${r.label}: ${shown(d.current!.allowances[p], r)} → ${shown(v.allowances[p], r)}`,
                      ),
                    );
                    return (
                      <tr key={v.id}>
                        <td>{fmtDate(v.effective_from)}</td>
                        <td>{changes.join("; ") || "No difference from today"}</td>
                        <td>{v.note || "None"}</td>
                        <td>
                          {d.can_edit ? (
                            <Button
                              variant="outline"
                              disabled={cancel.isPending}
                              onClick={async () => {
                                if (
                                  await confirm({
                                    title: "Cancel this scheduled change?",
                                    body: `The allowances will stay as they are on ${fmtDate(v.effective_from)}.`,
                                    confirmLabel: "Cancel change",
                                  })
                                )
                                  cancel.mutate(v.id);
                              }}
                            >
                              Cancel
                            </Button>
                          ) : (
                            "None"
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <h3 className="mt-5">Plus set by hand</h3>
          <p className="report-meta">
            Billing is not live, so Plus (R149) can only be set here. People in a launch free period
            are on Plus automatically until it ends.
          </p>
          {d.plus.filter((g) => !g.ends_at).length > 0 && (
            <ul className="plan-settings-list">
              {d.plus
                .filter((g) => !g.ends_at)
                .map((g) => (
                  <li key={g.id}>
                    {g.name} · since {fmtDate(g.starts_at)} · {g.reason}
                  </li>
                ))}
            </ul>
          )}
          {d.can_edit && (
            <div className="plan-settings-form">
              <label>
                Talent
                <select value={who} onChange={(e) => setWho(e.target.value)}>
                  <option value="">Choose a talent</option>
                  {d.talent.map((t) => (
                    <option key={t.user_id} value={t.user_id}>
                      {t.name}
                      {t.is_test ? " (Test)" : ""} · {planLabel(t.plan)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Reason
                <input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
              </label>
              <div>
                <Button
                  variant="outline"
                  disabled={!picked || reason.trim().length < 3 || plus.isPending}
                  onClick={() => plus.mutate({ user_id: who, on: !hasPlus, reason: reason.trim() })}
                >
                  {hasPlus ? "End Plus" : "Set Plus"}
                </Button>
              </div>
            </div>
          )}
        </>
      )}
      {dialog}
    </section>
  );
}
