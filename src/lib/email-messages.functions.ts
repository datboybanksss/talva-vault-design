import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { assertReportPermission } from "./reports-access";
import { databaseError } from "./security-errors";
import { EmailContent } from "./email-centre";

const People = z.array(z.string().min(1).max(80)).min(1).max(1000);
const Type = z.enum(["service", "marketing"]);
const Counts = z.object({
  selected: z.number(),
  included: z.number(),
  no_account: z.number(),
  opted_out: z.number(),
  not_opted_in: z.number(),
});
export type MessageCounts = z.infer<typeof Counts>;

/** Who of the selected people can receive this type of message. Counts only: no addresses. */
export const getMessageAudience = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ people: People, type: Type }).parse(d))
  .handler(async ({ context, data }) => {
    const result = await context.supabase.rpc("email_centre_message_audience", {
      _people: data.people,
      _type: data.type,
    });
    if (result.error) throw databaseError(result.error, "The recipients could not be checked.");
    return Counts.parse(result.data);
  });

/**
 * Queues a message to the selected people. Sending is not connected yet, so the database
 * holds it ("Held until email setup"); more than 25 recipients waits for a second administrator.
 */
export const createPeopleMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        content: EmailContent,
        type: Type,
        template: z.string().max(60).nullable(),
        people: People,
        scheduled_for: z.string().datetime().nullable(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const result = await context.supabase.rpc("email_centre_message_create", {
      _content: data.content,
      _type: data.type,
      // An empty value means the message was written from blank.
      _template: data.template ?? "",
      _people: data.people,
      ...(data.scheduled_for ? { _scheduled: data.scheduled_for } : {}),
    });
    if (result.error) throw databaseError(result.error, "The message could not be queued.");
    return z
      .object({ id: z.string(), status: z.enum(["held", "awaiting_approval"]), counts: Counts })
      .parse(result.data);
  });

export const decidePeopleMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid(), approve: z.boolean() }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const result = await context.supabase.rpc("email_centre_message_decide", {
      _id: data.id,
      _approve: data.approve,
    });
    if (result.error) throw databaseError(result.error, "The decision could not be saved.");
    return { ok: true };
  });

export const cancelPeopleMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const result = await context.supabase.rpc("email_centre_message_cancel", { _id: data.id });
    if (result.error) throw databaseError(result.error, "The message could not be cancelled.");
    return { ok: true };
  });

/** The message queue for the Sent log: wording, counts and status. Never an address. */
export const listPeopleMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertReportPermission(context.supabase, "view_reports");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const rows = await context.supabase
      .from("email_centre_messages")
      .select(
        "id,created_by,created_at,template_key,message_type,content,counts,scheduled_for,status,source,decided_by,decided_at,cancelled_at",
      )
      .order("created_at", { ascending: false })
      .limit(200);
    if (rows.error) throw databaseError(rows.error, "The message log could not be loaded.");
    const admins = [
      ...new Set(
        rows.data.filter((m) => m.source === "people").flatMap((m) => [m.created_by, m.decided_by]),
      ),
    ].filter((id): id is string => typeof id === "string");
    const names = admins.length
      ? await supabaseAdmin.from("profiles").select("id,display_name,first_name").in("id", admins)
      : { data: [], error: null };
    if (names.error) throw databaseError(names.error, "The message log could not be loaded.");
    const name = new Map(
      (names.data ?? []).map((p) => [
        p.id,
        p.display_name?.trim() || p.first_name?.trim() || "An administrator",
      ]),
    );
    return {
      me: context.userId,
      messages: rows.data.map((m) => {
        const content = EmailContent.safeParse(m.content),
          counts = Counts.safeParse(m.counts);
        return {
          id: m.id,
          created_at: m.created_at,
          automatic: m.source !== "people",
          mine: m.source === "people" && m.created_by === context.userId,
          author: m.source === "people" ? (name.get(m.created_by) ?? "An administrator") : null,
          decided_by: m.decided_by ? (name.get(m.decided_by) ?? "An administrator") : null,
          type: m.message_type,
          subject: content.success ? content.data.subject : "Subject not recorded",
          recipients: counts.success ? counts.data.included : 0,
          left_out: counts.success ? counts.data.selected - counts.data.included : 0,
          scheduled_for: m.scheduled_for,
          status: m.status,
        };
      }),
    };
  });
