/**
 * "Email preferences" — the signed-in person's own two email choices. Saved the moment a switch
 * is changed; the database keeps the consent record. For agencies this is per staff member.
 */

import { useId } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Mail } from "lucide-react";
import { getEmailPreferences, setEmailPreference } from "@/lib/email-preferences.functions";
import {
  ALWAYS_SENT_NOTE,
  EMAIL_CHOICES,
  EMAIL_CHOICE_KEYS,
  PREFERENCES_KEY,
  choiceSaved,
  type EmailChoiceKey,
} from "@/lib/email-preferences";
import { Switch } from "@/components/ui/switch";
import { SectionHeader } from "@/components/account/section-header";
import { friendlyError } from "@/lib/friendly-error";
import { fmtDateTime } from "@/lib/display-dates";

export function EmailPreferencesCard() {
  const qc = useQueryClient(),
    getFn = useServerFn(getEmailPreferences),
    setFn = useServerFn(setEmailPreference),
    id = useId();
  const pref = useQuery({ queryKey: PREFERENCES_KEY, queryFn: () => getFn(), staleTime: 60_000 });
  const save = useMutation({
    mutationFn: (v: { kind: EmailChoiceKey; on: boolean }) => setFn({ data: v }),
    onSuccess: (saved, v) => {
      qc.setQueryData(PREFERENCES_KEY, saved);
      toast.success(choiceSaved(v.kind, v.on));
    },
    onError: (e) => toast.error(friendlyError(e, "Could not save this preference.")),
  });
  return (
    <div className="tvp-card" data-testid="email-preferences-card">
      <SectionHeader
        icon={<Mail className="h-4 w-4" />}
        tone="teal"
        title="Email preferences"
        subtitle="Choose which emails TalVault sends you."
      />
      {pref.isError && (
        <p className="tvp-muted tvp-preference-copy">
          Your email preferences could not be loaded. Please refresh the page.
        </p>
      )}
      {EMAIL_CHOICE_KEYS.map((kind) => {
        const on = pref.data?.[kind] === true,
          changed = pref.data?.[`${kind}_changed_at`];
        return (
          <div key={kind} className="tvp-list-item tvp-ai-preference">
            <Switch
              id={`${id}-${kind}`}
              checked={on}
              disabled={!pref.data || save.isPending}
              onCheckedChange={(next) => save.mutate({ kind, on: next })}
            />
            <div>
              <label htmlFor={`${id}-${kind}`}>
                <strong>{EMAIL_CHOICES[kind].title}</strong>
              </label>
              <div className="tvp-muted tvp-preference-copy">{EMAIL_CHOICES[kind].text}</div>
              {pref.data && (
                <div className="tvp-muted tvp-preference-meta">
                  {changed ? `Last changed ${fmtDateTime(changed)}` : "Not changed yet"}
                </div>
              )}
            </div>
            {pref.data && (
              <span className={`tvp-status tvp-${on ? "green" : "neutral"}`}>
                {on ? "On" : "Off"}
              </span>
            )}
          </div>
        );
      })}
      <p className="tvp-muted tvp-preference-meta">{ALWAYS_SENT_NOTE}</p>
    </div>
  );
}
