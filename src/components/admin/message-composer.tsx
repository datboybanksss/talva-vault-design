import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Monitor, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import lockupTeal from "@/assets/talvault-lockup-teal.png.asset.json";
import { getEmailCentre } from "@/lib/email-centre.functions";
import { createPeopleMessage, getMessageAudience } from "@/lib/email-messages.functions";
import {
  EmailContent,
  MERGE_FIELDS,
  MESSAGES_KEY,
  renderCentreEmail,
  EMAIL_PREFERENCES_PATH,
  type EmailContentType,
  type MergeKey,
} from "@/lib/email-centre";
import { friendlyError } from "@/lib/friendly-error";
import { MergeEditor, type MergeEditorHandle } from "./merge-editor";

const BLANK: EmailContentType = {
  subject: "",
  preview: "",
  eyebrow: "",
  headline: "",
  body: "",
  button_text: "",
  privacy_note: "",
  goodbye: [],
  hello: [],
  benefits: [],
};
const FIELDS = [
  { key: "subject", label: "Subject line" },
  { key: "headline", label: "Headline" },
  { key: "body", label: "Message", long: true },
  { key: "button_text", label: "Button text" },
] as const;
type FieldKey = (typeof FIELDS)[number]["key"];
const MERGE_KEYS: MergeKey[] = ["first_name", "agency_name"];
/** More than this many recipients needs a second administrator. */
const APPROVAL_OVER = 25;

