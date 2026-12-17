import { EMAIL_PREFERENCES_PATH } from "./email-centre";
import { EmailPreferences, LinkPurpose, type EmailChoiceKey } from "./email-preferences";
import { databaseError } from "./security-errors";
import { z } from "zod";

const Link = z.object({ user_id: z.string().uuid(), purpose: LinkPurpose });

const admin = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin;

/** Path of the public preferences page for one link key. */
export const preferencePath = (token: string) =>
  `${EMAIL_PREFERENCES_PATH}?token=${encodeURIComponent(token)}`;

/**
 * One recipient's footer links for an email of this type: "Manage email preferences" and the
 * one-click unsubscribe. The sender puts them in with fillEmailLinks.
 */
export async function emailPreferenceLinks(userId: string, type: "service" | "marketing") {
  const db = await admin(),
    { requireSiteLink } = await import("./brand-email");
  const key = async (purpose: "manage" | EmailChoiceKey) => {
    const made = await db.rpc("email_preference_token_create", {
      _user: userId,
      _purpose: purpose,
    });
    if (made.error || !made.data)
      throw databaseError(made.error, "The email preference links could not be created.");
    return requireSiteLink(preferencePath(made.data));
  };
  const [preferences, unsubscribe] = await Promise.all([
    key("manage"),
    key(type === "marketing" ? "marketing" : "reminders"),
  ]);
  return { preferences, unsubscribe };
}

/** Who a link key belongs to, or null when it is unknown, altered or expired. */
export async function redeemPreferenceLink(token: string) {
  const found = await (await admin()).rpc("email_preference_token_redeem", { _token: token });
  if (found.error) throw databaseError(found.error, "This link could not be checked.");
  const row = Link.safeParse(found.data);
  return row.success ? { userId: row.data.user_id, purpose: row.data.purpose } : null;
}

/** Changes one person's choices from an email link and writes the consent record. */
export async function applyFromLink(
  userId: string,
  change: Partial<Record<EmailChoiceKey, boolean>>,
) {
  const saved = await (
    await admin()
  ).rpc("email_preferences_apply", {
    _user: userId,
    // A missing choice is left unchanged by the database.
    _reminders: change.reminders ?? (null as unknown as boolean),
    _marketing: change.marketing ?? (null as unknown as boolean),
    _source: "email_link",
  });
  if (saved.error) throw databaseError(saved.error, "Your choice could not be saved.");
  return EmailPreferences.parse(saved.data);
}
