import { z } from "zod";

/** The wording of one version of an automated email. */
export const EmailContent = z.object({
  subject: z.string().trim().min(1, "Add a subject line.").max(200),
  preview: z.string().trim().max(200).default(""),
  eyebrow: z.string().trim().max(60).default(""),
  headline: z.string().trim().min(1, "Add a headline.").max(120),
  body: z.string().trim().min(1, "Add a message.").max(4000),
  button_text: z.string().trim().min(1, "Add the button text.").max(60),
  privacy_note: z.string().trim().max(300).default(""),
  goodbye: z.array(z.string().max(120)).max(5).default([]),
  hello: z.array(z.string().max(120)).max(5).default([]),
  benefits: z
    .array(z.object({ title: z.string().max(60), text: z.string().max(200) }))
    .max(4)
    .default([]),
});
export type EmailContentType = z.infer<typeof EmailContent>;
/** Query key of the message queue shown in the Sent log. */
export const MESSAGES_KEY = ["admin", "email-messages"];
export const EmailRules = z.object({
  who: z.string(),
  when: z.string(),
  repeats: z.string(),
  stops: z.string(),
  button_target: z.string(),
});
export type EmailMeta = {
  kind: "welcome" | "nudge";
  audience: "talent" | "agency" | "everyone";
  /** Marketing emails offer "Unsubscribe from news and offers"; every other email, reminders. */
  message_type?: "service" | "marketing";
};
/** Values that can be inserted into the wording, each with the fallback used when it is missing. */
export const MERGE_FIELDS = {
  first_name: { label: "First name", fallback: "there" },
  agency_name: { label: "Agency name", fallback: "your agency" },
  document_name: { label: "Document name", fallback: "document" },
  expiry_date: { label: "Expiry date", fallback: "the date shown in your vault" },
  keep_by_date: { label: "Keep-by date", fallback: "your keep-by date" },
} as const;
export type MergeKey = keyof typeof MERGE_FIELDS;
export type Merge = Partial<Record<MergeKey, string | null>>;
const isMergeKey = (key: string): key is MergeKey => key in MERGE_FIELDS;
/** Fills in merge values; a missing value uses its fallback and an unknown field is removed. */
export function fillMerge(text: string, merge: Merge) {
  return text
    .replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (_match, raw: string) => {
      const key = raw.toLowerCase();
      if (!isMergeKey(key)) return "";
      return merge[key]?.trim() || MERGE_FIELDS[key].fallback;
    })
    .replace(/[ \t]{2,}/g, " ");
}
/** "18 May 2027" */
export const emailDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Johannesburg",
  });
const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export const EMAIL_SENDER = "TalVault <hello@talvault.com>";
const TAGLINE = "Your paperwork, sorted. Your career, in focus.";
/**
 * The fixed footer of every welcome, reminder, marketing and administrator-written email. It is
 * added by the renderer, so it is never part of the editable wording.
 */
