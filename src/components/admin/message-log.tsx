import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  cancelPeopleMessage,
  decidePeopleMessage,
  listPeopleMessages,
} from "@/lib/email-messages.functions";
import { MESSAGES_KEY } from "@/lib/email-centre";
import { fmtDateTime } from "@/lib/display-dates";
import { friendlyError } from "@/lib/friendly-error";
import { useConfirm } from "@/components/shared/use-confirm";

const STATUS: Record<string, string> = {
  held: "Held until email setup",
  awaiting_approval: "Waiting for a second administrator",
  cancelled: "Cancelled",
  not_approved: "Not approved",
};
/** Email centre → Sent log: messages queued from People and automatic notices. Nothing is sent yet. */
export function MessageLog({ canSend, canApprove }: { canSend: boolean; canApprove: boolean }) {
  const qc = useQueryClient(),
    { confirm, dialog } = useConfirm();
  const load = useServerFn(listPeopleMessages),
    cancelFn = useServerFn(cancelPeopleMessage),
    decideFn = useServerFn(decidePeopleMessage);
  const q = useQuery({ queryKey: MESSAGES_KEY, queryFn: () => load() });
  const done = (text: string) => {
    void qc.invalidateQueries({ queryKey: MESSAGES_KEY });
    toast.success(text);
  };
  const cancel = useMutation({
    mutationFn: (id: string) => cancelFn({ data: { id } }),
    onSuccess: () => done("Message cancelled. It will not be sent."),
    onError: (e) => toast.error(friendlyError(e, "The message could not be cancelled.")),
  });
  const decide = useMutation({
    mutationFn: (v: { id: string; approve: boolean }) => decideFn({ data: v }),
    onSuccess: (_r, v) =>
      done(
        v.approve ? "Approved. The message is held until email setup." : "Message not approved.",
      ),
    onError: (e) => toast.error(friendlyError(e, "The decision could not be saved.")),
  });
  const rows = q.data?.messages ?? [];
  return (
    <section className="report-card" aria-label="Sent log">
      <header className="report-section-head">
        <div>
          <h2>Sent log</h2>
          <p className="report-meta">
            Messages written from People and automatic notices wait here. Email sending is not
            connected yet, so nothing has been sent: each message is held until email setup and can
            be cancelled.
          </p>
        </div>
      </header>
      {q.isPending && (
        <p role="status" className="report-meta">
          Loading messages…
        </p>
      )}
      {q.isError && (
        <div className="flex flex-wrap gap-3 items-center">
          <p className="report-meta">The message log could not be loaded.</p>
          <Button variant="outline" onClick={() => void q.refetch()}>
            <RefreshCw />
            Retry
          </Button>
        </div>
      )}
      {q.isSuccess && rows.length === 0 && (
        <p className="report-meta">No messages have been queued yet.</p>
      )}
      {rows.length > 0 && (
        <div className="report-table-scroll">
          <table>
            <thead>
              <tr>
                <th>Queued</th>
                <th>Subject</th>
                <th>Type</th>
                <th>Written by</th>
                <th>Recipients</th>
                <th>Send time</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => {
                const open = m.status === "held" || m.status === "awaiting_approval";
                return (
                  <tr key={m.id}>
                    <td>{fmtDateTime(m.created_at)}</td>
                    <td>{m.subject}</td>
                    <td>{m.type === "marketing" ? "Marketing" : "Service"}</td>
                    <td>{m.automatic ? "Automatic notice" : m.author}</td>
                    <td>
                      {m.recipients}
                      {m.left_out > 0 ? ` (${m.left_out} left out)` : ""}
                    </td>
                    <td>
                      {m.scheduled_for ? fmtDateTime(m.scheduled_for) : "As soon as sending is on"}
                    </td>
                    <td>
                      {STATUS[m.status] ?? m.status}
                      {m.decided_by ? ` · decided by ${m.decided_by}` : ""}
                    </td>
                    <td>
                      <div className="flex flex-wrap gap-2">
                        {m.status === "awaiting_approval" && canApprove && !m.mine && (
                          <>
                            <Button
                              variant="outline"
                              disabled={decide.isPending}
                              onClick={() => decide.mutate({ id: m.id, approve: true })}
                            >
                              Approve
                            </Button>
                            <Button
                              variant="outline"
                              disabled={decide.isPending}
                              onClick={() => decide.mutate({ id: m.id, approve: false })}
                            >
                              Do not approve
                            </Button>
                          </>
                        )}
                        {m.status === "awaiting_approval" && m.mine && (
                          <span className="report-meta">Another administrator must approve</span>
                        )}
                        {open && canSend && (
                          <Button
                            variant="outline"
                            disabled={cancel.isPending}
                            onClick={async () => {
                              if (
                                await confirm({
                                  title: "Cancel this message?",
                                  body: `“${m.subject}” will not be sent to its ${m.recipients} ${m.recipients === 1 ? "recipient" : "recipients"}.`,
                                  confirmLabel: "Cancel message",
                                })
                              )
                                cancel.mutate(m.id);
                            }}
                          >
                            Cancel
                          </Button>
                        )}
                        {!open && "None"}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {dialog}
    </section>
  );
}
