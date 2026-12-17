import { z } from "zod";

/** A person's two email choices and when each was last changed (null: never changed). */
export const EmailPreferences = z.object({
  reminders: z.boolean(),
  marketing: z.boolean(),
  reminders_changed_at: z.string().nullable(),
  marketing_changed_at: z.string().nullable(),
});
export type EmailPreferencesType = z.infer<typeof EmailPreferences>;
export const EmailChoice = z.enum(["reminders", "marketing"]);
export type EmailChoiceKey = z.infer<typeof EmailChoice>;
export const EMAIL_CHOICE_KEYS = EmailChoice.options;

/** Wording of the two switches, shared by the portals, the public page and Reports. */
export const EMAIL_CHOICES: Record<EmailChoiceKey, { title: string; text: string }> = {
  reminders: {
    title: "Reminders and tips",
    text: "Welcome follow-ups and nudges: start organising, next document, share with your agency, invite your first talent, documents expiring and keep your Founding Member discount.",
  },
  marketing: {
    title: "News and offers",
    text: "Occasional news about TalVault and offers we think you may like.",
  },
};
export const ALWAYS_SENT_NOTE =
  "Account emails, such as sign-in codes, invitations and security notices, are always sent.";
export const PREFERENCES_KEY = ["email-preferences"];
export const choiceSaved = (kind: EmailChoiceKey, on: boolean) =>
  `${EMAIL_CHOICES[kind].title} switched ${on ? "on" : "off"}.`;

/** What an email link opens: the page for both switches, or a one-click unsubscribe. */
export const LinkPurpose = z.enum(["manage", "reminders", "marketing"]);
export type LinkPurposeType = z.infer<typeof LinkPurpose>;
export type LinkResult =
  | { status: "ok"; purpose: LinkPurposeType; preferences: EmailPreferencesType }
  | { status: "invalid" }
  | { status: "busy"; message: string };
/** The shape of an emailed preferences link key. Anything else is not a link TalVault sent. */
export const EmailPreferenceToken = z.string().min(20).max(100);
export function looksLikePreferenceToken(token: string | undefined): token is string {
  return EmailPreferenceToken.safeParse(token).success;
}
