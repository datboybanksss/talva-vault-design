import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Download, FileSpreadsheet, ListChecks, Send, Upload, UserRound } from "lucide-react";
import { useConfirm } from "@/components/shared/use-confirm";
import {
  BULK_COLUMNS,
  BULK_OUTCOME_LABEL,
  BULK_OUTCOMES,
  BULK_RESULTS,
  BULK_ROW_LIMIT,
  bulkCounts,
  bulkCreateCount,
  bulkFullName,
  bulkOutcomeCounts,
  bulkPreviewCsv,
  bulkResultLabel,
  bulkResultsCsv,
  bulkTemplateCsv,
  bulkTemplateName,
  readBulkFile,
  type BulkKind,
  type BulkOutcome,
  type BulkPortal,
  type BulkResult,
  type BulkRow,
  type CheckedRow,
} from "@/lib/bulk-invite";
import {
  checkBulkInvite,
  createBulkInvite,
  getBulkInviteBatch,
  listBulkInviteBatches,
  sendBulkInviteChunk,
  sendReadyBulkAgencyDrafts,
} from "@/lib/bulk-invite.functions";
import { downloadCsv } from "@/lib/billing-reports";
import { agencyInviteAsksForDocuments } from "@/lib/agency-invite-slots";
import { fmtDate } from "@/lib/display-dates";
import { friendlyError } from "@/lib/friendly-error";

export type InviteMode = "one" | "bulk";

