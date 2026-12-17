import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { EmailChoice, EmailPreferences, type LinkResult } from "./email-preferences";
import { databaseError } from "./security-errors";

/** The signed-in person's own email choices. */
export const getEmailPreferences = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const result = await context.supabase.rpc("email_preferences_get");
    if (result.error)
      throw databaseError(result.error, "Your email preferences could not be loaded.");
    return EmailPreferences.parse(result.data);
  });

/** Switches one choice for the signed-in person; the database writes the consent record. */
export const setEmailPreference = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ kind: EmailChoice, on: z.boolean() }).parse(d))
  .handler(async ({ context, data }) => {
    const result = await context.supabase.rpc(
      "email_preferences_set",
      data.kind === "reminders" ? { _reminders: data.on } : { _marketing: data.on },
    );
    if (result.error) throw databaseError(result.error, "Your choice could not be saved.");
    return EmailPreferences.parse(result.data);
  });

const Token = z.string().min(20).max(100);
async function guard(token: string): Promise<{ status: "busy"; message: string } | null> {
  const { guardPublicToken, throttleMessage } = await import("@/lib/rate-limit.server");
  const verdict = await guardPublicToken({
    bucket: "email_preferences",
    token,
    perIp: { max: 60, windowSeconds: 600, blockSeconds: 900 },
    perToken: { max: 40, windowSeconds: 600, blockSeconds: 900 },
  });
  return verdict.allowed ? null : { status: "busy", message: throttleMessage(verdict) };
}

/**
 * Opens an email link without signing in. An "Unsubscribe from …" link switches its own choice
 * off straight away (unsubscribe: true); nothing about the person is returned but the switches.
 */
export const openEmailPreferenceLink = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ token: Token, unsubscribe: z.boolean() }).parse(d))
  .handler(async ({ data }): Promise<LinkResult> => {
    const busy = await guard(data.token);
    if (busy) return busy;
    const { redeemPreferenceLink, applyFromLink } = await import("./email-preferences.server");
    const link = await redeemPreferenceLink(data.token);
    if (!link) return { status: "invalid" };
    const preferences = await applyFromLink(
      link.userId,
      data.unsubscribe && link.purpose !== "manage" ? { [link.purpose]: false } : {},
    );
    return { status: "ok", purpose: link.purpose, preferences };
  });

/** Changes one switch from the public preferences page. */
export const setEmailPreferenceByLink = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ token: Token, kind: EmailChoice, on: z.boolean() }).parse(d),
  )
  .handler(async ({ data }): Promise<LinkResult> => {
    const busy = await guard(data.token);
    if (busy) return busy;
    const { redeemPreferenceLink, applyFromLink } = await import("./email-preferences.server");
    const link = await redeemPreferenceLink(data.token);
    if (!link) return { status: "invalid" };
    const preferences = await applyFromLink(link.userId, { [data.kind]: data.on });
    return { status: "ok", purpose: link.purpose, preferences };
  });
