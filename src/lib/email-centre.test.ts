import { describe, it, expect } from "vitest";
import {
  ACCOUNT_EMAIL_FOOTER,
  EMAIL_FOOTER,
  EMAIL_LINK_FIELDS,
  fillEmailLinks,
  EmailContent,
  fillMerge,
  holdReason,
  renderCentreEmail,
  sendWindowOpen,
  emailDate,
} from "./email-centre";
import { buildInvitationEmail } from "./invitation-email";
import { buildSignInCodeEmail } from "./mfa.server";

const content = EmailContent.parse({
  subject: "Welcome to TalVault, {{agency_name}}",
  preview: "Your workspace is ready.",
  eyebrow: "Welcome",
  headline: "Sign in. Keep your 20%.",
  body: "Hi {{first_name}},\n\nSign in before {{keep_by_date}}. <b>{{unknown_field}}</b>",
  button_text: "Open my workspace",
  privacy_note: "Everything you upload stays private until you choose to share it.",
  goodbye: ["Chasing documents"],
  hello: ["One place"],
  benefits: [{ title: "Private by default", text: "Only you can see your vault." }],
});
const links = {
  button: "https://example.test/go/a?x=1&y=2",
  preferences: "https://example.test/email/preferences",
  unsubscribe: "https://example.test/email-preferences?token=u&x=1",
  logo: null,
};
describe("automated email wording", () => {
  it("falls back when a merge value is missing and never shows a raw field name", () => {
    const email = renderCentreEmail(content, { kind: "nudge", audience: "agency" }, {}, links);
    expect(email.subject).toBe("Welcome to TalVault, your agency");
    expect(email.html).toContain("Hi there,");
    expect(email.text).toContain("Hi there,");
    expect(email.html + email.text + email.subject).not.toMatch(/\{\{|\}\}|unknown_field/);
    expect(fillMerge("Hi {{first_name}}", { first_name: "  " })).toBe("Hi there");
  });
  it("uses the person's details when they are known and escapes them", () => {
    const email = renderCentreEmail(
      content,
      { kind: "welcome", audience: "agency" },
      {
        first_name: "Thandi",
        agency_name: "A&B <Talent>",
        keep_by_date: emailDate("2027-05-18T10:00:00Z"),
      },
      links,
    );
    expect(email.subject).toBe("Welcome to TalVault, A&B <Talent>");
    expect(email.html).toContain("Hi Thandi,");
    expect(email.html).toContain("18 May 2027");
    expect(email.html).toContain("&lt;b&gt;");
    expect(email.html).not.toContain("<b>");
  });
  it("has one button, the plain-text version, the footer and no emoji", () => {
    const email = renderCentreEmail(content, { kind: "nudge", audience: "talent" }, {}, links);
    expect(email.html.match(/<a href="https:\/\/example\.test\/go\/a/g)).toHaveLength(1);
    expect(email.html).toContain("https://example.test/go/a?x=1&amp;y=2");
    expect(email.text).toContain("Open my workspace: https://example.test/go/a?x=1&y=2");
    for (const part of [email.html, email.text]) {
      expect(part).toContain("Your paperwork, sorted. Your career, in focus.");
      expect(part).toContain(
        "TalVault, Ground Floor, 35 Ferguson Road, Illovo, Johannesburg, 2196 · hello@talvault.com",
      );
      expect(part).toContain("The TalVault team");
      expect(part).toContain("Manage email preferences");
      expect(part).not.toMatch(/\p{Extended_Pictographic}/u);
    }
    expect(email.html).toContain("TalVault");
  });
});
describe("the fixed email footer", () => {
  const kinds = [
    { name: "welcome", meta: { kind: "welcome", audience: "talent" } },
    { name: "nudge", meta: { kind: "nudge", audience: "agency" } },
    { name: "marketing", meta: { kind: "nudge", audience: "everyone", message_type: "marketing" } },
    {
      name: "admin-written message",
      meta: { kind: "nudge", audience: "everyone", message_type: "service" },
    },
  ] as const;
  it.each(kinds)("is on every $name email, in the HTML and the plain text", ({ meta }) => {
    const email = renderCentreEmail(content, meta, {}, links),
      unsubscribe =
        "message_type" in meta && meta.message_type === "marketing"
          ? "Unsubscribe from news and offers"
          : "Unsubscribe from reminders";
    for (const part of [email.html, email.text]) {
      expect(part).toContain("You're getting this email because you have a TalVault account.");
      expect(part).toContain("Manage email preferences");
      expect(part).toContain(unsubscribe);
      expect(part).toContain(EMAIL_FOOTER.company);
      expect(part).not.toContain(ACCOUNT_EMAIL_FOOTER);
    }
    // Below the privacy note, with both links on one line.
    expect(email.html.indexOf(EMAIL_FOOTER.reason)).toBeGreaterThan(
      email.html.indexOf("Everything you upload stays private"),
    );
    expect(email.html).toMatch(
      /<p[^>]*><a href="https:\/\/example\.test\/email\/preferences"[^>]*>Manage email preferences<\/a> &nbsp;·&nbsp; <a href="https:\/\/example\.test\/email-preferences\?token=u&amp;x=1"[^>]*>Unsubscribe from [a-z ]+<\/a><\/p>/,
    );
    expect(email.text).toContain(
      `${unsubscribe}: https://example.test/email-preferences?token=u&x=1`,
    );
  });
  it("leaves link fields for the sender and fills them per recipient", () => {
    const held = renderCentreEmail(
      content,
      { kind: "nudge", audience: "talent" },
      {},
      { button: links.button, logo: null },
    );
    for (const part of [held.html, held.text]) {
      expect(part).toContain(EMAIL_LINK_FIELDS.preferences);
      expect(part).toContain(EMAIL_LINK_FIELDS.unsubscribe);
    }
    const sent = fillEmailLinks(held, {
      preferences: "https://talvault.test/email-preferences?token=a",
      unsubscribe: "https://talvault.test/email-preferences?token=b&c=1",
    });
    expect(sent.html + sent.text).not.toMatch(/\{\{|\}\}/);
    expect(sent.html).toContain('href="https://talvault.test/email-preferences?token=b&amp;c=1"');
    expect(sent.text).toContain("https://talvault.test/email-preferences?token=b&c=1");
  });
  it("cannot be changed or removed through the editable wording", () => {
    const stripped = renderCentreEmail(
      { ...content, privacy_note: "", body: "No footer please {{unsubscribe_url}}" },
      { kind: "welcome", audience: "talent" },
      {},
      links,
    );
    expect(stripped.html).toContain("Unsubscribe from reminders");
    expect(stripped.html).toContain(EMAIL_FOOTER.company);
    expect(Object.keys(EmailContent.shape)).not.toContain("footer");
  });
  it("is absent from invitation and security emails, which say they are always sent", () => {
    const invite = buildInvitationEmail({
        variant: "talent",
        body: "Hi,\n\nYou have been invited.",
        subject: "You're invited to TalVault",
        inviteUrl: "https://example.test/invite/talent/abc",
        expiryDate: "18 May 2027",
        recipientEmail: "person@example.com",
      }),
      code = buildSignInCodeEmail("123456");
    for (const email of [invite, code])
      for (const part of [email.html, email.text]) {
        expect(part).toContain("This is an account email, so it is always sent.");
        expect(part).not.toMatch(/unsubscribe/i);
        expect(part).not.toContain("Manage email preferences");
      }
  });
});
describe("sending rules", () => {
  const weekday = new Date("2026-12-01T08:00:00Z"); // Tuesday 10:00 SAST
  const base = {
    kind: "nudge" as const,
    messageType: "service" as const,
    state: "live" as const,
    domainVerified: true,
    pausedAll: false,
    optedOut: false,
    marketingOptIn: false,
    accountBlocked: false,
    lastNudgeAt: null,
    now: weekday,
  };
  it("sends on weekdays between 08:00 and 18:00 South African time only", () => {
    expect(sendWindowOpen(weekday)).toBe(true);
    expect(sendWindowOpen(new Date("2026-12-01T05:59:00Z"))).toBe(false);
    expect(sendWindowOpen(new Date("2026-12-01T16:00:00Z"))).toBe(false);
    expect(sendWindowOpen(new Date("2026-12-05T08:00:00Z"))).toBe(false);
    expect(holdReason(base)).toBeNull();
  });
  it("keeps everything off while the sending domain is unverified or all emails are paused", () => {
    expect(holdReason({ ...base, domainVerified: false })).toBe(
      "The sending domain is not verified",
    );
    expect(holdReason({ ...base, pausedAll: true })).toBe("All automated emails are paused");
  });
  it("sends at most one reminder per person every 3 days", () => {
    expect(holdReason({ ...base, lastNudgeAt: "2026-11-29T09:00:00Z" })).toMatch(/last 3 days/);
    expect(holdReason({ ...base, lastNudgeAt: "2026-11-28T07:00:00Z" })).toBeNull();
  });
  it("stops reminders for opted-out, paused or suspended people, but not welcome emails", () => {
    expect(holdReason({ ...base, optedOut: true })).toBe("The person stopped these reminders");
    expect(holdReason({ ...base, accountBlocked: true })).toBe(
      "The account is paused or suspended",
    );
    expect(holdReason({ ...base, kind: "welcome", optedOut: true })).toBeNull();
  });
  it("sends marketing only to people who opted in, and never a draft or paused email", () => {
    expect(holdReason({ ...base, messageType: "marketing" })).toMatch(/not opted in/);
    expect(holdReason({ ...base, messageType: "marketing", marketingOptIn: true })).toBeNull();
    expect(holdReason({ ...base, state: "draft" })).toBe("This email is a draft");
    expect(holdReason({ ...base, state: "paused" })).toBe("This email is paused");
  });
});
