import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useRef, useState } from "react";
import { Monitor, RefreshCw, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import lockupTeal from "@/assets/talvault-lockup-teal.png.asset.json";
import {
  decideEmailVersion,
  getEmailCentre,
  saveEmailVersion,
  setEmailState,
  setEmailsPaused,
} from "@/lib/email-centre.functions";
import {
  EMAIL_SENDER,
  EmailContent,
  MERGE_FIELDS,
  NUDGE_GAP_DAYS,
  renderCentreEmail,
  type EmailContentType,
  type MergeKey,
} from "@/lib/email-centre";
import { roleCan } from "@/lib/reports-contract";
import { fmtDate } from "@/lib/display-dates";
import { friendlyError } from "@/lib/friendly-error";
import { useSessionReady } from "@/hooks/use-session-ready";

export const Route = createFileRoute("/admin/email-centre")({
  head: () => ({
    meta: [
      { title: "Email centre · TalVault Admin" },
      {
        name: "description",
        content: "TalVault automated emails: wording, approval, sending rules and the sent log.",
      },
      { property: "og:title", content: "Email centre · TalVault Admin" },
      {
        property: "og:description",
        content: "Review and approve TalVault welcome and reminder emails.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: EmailCentrePage,
});
const STATE_LABEL = { live: "On", draft: "Draft", paused: "Paused" };
const VERSION_LABEL = {
  pending: "Waiting for approval",
  live: "Live",
  superseded: "Earlier version",
  rejected: "Not approved",
};
const FIXED = [
  "Invitations",
  "Invitation reminders",
  "Sign-in codes",
  "Password reset",
  "New-device alerts",
];
const SAMPLE = {
  document_name: "Passport",
  expiry_date: "18 May 2027",
  keep_by_date: "18 May 2027",
};
const FIELDS: { key: keyof EmailContentType; label: string; long?: boolean }[] = [
  { key: "subject", label: "Subject line" },
  { key: "preview", label: "Preview line" },
  { key: "eyebrow", label: "Small heading above the headline" },
  { key: "headline", label: "Headline" },
  { key: "body", label: "Message", long: true },
  { key: "button_text", label: "Button text" },
  { key: "privacy_note", label: "Privacy note (optional)" },
];
function EmailCentrePage() {
  const ready = useSessionReady(),
    qc = useQueryClient();
  const loadFn = useServerFn(getEmailCentre),
    saveFn = useServerFn(saveEmailVersion),
    decideFn = useServerFn(decideEmailVersion),
    pauseFn = useServerFn(setEmailsPaused),
    stateFn = useServerFn(setEmailState);
  const q = useQuery({
    queryKey: ["admin", "email-centre"],
    queryFn: () => loadFn(),
    enabled: ready,
    retry: false,
  });
  const [chosen, setChosen] = useState<string | null>(null),
    [draft, setDraft] = useState<EmailContentType | null>(null),
    [personId, setPersonId] = useState(""),
    [phone, setPhone] = useState(false),
    focused = useRef<keyof EmailContentType>("body");
  const d = q.data,
    template = d?.templates.find((t) => t.key === chosen) ?? null,
    versions = d?.versions.filter((v) => v.template_key === chosen) ?? [],
    live = versions.find((v) => v.id === template?.live_version_id) ?? null,
    content = draft ?? live?.content ?? null,
    canEdit = !!d && roleCan(d.role, "send_messages"),
    canApprove = !!d && roleCan(d.role, "approve_large_sends");
  const people = d?.people.filter(
      (p) => !template || template.audience === "everyone" || p.audience === template.audience,
    ),
    person = people?.find((p) => p.id === personId) ?? null;
  const rendered = useMemo(() => {
    if (!content || !template) return null;
    return renderCentreEmail(
      content,
      template,
      {
        ...SAMPLE,
        first_name: person?.first_name ?? null,
        agency_name: person?.agency_name ?? null,
      },
      { button: "#", preferences: "#", stop: "#", logo: lockupTeal.url },
    );
  }, [content, template, person]);
  const refresh = (message: string) => {
    void qc.invalidateQueries({ queryKey: ["admin", "email-centre"] });
    toast.success(message);
  };
  const fail = (fallback: string) => (e: unknown) => toast.error(friendlyError(e, fallback));
  const pause = useMutation({
    mutationFn: (paused: boolean) => pauseFn({ data: { paused } }),
    onSuccess: (_r, paused) =>
      refresh(
        paused ? "All automated emails are paused." : "Automated emails are no longer paused.",
      ),
    onError: fail("The switch could not be changed."),
  });
  const save = useMutation({
    mutationFn: (value: EmailContentType) => {
      if (!template) throw new Error("Choose an email.");
      return saveFn({ data: { key: template.key, content: value } });
    },
    onSuccess: () => {
      setDraft(null);
      refresh("New version saved. It goes live once a second administrator approves it.");
    },
    onError: fail("The new version could not be saved."),
  });
  const decide = useMutation({
    mutationFn: (v: { versionId: string; approve: boolean }) => decideFn({ data: v }),
    onSuccess: (_r, v) =>
      refresh(v.approve ? "Version approved. It is now live." : "Version not approved."),
    onError: fail("The decision could not be saved."),
  });
  const state = useMutation({
    mutationFn: (v: { key: string; state: "live" | "paused" }) => stateFn({ data: v }),
    onSuccess: () => refresh("Email status changed."),
    onError: fail("The status could not be changed."),
  });
  const valid = draft ? EmailContent.safeParse(draft) : null;
  function insert(key: MergeKey) {
    if (!content) return;
    const field = focused.current,
      current = content[field];
    if (typeof current !== "string") return;
    setDraft({ ...content, [field]: `${current}{{${key}}}` });
  }
  return (
    <div className="reports-foundation">
      <header className="report-page-head">
        <div>
          <h1>Email centre</h1>
          <p className="mt-1">
            Welcome and reminder emails: their wording, who receives them and when.
          </p>
        </div>
      </header>
      {q.isPending && (
        <p role="status" className="report-meta">
          Loading the Email centre…
        </p>
      )}
      {q.isError && (
        <div className="flex flex-wrap gap-3 py-6">
          <p>The Email centre could not be opened. It needs Reports access.</p>
          <Button variant="outline" onClick={() => void q.refetch()}>
            <RefreshCw />
            Retry
          </Button>
        </div>
      )}
      {d && (
        <>
          <section className="report-card" aria-label="Sending">
            <header className="report-section-head">
              <div>
                <h2>Sending</h2>
                <p className="report-meta">
                  {d.settings.domain_verified
                    ? `Emails are sent from ${EMAIL_SENDER}.`
                    : `Automated emails are switched off. The sending address ${d.settings.sending_domain} has not been verified yet, so nothing on this page is being sent. Sending can start once the domain is verified.`}
                </p>
              </div>
              <label className="flex items-center gap-3 min-h-11 text-sm">
                <Switch
                  checked={d.settings.paused_all}
                  disabled={!canEdit || pause.isPending}
                  onCheckedChange={(v) => pause.mutate(v)}
                  aria-label="Pause all automated emails"
                />
                Pause all automated emails
              </label>
            </header>
            <ul className="report-quality">
              <li>Sent on weekdays between 08:00 and 18:00, South African time.</li>
              <li>At most one reminder per person every {NUDGE_GAP_DAYS} days.</li>
              <li>
                People who stop reminders still receive welcome and security emails. Reminders also
                stop for paused or suspended accounts.
              </li>
              <li>Marketing emails go only to people who have opted in.</li>
              <li>
                A change to an email goes live only when a second administrator approves it. Until
                then the live wording stays in use.
              </li>
              {!canEdit && <li>Your Reports role can view the Email centre but not change it.</li>}
            </ul>
          </section>
          <section className="report-card" aria-label="Automated emails">
            <header className="report-section-head">
              <div>
                <h2>Automated emails</h2>
                <p className="report-meta">
                  Select an email to preview it, edit it or approve a change.
                </p>
              </div>
            </header>
            <div className="report-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Email</th>
                    <th>Who</th>
                    <th>When</th>
                    <th>Repeats</th>
                    <th>Stops when</th>
                    <th>Button opens</th>
                    <th>Type</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {d.templates.map((t) => {
                    const waiting = d.versions.some(
                      (v) => v.template_key === t.key && v.status === "pending",
                    );
                    return (
                      <tr key={t.key}>
                        <td>
                          <Button
                            variant="link"
                            aria-pressed={chosen === t.key}
                            onClick={() => {
                              setChosen(t.key);
                              setDraft(null);
                              setPersonId("");
                            }}
                          >
                            {t.name}
                          </Button>
                        </td>
                        <td>{t.rules.who}</td>
                        <td>{t.rules.when}</td>
                        <td>{t.rules.repeats}</td>
                        <td>{t.rules.stops}</td>
                        <td>{t.rules.button_target}</td>
                        <td>{t.message_type === "marketing" ? "Marketing" : "Service"}</td>
                        <td>
                          <span
                            className={`report-health report-health-${t.state === "live" ? "healthy" : "new"}`}
                          >
                            {STATE_LABEL[t.state]}
                          </span>
                          {waiting && (
                            <span className="report-meta block">Change waiting for approval</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {FIXED.map((name) => (
                    <tr key={name}>
                      <td>{name}</td>
                      <td colSpan={7}>
                        Fixed wording. Sent as part of sign-in and invitations; not editable here.
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          {template && content && rendered && (
            <section className="report-card" aria-label={`${template.name} email`}>
              <header className="report-section-head">
                <div>
                  <h2>{template.name}</h2>
                  <p className="report-meta">
                    {template.locked_reason ??
                      `${template.message_type === "marketing" ? "Marketing" : "Service"} email · ${STATE_LABEL[template.state]}${live ? ` · live wording is version ${live.version}` : ""}`}
                  </p>
                </div>
                <div className="report-head-actions">
                  {canEdit && !template.locked_reason && (
                    <Button
                      variant="outline"
                      disabled={state.isPending}
                      onClick={() =>
                        state.mutate({
                          key: template.key,
                          state: template.state === "live" ? "paused" : "live",
                        })
                      }
                    >
                      {template.state === "live" ? "Pause this email" : "Switch this email on"}
                    </Button>
                  )}
                </div>
              </header>
              <div className="email-centre-columns">
                <div>
                  <h3>Wording</h3>
                  {FIELDS.map((f) => {
                    const value = content[f.key];
                    return (
                      <label key={f.key} className="grid gap-1 text-sm mt-3">
                        {f.label}
                        {f.long ? (
                          <textarea
                            className="min-h-40 rounded-md border border-input bg-background p-3"
                            value={typeof value === "string" ? value : ""}
                            disabled={!canEdit}
                            onFocus={() => (focused.current = f.key)}
                            onChange={(e) => setDraft({ ...content, [f.key]: e.target.value })}
                          />
                        ) : (
                          <input
                            className="min-h-11 rounded-md border border-input bg-background px-3"
                            value={typeof value === "string" ? value : ""}
                            disabled={!canEdit}
                            onFocus={() => (focused.current = f.key)}
                            onChange={(e) => setDraft({ ...content, [f.key]: e.target.value })}
                          />
                        )}
                      </label>
                    );
                  })}
                  {canEdit && (
                    <>
                      <p className="report-meta mt-3">Insert into the field you last selected:</p>
                      <div className="flex flex-wrap gap-2 mt-1">
                        {(
                          [
                            "first_name",
                            "agency_name",
                            "document_name",
                            "expiry_date",
                            "keep_by_date",
                          ] as const
                        ).map((key) => (
                          <Button key={key} variant="outline" onClick={() => insert(key)}>
                            {MERGE_FIELDS[key].label}
                          </Button>
                        ))}
                      </div>
                      <p className="report-meta mt-2">
                        The button and its sign-in link are added automatically. A missing name is
                        written as “Hi there”.
                      </p>
                      <div className="flex flex-wrap gap-2 mt-3">
                        <Button
                          disabled={!draft || !valid?.success || save.isPending}
                          onClick={() => valid?.success && save.mutate(valid.data)}
                        >
                          {save.isPending ? "Saving…" : "Save as a new version"}
                        </Button>
                        <Button variant="outline" disabled={!draft} onClick={() => setDraft(null)}>
                          Discard changes
                        </Button>
                        <Button
                          variant="outline"
                          disabled
                          title="Available once the sending domain is verified"
                        >
                          Send a test to me
                        </Button>
                      </div>
                      {valid && !valid.success && (
                        <p className="report-meta mt-2">{valid.error.issues[0]?.message}</p>
                      )}
                      {!d.settings.domain_verified && (
                        <p className="report-meta mt-2">
                          Test emails can be sent once the sending domain is verified.
                        </p>
                      )}
                    </>
                  )}
                </div>
                <div>
                  <h3>Preview</h3>
                  <div className="report-chart-controls">
                    <label>
                      Preview as
                      <select value={personId} onChange={(e) => setPersonId(e.target.value)}>
                        <option value="">Someone with no name on record</option>
                        {people?.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="report-segment report-local-segment">
                      <Button variant="ghost" aria-pressed={!phone} onClick={() => setPhone(false)}>
                        <Monitor />
                        Desktop
                      </Button>
                      <Button variant="ghost" aria-pressed={phone} onClick={() => setPhone(true)}>
                        <Smartphone />
                        Phone
                      </Button>
                    </div>
                  </div>
                  <p className="report-meta">
                    Subject: <strong>{rendered.subject}</strong>
                    {rendered.preview ? ` · ${rendered.preview}` : ""}
                  </p>
                  <iframe
                    title={`Preview of ${template.name}`}
                    sandbox=""
                    srcDoc={rendered.html}
                    className="email-centre-preview"
                    style={{ width: phone ? 375 : 640 }}
                  />
                  <details className="report-trend-data">
                    <summary>Plain-text version</summary>
                    <pre className="email-centre-text">{rendered.text}</pre>
                  </details>
                </div>
              </div>
              <h3 className="mt-5">Versions</h3>
              <div className="report-table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Version</th>
                      <th>Status</th>
                      <th>Written by</th>
                      <th>Date</th>
                      <th>Decided by</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {versions.map((v) => (
                      <tr key={v.id}>
                        <td>{v.version}</td>
                        <td>{VERSION_LABEL[v.status]}</td>
                        <td>
                          {v.created_by
                            ? (d.admins[v.created_by] ?? "An administrator")
                            : "Original wording"}
                        </td>
                        <td>{fmtDate(v.created_at)}</td>
                        <td>
                          {v.decided_by ? (d.admins[v.decided_by] ?? "An administrator") : "—"}
                        </td>
                        <td>
                          <div className="flex flex-wrap gap-2">
                            <Button variant="outline" onClick={() => setDraft(v.content)}>
                              {v.status === "pending"
                                ? "Open"
                                : canEdit
                                  ? "Restore as a new version"
                                  : "Open"}
                            </Button>
                            {v.status === "pending" && canApprove && (
                              <>
                                <Button
                                  disabled={v.created_by === d.me || decide.isPending}
                                  title={
                                    v.created_by === d.me
                                      ? "A second administrator must approve your change"
                                      : undefined
                                  }
                                  onClick={() => decide.mutate({ versionId: v.id, approve: true })}
                                >
                                  Approve
                                </Button>
                                <Button
                                  variant="outline"
                                  disabled={decide.isPending}
                                  onClick={() => decide.mutate({ versionId: v.id, approve: false })}
                                >
                                  Do not approve
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="report-meta mt-2">
                Restoring an earlier version opens it in the editor; saving it creates a new version
                that also needs approval.
              </p>
            </section>
          )}
          <section className="report-card" aria-label="Sent log">
            <header className="report-section-head">
              <div>
                <h2>Sent log</h2>
                <p className="report-meta">
                  One row per email per person appears here once sending starts. Nothing has been
                  sent from the Email centre yet.
                </p>
              </div>
            </header>
          </section>
        </>
      )}
    </div>
  );
}