/** "Invite one" or "Upload a list": the second choice of every Invite flow. */
export function InviteModeChoice({
  value,
  onChange,
}: {
  value: InviteMode;
  onChange: (mode: InviteMode) => void;
}) {
  const options = [
    {
      value: "one" as const,
      label: "Invite one",
      hint: "Fill in the details for one invitation.",
      icon: UserRound,
    },
    {
      value: "bulk" as const,
      label: "Upload a list",
      hint: "Check a CSV or Excel file, then invite everyone who is ready.",
      icon: FileSpreadsheet,
    },
  ];
  return (
    <fieldset className="tvp-invite-type" data-tour="invite-mode">
      <legend className="tvp-invite-type-legend">How many are you inviting?</legend>
      <div className="tvp-invite-type-options" role="radiogroup">
        {options.map((o) => (
          <label
            key={o.value}
            className={`tvp-invite-type-card${value === o.value ? " is-checked" : ""}`}
          >
            <input
              type="radio"
              name="invite-mode"
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            <o.icon className="h-5 w-5" aria-hidden="true" />
            <span>
              <strong>{o.label}</strong>
              <span className="tvp-small">{o.hint}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const RESULT_TONE: Record<BulkResult, string> = {
  ready: "tvp-green",
  test: "tvp-purple",
  missing: "tvp-amber",
  invalid: "tvp-amber",
  duplicate: "tvp-grey",
  invited: "tvp-grey",
  account: "tvp-grey",
  linked: "tvp-grey",
};
const OUTCOME_TONE: Record<BulkOutcome, string> = {
  sent: "tvp-green",
  documents_needed: "tvp-amber",
  pending: "tvp-blue",
  skipped: "tvp-grey",
  failed: "tvp-red",
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function Counts({ entries }: { entries: Array<{ label: string; count: number; tone: string }> }) {
  return (
    <ul className="tvp-bulk-counts" aria-label="Counts">
      {entries
        .filter((e) => e.count > 0)
        .map((e) => (
          <li key={e.label}>
            <span className={`tvp-status ${e.tone}`}>{e.label}</span>
            <strong>{e.count}</strong>
          </li>
        ))}
    </ul>
  );
}

type Extra = {
  expiry_days?: number;
  folder_mode?: "standard" | "custom";
  folder_selection?: Array<{ name: string; sort_order: number }>;
};

/**
 * Bulk invite: check the list (nothing saved), confirm once, then the results. Used by the Admin
 * and Agency Invite flows; the server repeats every check.
 */
export function BulkInvitePanel({
  portal,
  kind,
  batchId,
  onBatch,
  extra,
}: {
  portal: BulkPortal;
  kind: BulkKind;
  batchId?: string;
  onBatch: (id?: string) => void;
  extra?: Extra;
}) {
  const { confirm, dialog } = useConfirm();
  const qc = useQueryClient();
  const checkFn = useServerFn(checkBulkInvite);
  const createFn = useServerFn(createBulkInvite);
  const chunkFn = useServerFn(sendBulkInviteChunk);
  const listFn = useServerFn(listBulkInviteBatches);
  const input = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<BulkRow[]>([]);
  const [checked, setChecked] = useState<CheckedRow[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const noun = kind === "agency" ? "agency" : "talent";
  // Agency rows become drafts only while AGENCY_INVITE_SLOTS asks for documents.
  const drafts = kind === "agency" && agencyInviteAsksForDocuments();
  const scope = { portal, kind };

  const recent = useQuery({
    queryKey: ["bulk-invite", "recent", portal, kind],
    queryFn: () => listFn({ data: scope }),
    enabled: !batchId,
  });

  const checkM = useMutation({
    mutationFn: async (file: File) => {
      const read = await readBulkFile(kind, file);
      if (read.error) throw new Error(read.error);
      const res = await checkFn({ data: { ...scope, file_name: file.name, rows: read.rows } });
      return { file: file.name, rows: read.rows, checked: res.rows };
    },
    onMutate: () => setProblem(null),
    onSuccess: (res) => {
      setFileName(res.file);
      setRows(res.rows);
      setChecked(res.checked);
    },
    onError: (e) => {
      setChecked(null);
      setProblem(friendlyError(e, "We couldn't read that file. Please try again."));
    },
  });

  const sendAll = async (id: string, total: number) => {
    let remaining = total;
    setProgress({ done: 0, total });
    // Small groups with a pause between them, so sending stays inside the email rate limits.
    while (remaining > 0) {
      const res = await chunkFn({ data: { batch_id: id } });
      if (res.remaining >= remaining) break;
      remaining = res.remaining;
      setProgress({ done: total - remaining, total });
      if (remaining > 0) await wait(1200);
    }
    setProgress(null);
    await qc.invalidateQueries();
  };

  const createM = useMutation({
    mutationFn: async () => {
      const res = await createFn({ data: { ...scope, file_name: fileName, rows, ...extra } });
      return res.batch_id;
    },
    onSuccess: async (id) => {
      const total = checked ? bulkCreateCount(checked) : 0;
      onBatch(id);
      try {
        // Everything that needs no documents is sent now; a draft that does waits for them.
        await sendAll(id, total);
      } catch (e) {
        setProgress(null);
        toast.error(friendlyError(e, "Sending stopped. You can continue from the results."));
      }
    },
    onError: (e) => toast.error(friendlyError(e, "We couldn't create the invitations.")),
  });

  const columns = BULK_COLUMNS[kind].map((c) => c.label);

  if (batchId)
    return (
      <>
        {dialog}
        <BatchResults
          batchId={batchId}
          progress={progress}
          onContinue={(id, waiting) =>
            void sendAll(id, waiting).catch((e) => {
              setProgress(null);
              toast.error(friendlyError(e, "Sending stopped. Please try again."));
            })
          }
          onNew={() => {
            setChecked(null);
            setRows([]);
            onBatch(undefined);
          }}
        />
      </>
    );

  const counts = checked ? bulkCounts(checked) : null;
  const willCreate = checked ? bulkCreateCount(checked) : 0;
  const skipped = checked ? checked.length - willCreate : 0;

  return (
    <div className="tvp-bulk" data-tour="bulk-invite">
      {dialog}
      <h2 className="tvp-h2">Upload a list</h2>
      <p className="tvp-muted tvp-bulk-lead">
        A CSV or Excel (.xlsx) file with up to {BULK_ROW_LIMIT[kind]} rows and these headings:{" "}
        {columns.join(", ")}. The list is checked first and nothing is saved until you confirm.
      </p>
      <div className="tvp-bulk-actions">
        <button
          type="button"
          className="tvp-primary"
          disabled={checkM.isPending || createM.isPending}
          onClick={() => input.current?.click()}
        >
          <Upload className="h-4 w-4" aria-hidden />
          {checkM.isPending ? "Checking…" : checked ? "Choose a different file" : "Choose file"}
        </button>
        <input
          ref={input}
          type="file"
          accept=".csv,.xlsx"
          hidden
          aria-label={`${noun} list file`}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) checkM.mutate(f);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          className="tvp-secondary"
          onClick={() => downloadCsv(bulkTemplateName(kind), bulkTemplateCsv(kind))}
        >
          <Download className="h-4 w-4" aria-hidden />
          Download template
        </button>
      </div>
      {problem && (
        <p role="alert" className="tvp-bulk-problem">
          {problem}
        </p>
      )}

      {checked && counts && (
        <section aria-label="Check results" className="tvp-bulk-section">
          <h3 className="tvp-h3">
            {fileName} · {plural(checked.length, "row")}
          </h3>
          <Counts
            entries={BULK_RESULTS.map((r) => ({
              label: bulkResultLabel(kind, r),
              count: counts[r],
              tone: RESULT_TONE[r],
            }))}
          />
          <ul className="tvp-bulk-rows">
            {checked.map((r) => (
              <li key={r.row_no}>
                <span className="tvp-bulk-rowno">Row {r.row_no}</span>
                <span className="tvp-bulk-who">
                  <strong>{kind === "agency" ? r.agency_name : bulkFullName(r) || "—"}</strong>
                  <span>
                    {[
                      r.email,
                      kind === "agency" ? r.business_type : "",
                      kind === "agency" ? bulkFullName(r) : "",
                    ]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </span>
                </span>
                <span className="tvp-bulk-result">
                  <span className={`tvp-status ${RESULT_TONE[r.result]}`}>
                    {bulkResultLabel(kind, r.result)}
                  </span>
                  {r.reason && <span className="tvp-small">{r.reason}</span>}
                </span>
              </li>
            ))}
          </ul>
          <div className="tvp-footer-actions">
            <button
              type="button"
              className="tvp-secondary"
              onClick={() =>
                downloadCsv(`talvault-${noun}-list-check.csv`, bulkPreviewCsv(kind, checked))
              }
            >
              <Download className="h-4 w-4" aria-hidden />
              Download preview
            </button>
            <button
              type="button"
              className="tvp-primary"
              disabled={willCreate === 0 || createM.isPending}
              onClick={async () => {
                const ok = await confirm({
                  title: drafts
                    ? `Create ${plural(willCreate, "agency draft")}?`
                    : `Send ${plural(willCreate, "invitation")}?`,
                  body: (
                    <>
                      <p>
                        {drafts
                          ? "Each agency is saved as a draft invitation. A draft is sent once its documents are uploaded."
                          : kind === "agency"
                            ? "Each agency receives the same invitation email as a single invite. No documents are asked for."
                            : portal === "agency"
                              ? "If a person is on TalVault they'll receive a request to connect; otherwise they'll receive an invitation."
                              : "Each person receives the same invitation email as a single invite."}
                      </p>
                      <p>
                        {plural(willCreate, "row")} will be created
                        {skipped ? ` and ${plural(skipped, "row")} skipped` : ""}.
                      </p>
                    </>
                  ),
                  confirmLabel: drafts ? "Create drafts" : "Send invitations",
                });
                if (ok) createM.mutate();
              }}
            >
              <Send className="h-4 w-4" aria-hidden />
              {createM.isPending
                ? "Creating…"
                : drafts
                  ? `Create ${plural(willCreate, "draft")}`
                  : `Send ${plural(willCreate, "invitation")}`}
            </button>
          </div>
          {willCreate === 0 && (
            <p className="tvp-muted tvp-bulk-hint">No row in this list is ready to invite.</p>
          )}
        </section>
      )}

      {!checked && (recent.data?.length ?? 0) > 0 && (
        <section aria-label="Recent lists" className="tvp-bulk-section">
          <h3 className="tvp-h3">Recent lists</h3>
          <ul className="tvp-bulk-recent">
            {recent.data?.map((b) => (
              <li key={b.id}>
                <button type="button" className="tvp-link" onClick={() => onBatch(b.id)}>
                  <ListChecks className="h-4 w-4" aria-hidden />
                  {b.file_name}
                </button>
                <span className="tvp-small">{fmtDate(b.created_at)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function BatchResults({
  batchId,
  progress,
  onContinue,
  onNew,
}: {
  batchId: string;
  progress: { done: number; total: number } | null;
  onContinue: (id: string, waiting: number) => void;
  onNew: () => void;
}) {
  const qc = useQueryClient();
  const getFn = useServerFn(getBulkInviteBatch);
  const readyFn = useServerFn(sendReadyBulkAgencyDrafts);
  const key = ["bulk-invite", "batch", batchId];
  const q = useQuery({ queryKey: key, queryFn: () => getFn({ data: { batch_id: batchId } }) });
  const [note, setNote] = useState<string | null>(null);
  const readyM = useMutation({
    mutationFn: async () => {
      let sent = 0;
      const failed: Array<{ name: string; reason: string }> = [];
      // Small groups, as for a talent list; a draft that fails stays a draft, so stop on no progress.
      for (let i = 0; i < 40; i += 1) {
        const res = await readyFn({ data: { batch_id: batchId } });
        sent += res.sent;
        failed.push(...res.failed);
        if (!res.more || res.sent + res.failed.length === 0 || res.failed.length) break;
        await wait(1200);
      }
      return { sent, failed };
    },
    onSuccess: async (res) => {
      await qc.invalidateQueries();
      setNote(
        [
          res.sent ? `${plural(res.sent, "invitation")} sent.` : "",
          ...res.failed.map((f) => `${f.name}: ${f.reason}`),
        ]
          .filter(Boolean)
          .join(" ") || "No draft was ready to send.",
      );
    },
    onError: (e) => toast.error(friendlyError(e, "We couldn't send the ready drafts.")),
  });

  if (q.isLoading) return <p className="tvp-muted">Loading this list…</p>;
  if (q.isError || !q.data)
    return (
      <div className="tvp-bulk">
        <p role="alert" className="tvp-bulk-problem">
          {friendlyError(q.error, "This list could not be found.")}
        </p>
        <button type="button" className="tvp-secondary" onClick={onNew}>
          Upload a list
        </button>
      </div>
    );
  const { batch, items, drafts, ready } = q.data;
  const counts = bulkOutcomeCounts(items);
  const waiting = drafts.filter((d) => d.missing.length > 0);

  return (
    <div className="tvp-bulk" data-tour="bulk-invite-results">
      <h2 className="tvp-h2">Results</h2>
      <p className="tvp-muted tvp-bulk-lead">
        {batch.file_name} · uploaded {fmtDate(batch.created_at)} · {plural(items.length, "row")}
      </p>
      {progress && (
        <p role="status" className="tvp-bulk-progress">
          Sending {progress.done} of {progress.total}… Keep this page open.
        </p>
      )}
      <Counts
        entries={BULK_OUTCOMES.map((o) => ({
          label: BULK_OUTCOME_LABEL[o],
          count: counts[o],
          tone: OUTCOME_TONE[o],
        }))}
      />
      <div className="tvp-bulk-actions">
        <button
          type="button"
          className="tvp-secondary"
          onClick={() => downloadCsv("talvault-invite-list-results.csv", bulkResultsCsv(items))}
        >
          <Download className="h-4 w-4" aria-hidden />
          Download results
        </button>
        {!progress && counts.pending > 0 && (
          <button
            type="button"
            className="tvp-primary"
            onClick={() => onContinue(batch.id, counts.pending)}
          >
            <Send className="h-4 w-4" aria-hidden />
            Continue sending
          </button>
        )}
        <button type="button" className="tvp-secondary" onClick={onNew}>
          Upload another list
        </button>
      </div>

      {batch.kind === "agency" && drafts.length > 0 && (
        <section aria-label="Agency drafts" className="tvp-bulk-section">
          <h3 className="tvp-h3">Agency drafts</h3>
          <p className="tvp-muted tvp-bulk-lead">
            {waiting.length > 0
              ? "A draft is sent once its documents are uploaded. Open a draft to add them."
              : "These drafts have not been sent yet."}
          </p>
          <div className="tvp-bulk-actions">
            <button
              type="button"
              className="tvp-primary"
              disabled={ready === 0 || readyM.isPending}
              onClick={() => readyM.mutate()}
            >
              <Send className="h-4 w-4" aria-hidden />
              {readyM.isPending ? "Sending…" : `Send all ready (${ready})`}
            </button>
          </div>
          {note && (
            <p role="status" className="tvp-bulk-hint">
              {note}
            </p>
          )}
          {ready === 0 && !note && (
            <p className="tvp-muted tvp-bulk-hint">No draft has all its documents yet.</p>
          )}
          <ul className="tvp-bulk-rows">
            {drafts.map((d) => (
              <li key={d.id}>
                <span className="tvp-bulk-who">
                  <strong>{d.name}</strong>
                  <Link to="/admin/invitations/new" search={{ draft: d.id }} className="tvp-link">
                    Open draft
                  </Link>
                </span>
                <span className="tvp-bulk-result">
                  <span className={`tvp-status ${d.missing.length ? "tvp-amber" : "tvp-green"}`}>
                    {d.missing.length ? "Documents needed" : "Ready to send"}
                  </span>
                  {d.missing.length > 0 && (
                    <span className="tvp-small">Still needed: {d.missing.join(", ")}</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
          {waiting.length > 0 && ready > 0 && (
            <p className="tvp-muted tvp-bulk-hint">
              {plural(waiting.length, "draft")} will stay as drafts until their documents are
              uploaded.
            </p>
          )}
        </section>
      )}

      <section aria-label="Rows" className="tvp-bulk-section">
        <h3 className="tvp-h3">Every row</h3>
        <ul className="tvp-bulk-rows">
          {items.map((i) => (
            <li key={i.row_no}>
              <span className="tvp-bulk-rowno">Row {i.row_no}</span>
              <span className="tvp-bulk-who">
                <strong>{i.name || "—"}</strong>
                <span>{i.email || "—"}</span>
              </span>
              <span className="tvp-bulk-result">
                <span className={`tvp-status ${OUTCOME_TONE[i.outcome as BulkOutcome] ?? ""}`}>
                  {BULK_OUTCOME_LABEL[i.outcome as BulkOutcome] ?? i.outcome}
                </span>
                {i.reason && <span className="tvp-small">{i.reason}</span>}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
