import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useConfirm } from "@/components/shared/use-confirm";
import { ReportDefinition } from "./report-definition";
import {
  clearLaunchSheet,
  getLaunchSheet,
  importLaunchSheet,
  previewLaunchSheet,
  reinstateLaunchDiscount,
  setLaunchMember,
} from "@/lib/reports-analytics.functions";
import { readSheetFile, type SheetRow } from "@/lib/launch-sheet";
import { discountLabel } from "@/lib/reports-offers-ai";
import { roleCan, type ReportRole } from "@/lib/reports-contract";
import { fmtDate } from "@/lib/display-dates";
import { friendlyError } from "@/lib/friendly-error";

const RESULT_LABEL = {
  matched: "Matched",
  not_eligible: "Matched but not eligible",
  not_found: "Not found",
};
type Preview = Awaited<ReturnType<typeof previewLaunchSheet>>;
type Ask =
  | { action: "remove" | "reinstate"; kind: string; id: string; name: string }
  | { action: "add" }
  | { action: "clear" };
const kindOf = (kind: string) => (kind === "agency" ? ("agency" as const) : ("talent" as const));

/** Launch admin: import the verified launch sign-up sheet and manage launch-event members. */
export function LaunchSheetPanel({ role }: { role: ReportRole }) {
  const qc = useQueryClient(),
    owner = roleCan(role, "manage_offers"),
    file = useRef<HTMLInputElement>(null),
    { confirm, dialog } = useConfirm();
  const loadFn = useServerFn(getLaunchSheet),
    previewFn = useServerFn(previewLaunchSheet),
    importFn = useServerFn(importLaunchSheet),
    clearFn = useServerFn(clearLaunchSheet),
    memberFn = useServerFn(setLaunchMember),
    reinstateFn = useServerFn(reinstateLaunchDiscount);
  const q = useQuery({ queryKey: ["admin", "launch-sheet"], queryFn: () => loadFn() });
  const [sheet, setSheet] = useState<{ name: string; rows: SheetRow[]; preview: Preview } | null>(
      null,
    ),
    [ask, setAsk] = useState<Ask | null>(null),
    [reason, setReason] = useState(""),
    [candidate, setCandidate] = useState("");
  const done = (message: string) => {
    void qc.invalidateQueries({ queryKey: ["admin"] });
    toast.success(message);
    setAsk(null);
    setReason("");
    setCandidate("");
  };
  const check = useMutation({
    mutationFn: async (chosen: File) => {
      const read = await readSheetFile(chosen);
      if (read.error) throw new Error(read.error);
      return {
        name: chosen.name,
        rows: read.rows,
        preview: await previewFn({ data: { rows: read.rows } }),
      };
    },
    onSuccess: setSheet,
    onError: (e) => toast.error(friendlyError(e, "The sheet could not be read.")),
  });
  const save = useMutation({
    mutationFn: (replace: boolean) => {
      if (!sheet) throw new Error("Choose a sheet first.");
      return importFn({ data: { fileName: sheet.name, rows: sheet.rows, replace } });
    },
    onSuccess: (counts) => {
      setSheet(null);
      done(
        `Sheet imported: ${counts.matched} launch-event ${counts.matched === 1 ? "member" : "members"}.`,
      );
    },
    onError: (e) => toast.error(friendlyError(e, "The sheet could not be imported.")),
  });
  const act = useMutation({
    mutationFn: async () => {
      if (!ask) return "";
      if (ask.action === "clear") {
        await clearFn({ data: { reason } });
        return "Sign-up sheet removed.";
      }
      if (ask.action === "add") {
        const chosen = q.data?.candidates.find((c) => `${c.kind}:${c.id}` === candidate);
        if (!chosen) throw new Error("Choose an account.");
        await memberFn({
          data: { kind: kindOf(chosen.kind), accountId: chosen.id, add: true, reason },
        });
        return "Launch-event member added.";
      }
      const target = { kind: kindOf(ask.kind), accountId: ask.id, reason };
      if (ask.action === "reinstate") {
        await reinstateFn({ data: target });
        return "Launch discount reinstated.";
      }
      await memberFn({ data: { ...target, add: false } });
      return "Launch-event member removed.";
    },
    onSuccess: done,
    onError: (e) => toast.error(friendlyError(e, "The change could not be saved.")),
  });
  const members = q.data?.members ?? [],
    sheetMembers = members.filter((m) => m.source === "sheet").length,
    current = q.data?.imports.find((i) => !i.cleared_at),
    count = (result: keyof typeof RESULT_LABEL) =>
      sheet?.preview.filter((r) => r.result === result).length ?? 0;
  async function confirmImport() {
    if (sheetMembers > 0) {
      const first = await confirm({
        title: "Replace the imported sign-up sheet?",
        body: `The ${sheetMembers} ${sheetMembers === 1 ? "member" : "members"} from the current sheet will be removed and logged, and replaced by the ${count("matched")} eligible ${count("matched") === 1 ? "match" : "matches"} in this sheet.`,
        confirmLabel: "Continue",
        destructive: true,
      });
      if (!first) return;
      const second = await confirm({
        title: "Confirm the replacement",
        body: "This cannot be undone from this screen. Members added one at a time are kept.",
        confirmLabel: "Replace the sheet",
        destructive: true,
      });
      if (!second) return;
      save.mutate(true);
      return;
    }
    const ok = await confirm({
      title: "Import this sign-up sheet?",
      body: `${count("matched")} eligible ${count("matched") === 1 ? "match becomes a launch-event member" : "matches become launch-event members"}. Rows that are not eligible or not found are left out.`,
      confirmLabel: "Import sheet",
    });
    if (ok) save.mutate(false);
  }
  const title =
    ask?.action === "clear"
      ? "Remove the imported sign-up sheet"
      : ask?.action === "add"
        ? "Add a launch-event member"
        : ask?.action === "reinstate"
          ? `Reinstate the launch discount for ${ask.name}`
          : ask
            ? `Remove ${ask.name} as a launch-event member`
            : "";
  return (
    <section className="report-card" aria-label="Launch sign-up sheet">
      <header className="report-section-head">
        <div>
          <h2>Launch sign-up sheet</h2>
          <p className="report-meta">
            The verified sheet decides who is a launch-event member: invited on the day after launch
            and registered within 48 hours. Every import and change is recorded in the audit log.
          </p>
        </div>
        <div className="report-head-actions">
          <ReportDefinition definition="launch_offers" />
          {owner && (
            <>
              <input
                ref={file}
                type="file"
                accept=".csv,.xlsx,.txt"
                className="sr-only"
                aria-label="Choose the launch sign-up sheet"
                onChange={(e) => {
                  const chosen = e.target.files?.[0];
                  if (chosen) check.mutate(chosen);
                  e.target.value = "";
                }}
              />
              <Button
                variant="outline"
                disabled={check.isPending}
                onClick={() => file.current?.click()}
              >
                <Upload />
                {check.isPending ? "Checking sheet…" : "Upload sheet"}
              </Button>
            </>
          )}
        </div>
      </header>
      {!owner && (
        <p className="report-meta">Only a Reports Owner can import the sheet or change members.</p>
      )}
      <p className="report-meta">
        {current
          ? `Current sheet: ${current.file_name}, imported ${fmtDate(current.imported_at)}.`
          : "No sign-up sheet has been imported yet. Upload a CSV or Excel file with a name and an email address per row."}
      </p>
      {sheet && (
        <div className="mt-4">
          <h3>Preview of {sheet.name}</h3>
          <p className="report-meta">
            {count("matched")} matched · {count("not_eligible")} matched but not eligible ·{" "}
            {count("not_found")} not found. Nothing is saved until you confirm.
          </p>
          <div className="report-table-scroll mt-2">
            <table>
              <thead>
                <tr>
                  <th>Row</th>
                  <th>Name on sheet</th>
                  <th>Email on sheet</th>
                  <th>Account</th>
                  <th>Result</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {sheet.preview.map((r) => (
                  <tr key={r.row}>
                    <td>{r.row}</td>
                    <td>{r.name || "Not given"}</td>
                    <td className="break-all">{r.email}</td>
                    <td>
                      {r.account_name
                        ? `${r.account_name} · ${r.account_kind === "agency" ? "Agency" : "Talent"}`
                        : "—"}
                    </td>
                    <td>{RESULT_LABEL[r.result]}</td>
                    <td>
                      {r.result === "matched"
                        ? "Invited on the day and registered within 48 hours"
                        : r.reason}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-2 mt-3">
            <Button disabled={save.isPending} onClick={() => void confirmImport()}>
              {save.isPending ? "Importing…" : "Confirm import"}
            </Button>
            <Button variant="outline" onClick={() => setSheet(null)}>
              Discard preview
            </Button>
          </div>
        </div>
      )}
      <h3 className="mt-5">Launch-event members</h3>
      <div className="report-table-scroll">
        <table>
          <thead>
            <tr>
              <th>Account</th>
              <th>Type</th>
              <th>Added</th>
              <th>How</th>
              <th>Discount status</th>
              <th>Keep-by date</th>
              {owner && <th>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id}>
                <td>{m.account_name}</td>
                <td>{m.account_kind === "agency" ? "Agency" : "Talent"}</td>
                <td>{fmtDate(m.added_at)}</td>
                <td>
                  {m.source === "sheet" ? "Sign-up sheet" : `Added by hand: ${m.reason ?? ""}`}
                </td>
                <td>{discountLabel(m.status)}</td>
                <td>{m.keep_by ? fmtDate(m.keep_by) : "—"}</td>
                {owner && (
                  <td>
                    <div className="flex flex-wrap gap-2">
                      {(m.status === "lost" || m.status === "for_review") && (
                        <Button
                          variant="outline"
                          onClick={() =>
                            setAsk({
                              action: "reinstate",
                              kind: m.account_kind,
                              id: m.account_id,
                              name: m.account_name,
                            })
                          }
                        >
                          Reinstate
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        onClick={() =>
                          setAsk({
                            action: "remove",
                            kind: m.account_kind,
                            id: m.account_id,
                            name: m.account_name,
                          })
                        }
                      >
                        Remove
                      </Button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {members.length === 0 && (
              <tr>
                <td colSpan={owner ? 7 : 6}>
                  {q.isPending
                    ? "Loading members…"
                    : q.isError
                      ? "Members could not be loaded."
                      : "There are no launch-event members yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {owner && (
        <div className="flex flex-wrap gap-2 mt-3">
          <Button variant="outline" onClick={() => setAsk({ action: "add" })}>
            <Plus />
            Add a member
          </Button>
          {(sheetMembers > 0 || !!current) && (
            <Button variant="outline" onClick={() => setAsk({ action: "clear" })}>
              Remove imported sheet
            </Button>
          )}
        </div>
      )}
      <Dialog open={!!ask} onOpenChange={(open) => !open && setAsk(null)}>
        <DialogContent>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {ask?.action === "clear"
              ? `The imported sheet and its ${sheetMembers} ${sheetMembers === 1 ? "member" : "members"} are removed and logged. Members added by hand are kept.`
              : "A written reason is required and is recorded in the audit log."}
          </DialogDescription>
          {ask?.action === "add" && (
            <label className="grid gap-1 text-sm">
              Account
              <select
                className="min-h-11 rounded-md border border-input bg-background px-3"
                value={candidate}
                onChange={(e) => setCandidate(e.target.value)}
              >
                <option value="">Choose an account</option>
                {q.data?.candidates.map((c) => (
                  <option key={`${c.kind}:${c.id}`} value={`${c.kind}:${c.id}`}>
                    {c.name} · {c.kind === "agency" ? "Agency" : "Talent"}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="grid gap-1 text-sm">
            Reason
            <textarea
              className="min-h-24 rounded-md border border-input bg-background p-3"
              value={reason}
              maxLength={500}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => setAsk(null)}>
              Cancel
            </Button>
            <Button
              disabled={
                act.isPending || reason.trim().length < 3 || (ask?.action === "add" && !candidate)
              }
              onClick={() => act.mutate()}
            >
              {act.isPending ? "Saving…" : "Save"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      {dialog}
    </section>
  );
}