/** People → "Message N people": write or pick an email, check who receives it, preview, queue. */
export function MessageComposer({ people, onClose }: { people: string[]; onClose: () => void }) {
  const qc = useQueryClient();
  const centreFn = useServerFn(getEmailCentre),
    audienceFn = useServerFn(getMessageAudience),
    createFn = useServerFn(createPeopleMessage);
  const [template, setTemplate] = useState(""),
    [type, setType] = useState<"service" | "marketing">("service"),
    [content, setContent] = useState<EmailContentType>(BLANK),
    [when, setWhen] = useState(""),
    [phone, setPhone] = useState(false);
  const editors = useRef<Partial<Record<FieldKey, MergeEditorHandle | null>>>({}),
    focused = useRef<FieldKey>("body");
  const centre = useQuery({ queryKey: ["admin", "email-centre"], queryFn: () => centreFn() });
  const audience = useQuery({
    queryKey: ["admin", "message-audience", people, type],
    queryFn: () => audienceFn({ data: { people, type } }),
  });
  const templates = centre.data?.templates ?? [];
  function choose(key: string) {
    setTemplate(key);
    const t = templates.find((x) => x.key === key),
      live = centre.data?.versions.find((v) => v.id === t?.live_version_id);
    setContent(live?.content ?? BLANK);
    if (t) setType(t.message_type);
  }
  const valid = EmailContent.safeParse(content),
    included = audience.data?.included ?? 0,
    scheduled = when ? new Date(when) : null,
    future = !scheduled || scheduled.getTime() > Date.now();
  const rendered = useMemo(
    () =>
      renderCentreEmail(
        content,
        { kind: "nudge", audience: "everyone", message_type: type },
        { first_name: null, agency_name: null },
        {
          button: "#",
          preferences: EMAIL_PREFERENCES_PATH,
          unsubscribe: EMAIL_PREFERENCES_PATH,
          logo: lockupTeal.url,
        },
      ),
    [content, type],
  );
  const send = useMutation({
    mutationFn: () => {
      if (!valid.success) throw new Error(valid.error.issues[0]?.message ?? "Check the wording.");
      return createFn({
        data: {
          content: valid.data,
          type,
          template: template || null,
          people,
          scheduled_for: scheduled ? scheduled.toISOString() : null,
        },
      });
    },
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: MESSAGES_KEY });
      toast.success(
        r.status === "held"
          ? `Message queued for ${r.counts.included} ${r.counts.included === 1 ? "person" : "people"}. It is held until email setup.`
          : `Message for ${r.counts.included} people is waiting for a second administrator to approve it.`,
      );
      onClose();
    },
    onError: (e) => toast.error(friendlyError(e, "The message could not be queued.")),
  });
  const a = audience.data;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="message-composer">
        <DialogTitle>
          Message {people.length} {people.length === 1 ? "person" : "people"}
        </DialogTitle>
        <DialogDescription>
          Email addresses are never shown. Sending is not connected yet, so the message is held
          until email setup and can be cancelled from the Email centre.
        </DialogDescription>
        <div className="message-composer-columns">
          <div>
            <div className="report-chart-controls">
              <label>
                Start from
                <select value={template} onChange={(e) => choose(e.target.value)}>
                  <option value="">A blank message</option>
                  {templates.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Message type
                <select
                  value={type}
                  onChange={(e) =>
                    setType(e.target.value === "marketing" ? "marketing" : "service")
                  }
                >
                  <option value="service">Service</option>
                  <option value="marketing">Marketing</option>
                </select>
              </label>
            </div>
            <p className="report-meta" role="status">
              {audience.isPending && "Checking who can receive this…"}
              {audience.isError && "The recipients could not be checked."}
              {a &&
                `${a.included} of ${a.selected} will receive it.${a.opted_out ? ` ${a.opted_out} opted out of email.` : ""}${a.not_opted_in ? ` ${a.not_opted_in} have not opted in to marketing.` : ""}${a.no_account ? ` ${a.no_account} have no account yet.` : ""}`}
              {type === "marketing" && " Marketing goes only to people who have opted in."}
            </p>
            {FIELDS.map((f) => (
              <div key={f.key} className="grid gap-1 text-sm mt-3">
                <span id={`mc-${f.key}`}>{f.label}</span>
                <MergeEditor
                  ref={(h) => {
                    editors.current[f.key] = h;
                  }}
                  label={f.label}
                  multiline={"long" in f}
                  value={content[f.key]}
                  onFocus={() => (focused.current = f.key)}
                  onChange={(v) => setContent((c) => ({ ...c, [f.key]: v }))}
                />
              </div>
            ))}
            <p className="report-meta mt-3">Insert into the field you last selected:</p>
            <div className="flex flex-wrap gap-2 mt-1">
              {MERGE_KEYS.map((key) => (
                <Button
                  key={key}
                  variant="outline"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => editors.current[focused.current]?.insert(key)}
                >
                  {MERGE_FIELDS[key].label}
                </Button>
              ))}
            </div>
            <label className="grid gap-1 text-sm mt-4">
              Send time (optional)
              <input
                type="datetime-local"
                className="min-h-11 rounded-md border border-input bg-background px-3"
                value={when}
                aria-invalid={!future}
                onChange={(e) => setWhen(e.target.value)}
              />
            </label>
            <p className="report-meta mt-1">
              {!future
                ? "Choose a time in the future."
                : "Leave empty to send as soon as sending is switched on."}
            </p>
          </div>
          <div>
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
            <p className="report-meta mt-2">
              Subject: <strong>{rendered.subject || "No subject yet"}</strong>
            </p>
            <iframe
              title="Preview of this message"
              sandbox=""
              srcDoc={rendered.html}
              className="email-centre-preview"
              style={{ width: phone ? 375 : 640 }}
            />
            <p className="report-meta" data-testid="email-footer-note">
              The footer, with the preference and unsubscribe links, is fixed. It is added to every
              email and cannot be edited or removed.
            </p>
          </div>
        </div>
        <div className="message-composer-foot">
          <p className="report-meta">
            {a && included === 0
              ? "Nobody selected can receive this message."
              : included > APPROVAL_OVER
                ? `More than ${APPROVAL_OVER} recipients: a second administrator must approve this before it is held for sending.`
                : valid.success
                  ? "Every message is recorded in the audit log."
                  : valid.error.issues[0]?.message}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button
              disabled={!valid.success || !future || included === 0 || send.isPending}
              onClick={() => send.mutate()}
            >
              {send.isPending
                ? "Queuing…"
                : included > APPROVAL_OVER
                  ? "Send for approval"
                  : scheduled
                    ? "Schedule message"
                    : "Send message"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