export const EMAIL_FOOTER = {
  reason: "You're getting this email because you have a TalVault account.",
  preferences: "Manage email preferences",
  unsubscribe: {
    service: "Unsubscribe from reminders",
    marketing: "Unsubscribe from news and offers",
  },
  company:
    "TalVault, Ground Floor, 35 Ferguson Road, Illovo, Johannesburg, 2196 · hello@talvault.com",
} as const;
/** The footer line of invitation and security emails, which carry no unsubscribe link. */
export const ACCOUNT_EMAIL_FOOTER = "This is an account email, so it is always sent.";
/** Link fields the sender fills in for each recipient. */
export const EMAIL_LINK_FIELDS = {
  preferences: "{{preferences_url}}",
  unsubscribe: "{{unsubscribe_url}}",
} as const;
/** Where the public preferences page lives; previews point their footer links here. */
export const EMAIL_PREFERENCES_PATH = "/email-preferences";
const TEAL = "#086a70";
const STRIP = ["#7c3aed", "#2563eb", "#059669", "#d97706"];
const FONT = "Arial, Helvetica, sans-serif";
const AUDIENCE = { talent: "For talent", agency: "For agencies", everyone: "For members" };
export type EmailLinks = {
  button: string;
  /** "Manage email preferences"; left out, the {{preferences_url}} field stays for the sender. */
  preferences?: string;
  /** One-click unsubscribe; left out, the {{unsubscribe_url}} field stays for the sender. */
  unsubscribe?: string;
  /** Absolute address of the teal TalVault logo; left out when the site address is not set. */
  logo: string | null;
};
/** The email exactly as it is sent: subject, preview line, HTML and a plain-text version. */
export function renderCentreEmail(
  raw: EmailContentType,
  meta: EmailMeta,
  merge: Merge,
  links: EmailLinks,
) {
  const fill = (s: string) => fillMerge(s, merge),
    c = {
      ...raw,
      subject: fill(raw.subject),
      preview: fill(raw.preview),
      eyebrow: fill(raw.eyebrow),
      headline: fill(raw.headline),
      button_text: fill(raw.button_text),
      privacy_note: fill(raw.privacy_note),
    },
    paragraphs = fill(raw.body)
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean),
    preferences = links.preferences ?? EMAIL_LINK_FIELDS.preferences,
    unsubscribe = links.unsubscribe ?? EMAIL_LINK_FIELDS.unsubscribe,
    unsubscribeText = EMAIL_FOOTER.unsubscribe[meta.message_type ?? "service"];
  const list = (title: string, items: string[], colour: string) =>
    items.length
      ? `<td width="50%" valign="top" style="padding:0 8px 0 0;font-family:${FONT};font-size:15px;line-height:22px;color:#1f2937;"><p style="margin:0 0 6px;font-weight:bold;color:${colour};">${title}</p>${items.map((i) => `<p style="margin:0 0 4px;">${escape(fill(i))}</p>`).join("")}</td>`
      : "";
  const html = `<!doctype html>
<html lang="en" dir="ltr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>${escape(c.subject)}</title></head>
<body style="margin:0;padding:0;background-color:#ffffff;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escape(c.preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#ffffff;"><tr><td align="center" style="padding:0;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
<tr><td style="padding:20px 24px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td align="left">${links.logo ? `<img src="${escape(links.logo)}" alt="TalVault" height="32" style="display:block;height:32px;border:0;">` : `<span style="font-family:${FONT};font-size:22px;font-weight:bold;color:${TEAL};">TalVault</span>`}</td>
<td align="right" style="font-family:${FONT};font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#4b5563;">${AUDIENCE[meta.audience]}</td></tr></table></td></tr>
<tr><td style="padding:0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${STRIP.map((colour) => `<td height="4" style="height:4px;line-height:4px;font-size:4px;background-color:${colour};">&nbsp;</td>`).join("")}</tr></table></td></tr>
<tr><td style="background-color:${TEAL};padding:32px 24px;">
${c.eyebrow ? `<p style="margin:0 0 10px;font-family:${FONT};font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#d1f0f1;">${escape(c.eyebrow)}</p>` : ""}
<h1 style="margin:0;font-family:${FONT};font-size:36px;line-height:42px;font-weight:bold;color:#ffffff;">${escape(c.headline)}</h1></td></tr>
<tr><td style="background-color:#ffffff;padding:28px 24px 8px;font-family:${FONT};font-size:16px;line-height:25px;color:#1f2937;">
${paragraphs.map((p) => `<p style="margin:0 0 16px;">${escape(p).replaceAll("\n", "<br>")}</p>`).join("\n")}
</td></tr>
${
  c.goodbye.length || c.hello.length
    ? `<tr><td style="padding:0 24px 12px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${list("Say goodbye to", c.goodbye, "#b45309")}${list("Say hello to", c.hello, TEAL)}</tr></table></td></tr>`
    : ""
}
${c.benefits.map((b) => `<tr><td style="padding:0 24px 10px;font-family:${FONT};font-size:15px;line-height:22px;color:#1f2937;"><strong style="color:${TEAL};">${escape(fill(b.title))}</strong><br>${escape(fill(b.text))}</td></tr>`).join("\n")}
<tr><td align="left" style="padding:12px 24px 24px;">
<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${escape(links.button)}" style="height:48px;v-text-anchor:middle;width:280px;" arcsize="17%" stroke="f" fillcolor="${TEAL}"><w:anchorlock/><center style="color:#ffffff;font-family:${FONT};font-size:16px;font-weight:bold;">${escape(c.button_text)}</center></v:roundrect><![endif]-->
<!--[if !mso]><!--><a href="${escape(links.button)}" style="display:inline-block;min-height:20px;padding:14px 28px;background-color:${TEAL};border-radius:8px;font-family:${FONT};font-size:16px;line-height:20px;font-weight:bold;color:#ffffff;text-decoration:none;">${escape(c.button_text)}</a><!--<![endif]-->
</td></tr>
${c.privacy_note ? `<tr><td style="padding:0 24px 24px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:14px 16px;background-color:#f1f8f8;border-left:4px solid ${TEAL};font-family:${FONT};font-size:14px;line-height:21px;color:#1f2937;">${escape(c.privacy_note)}</td></tr></table></td></tr>` : ""}
<tr><td style="padding:0 24px 28px;font-family:${FONT};font-size:16px;line-height:25px;color:#1f2937;">The TalVault team</td></tr>
<tr><td style="background-color:#fbf7f1;padding:24px;font-family:${FONT};font-size:13px;line-height:20px;color:#4b5563;">
<p style="margin:0 0 10px;font-weight:bold;color:#1f2937;">${TAGLINE}</p>
<p style="margin:0 0 10px;">${escape(EMAIL_FOOTER.reason)}</p>
<p style="margin:0 0 10px;"><a href="${escape(preferences)}" style="color:${TEAL};">${EMAIL_FOOTER.preferences}</a> &nbsp;·&nbsp; <a href="${escape(unsubscribe)}" style="color:${TEAL};">${unsubscribeText}</a></p>
<p style="margin:0;">${escape(EMAIL_FOOTER.company)}</p></td></tr>
</table></td></tr></table></body></html>`;
  const text = [
    c.headline.toUpperCase(),
    "",
    ...paragraphs.flatMap((p) => [p, ""]),
    ...(c.goodbye.length ? ["Say goodbye to:", ...c.goodbye.map((i) => `- ${fill(i)}`), ""] : []),
    ...(c.hello.length ? ["Say hello to:", ...c.hello.map((i) => `- ${fill(i)}`), ""] : []),
    ...c.benefits.flatMap((b) => [`${fill(b.title)}: ${fill(b.text)}`]),
    ...(c.benefits.length ? [""] : []),
    `${c.button_text}: ${links.button}`,
    "",
    ...(c.privacy_note ? [c.privacy_note, ""] : []),
    "The TalVault team",
    "",
    "--",
    TAGLINE,
    EMAIL_FOOTER.reason,
    `${EMAIL_FOOTER.preferences}: ${preferences}`,
    `${unsubscribeText}: ${unsubscribe}`,
    EMAIL_FOOTER.company,
  ].join("\n");
  return { subject: c.subject, preview: c.preview, html, text };
}
/** Puts one recipient's own links into an email rendered with the link fields left in. */
export function fillEmailLinks<T extends { html: string; text: string }>(
  email: T,
  urls: { preferences: string; unsubscribe: string },
): T {
  const put = (s: string, safe: (v: string) => string) =>
    s
      .replaceAll(EMAIL_LINK_FIELDS.preferences, safe(urls.preferences))
      .replaceAll(EMAIL_LINK_FIELDS.unsubscribe, safe(urls.unsubscribe));
  return { ...email, html: put(email.html, escape), text: put(email.text, (v) => v) };
}

/** Automated emails go out on weekdays between 08:00 and 18:00, South African time. */
export function sendWindowOpen(now: Date) {
  const sast = new Date(now.getTime() + 2 * 3600_000),
    day = sast.getUTCDay(),
    hour = sast.getUTCHours();
  return day >= 1 && day <= 5 && hour >= 8 && hour < 18;
}
export const NUDGE_GAP_DAYS = 3;
export type HoldInput = {
  kind: "welcome" | "nudge";
  messageType: "service" | "marketing";
  state: "live" | "draft" | "paused";
  domainVerified: boolean;
  pausedAll: boolean;
  /** The person asked to stop reminders. */
  optedOut: boolean;
  /** The person agreed to marketing emails. */
  marketingOptIn: boolean;
  /** The account is paused or suspended. */
  accountBlocked: boolean;
  lastNudgeAt: string | null;
  now: Date;
};
/**
 * Why an automated email is held back, in plain words, or null when it may be sent. Opted-out
 * people still receive welcome and security emails.
 */
export function holdReason(i: HoldInput): string | null {
  if (!i.domainVerified) return "The sending domain is not verified";
  if (i.pausedAll) return "All automated emails are paused";
  if (i.state !== "live")
    return i.state === "draft" ? "This email is a draft" : "This email is paused";
  if (i.messageType === "marketing" && !i.marketingOptIn)
    return "The person has not opted in to marketing emails";
  if (i.kind === "nudge") {
    if (i.optedOut) return "The person stopped these reminders";
    if (i.accountBlocked) return "The account is paused or suspended";
    if (
      i.lastNudgeAt &&
      i.now.getTime() - new Date(i.lastNudgeAt).getTime() < NUDGE_GAP_DAYS * 86400_000
    )
      return `Another reminder was sent in the last ${NUDGE_GAP_DAYS} days`;
  }
  if (!sendWindowOpen(i.now)) return "Outside weekday sending hours (08:00–18:00)";
  return null;
}
