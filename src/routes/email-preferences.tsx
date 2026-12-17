import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { TalVaultIcon, TalVaultWordmark } from "@/components/brand/talvault-logo";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { EMAIL_FOOTER } from "@/lib/email-centre";
import {
  ALWAYS_SENT_NOTE,
  EMAIL_CHOICES,
  EMAIL_CHOICE_KEYS,
  choiceSaved,
  looksLikePreferenceToken,
  type EmailChoiceKey,
  type LinkResult,
} from "@/lib/email-preferences";
import {
  openEmailPreferenceLink,
  setEmailPreferenceByLink,
} from "@/lib/email-preferences.functions";
import { friendlyError } from "@/lib/friendly-error";
import { fmtDateTime } from "@/lib/display-dates";

const TITLE = "Email preferences · TalVault",
  DESCRIPTION = "Choose which emails TalVault sends you.";
export const Route = createFileRoute("/email-preferences")({
  validateSearch: (s: Record<string, unknown>): { token?: string; done?: boolean } => ({
    ...(typeof s["token"] === "string" && s["token"] ? { token: s["token"] } : {}),
    ...(s["done"] ? { done: true } : {}),
  }),
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: EmailPreferencesPage,
});

type State = LinkResult | { status: "loading" } | { status: "failed" };

function EmailPreferencesPage() {
  const { token, done } = Route.useSearch(),
    navigate = useNavigate({ from: "/email-preferences" }),
    open = useServerFn(openEmailPreferenceLink),
    set = useServerFn(setEmailPreferenceByLink),
    id = useId();
  const usable = looksLikePreferenceToken(token);
  const [state, setState] = useState<State>(usable ? { status: "loading" } : { status: "invalid" }),
    [saving, setSaving] = useState(false),
    [showAll, setShowAll] = useState(false),
    [undone, setUndone] = useState<EmailChoiceKey | null>(null),
    opened = useRef<string | null>(null);
  useEffect(() => {
    if (!token || !usable || opened.current === token) return;
    opened.current = token;
    // An unsubscribe link acts once: "done" in the address stops a refresh from repeating it.
    open({ data: { token, unsubscribe: !done } })
      .then((result) => {
        setState(result);
        if (result.status === "ok" && result.purpose !== "manage" && !done)
          void navigate({ search: (prev) => ({ ...prev, done: true }), replace: true });
      })
      .catch(() => setState({ status: "failed" }));
  }, [token, usable, done, open, navigate]);
  async function change(kind: EmailChoiceKey, on: boolean, undo = false) {
    if (!token) return;
    setSaving(true);
    try {
      const result = await set({ data: { token, kind, on } });
      setState(result);
      if (result.status === "ok") {
        setUndone(undo ? kind : null);
        toast.success(choiceSaved(kind, on));
      } else if (result.status === "busy") toast.error(result.message);
    } catch (e) {
      toast.error(friendlyError(e, "Your choice could not be saved."));
    } finally {
      setSaving(false);
    }
  }
  const purpose = state.status === "ok" && state.purpose !== "manage" ? state.purpose : null,
    confirming =
      state.status === "ok" && purpose !== null && !state.preferences[purpose] && !showAll;
  return (
    <main className="tv-auth tv-auth-simple">
      <div className="tv-auth-card email-prefs">
        <div className="tv-auth-brand" style={{ marginBottom: 18 }}>
          <div className="tv-auth-mark">
            <TalVaultIcon variant="white" style={{ height: 24, width: 24 }} />
          </div>
          <TalVaultWordmark variant="white" style={{ height: 20 }} />
        </div>
        {state.status === "loading" && (
          <div role="status" aria-label="Opening your email preferences">
            <Skeleton className="h-7 w-2/3 mb-4" />
            <Skeleton className="h-16 w-full mb-3" />
            <Skeleton className="h-16 w-full" />
          </div>
        )}
        {(state.status === "invalid" || state.status === "failed" || state.status === "busy") && (
          <>
            <h1 className="tv-auth-title">
              {state.status === "invalid"
                ? "This link has expired or is not valid"
                : "We could not open your email preferences"}
            </h1>
            <p className="tv-auth-tag">
              {state.status === "busy"
                ? state.message
                : state.status === "failed"
                  ? "Please try the link again in a moment, or sign in and change your email preferences in My account."
                  : "Sign in and open My account to change your email preferences."}
            </p>
            <div className="tv-auth-switch">
              <Link to="/auth" className="tv-auth-link">
                Sign in
              </Link>
            </div>
          </>
        )}
        {state.status === "ok" && confirming && purpose && (
          <>
            <h1 className="tv-auth-title">
              {purpose === "marketing"
                ? "You're unsubscribed from news and offers"
                : "You're unsubscribed from reminders"}
            </h1>
            <p className="tv-auth-tag">
              {EMAIL_CHOICES[purpose].title} are switched off. {ALWAYS_SENT_NOTE}
            </p>
            <div className="email-prefs-actions">
              <button
                type="button"
                className="tv-auth-submit"
                disabled={saving}
                onClick={() => void change(purpose, true, true)}
              >
                {saving ? "Saving…" : "Undo"}
              </button>
              <button type="button" className="tv-auth-link" onClick={() => setShowAll(true)}>
                Manage all preferences
              </button>
            </div>
          </>
        )}
        {state.status === "ok" && !confirming && (
          <>
            <h1 className="tv-auth-title">Email preferences</h1>
            <p className="tv-auth-tag" role="status">
              {undone
                ? `${EMAIL_CHOICES[undone].title} are back on.`
                : "Choose which emails TalVault sends you. Changes are saved straight away."}
            </p>
            <ul className="email-prefs-list">
              {EMAIL_CHOICE_KEYS.map((kind) => {
                const on = state.preferences[kind],
                  changed = state.preferences[`${kind}_changed_at`];
                return (
                  <li key={kind}>
                    <Switch
                      id={`${id}-${kind}`}
                      checked={on}
                      disabled={saving}
                      onCheckedChange={(next) => void change(kind, next)}
                    />
                    <div>
                      <label htmlFor={`${id}-${kind}`}>{EMAIL_CHOICES[kind].title}</label>
                      <p>{EMAIL_CHOICES[kind].text}</p>
                      <p className="email-prefs-meta">
                        {on ? "On" : "Off"}
                        {changed ? ` · Last changed ${fmtDateTime(changed)}` : ""}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
            <p className="email-prefs-note">{ALWAYS_SENT_NOTE}</p>
          </>
        )}
        <p className="email-prefs-company">{EMAIL_FOOTER.company}</p>
      </div>
    </main>
  );
}
