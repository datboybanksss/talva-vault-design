import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { assertReportPermission } from "./reports-access";
import { databaseError } from "./security-errors";
import { REPORT_ROLES } from "./reports-contract";
import { EmailContent, EmailRules } from "./email-centre";

const Template = z.object({
  key: z.string(),
  name: z.string(),
  audience: z.enum(["talent", "agency", "everyone"]),
  kind: z.enum(["welcome", "nudge"]),
  message_type: z.enum(["service", "marketing"]),
  state: z.enum(["live", "draft", "paused"]),
  locked_reason: z.string().nullable(),
  rules: EmailRules,
  live_version_id: z.string().nullable(),
});
const Version = z.object({
  id: z.string(),
  template_key: z.string(),
  version: z.number(),
  content: EmailContent,
  status: z.enum(["pending", "live", "superseded", "rejected"]),
  created_by: z.string().nullable(),
  created_at: z.string(),
  decided_by: z.string().nullable(),
  decided_at: z.string().nullable(),
});
/** Everything the Email centre shows. Names only: no email addresses leave the server. */
export const getEmailCentre = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertReportPermission(context.supabase, "view_reports");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [role, settings, templates, versions, talent, staff] = await Promise.all([
      context.supabase.from("reports_access").select("role").eq("user_id", context.userId).single(),
      context.supabase.from("email_centre_settings").select("*").single(),
      context.supabase.from("email_centre_templates").select("*").order("sort"),
      context.supabase
        .from("email_centre_versions")
        .select("*")
        .order("version", { ascending: false }),
      supabaseAdmin
        .from("talent_profiles")
        .select("user_id,full_name")
        .is("deleted_at", null)
        .order("full_name")
        .limit(200),
      supabaseAdmin.from("agency_members").select("user_id,agency_id").limit(200),
    ]);
    const failed =
      role.error ??
      settings.error ??
      templates.error ??
      versions.error ??
      talent.error ??
      staff.error;
    if (failed || !role.data || !settings.data)
      throw databaseError(failed, "The Email centre could not be loaded.");
    const access = role.data,
      sending = settings.data;
    const admins = [
      ...new Set(
        (versions.data ?? []).flatMap((v) => [v.created_by, v.decided_by]).filter((id) => !!id),
      ),
    ].filter((id): id is string => typeof id === "string");
    const staffIds = (staff.data ?? []).map((m) => m.user_id);
    const [names, agencies] = await Promise.all([
      supabaseAdmin
        .from("profiles")
        .select("id,display_name,first_name")
        .in("id", [...admins, ...staffIds]),
      supabaseAdmin.from("agencies").select("id,name"),
    ]);
    const lookupFailed = names.error ?? agencies.error;
    if (lookupFailed) throw databaseError(lookupFailed, "The Email centre could not be loaded.");
    const profile = new Map((names.data ?? []).map((p) => [p.id, p])),
      agencyName = new Map((agencies.data ?? []).map((a) => [a.id, a.name.trim()]));
    const first = (name: string | null | undefined) => (name ?? "").trim().split(/\s+/)[0] ?? "";
    return {
      role: z.enum(REPORT_ROLES).parse(access.role),
      me: context.userId,
      settings: {
        paused_all: sending.paused_all,
        sending_domain: sending.sending_domain,
        domain_verified: sending.domain_verified,
      },
      templates: z.array(Template).parse(templates.data),
      versions: z.array(Version).parse(versions.data),
      admins: Object.fromEntries(
        admins.map((id) => {
          const p = profile.get(id);
          return [id, p?.display_name?.trim() || p?.first_name?.trim() || "An administrator"];
        }),
      ),
      /** Real people to preview an email as: a name and, for staff, the agency. */
      people: [
        ...(talent.data ?? []).map((t) => ({
          id: t.user_id ?? `talent:${t.full_name}`,
          label: `${t.full_name?.trim() || "Name not recorded"} · Talent`,
          audience: "talent" as const,
          first_name: first(t.full_name),
          agency_name: "",
        })),
        ...(staff.data ?? []).map((m) => {
          const p = profile.get(m.user_id),
            agency = agencyName.get(m.agency_id) ?? "";
          return {
            id: `${m.user_id}:${m.agency_id}`,
            label: `${p?.display_name?.trim() || p?.first_name?.trim() || "Name not recorded"} · ${agency || "Agency"}`,
            audience: "agency" as const,
            first_name: p?.first_name?.trim() || first(p?.display_name),
            agency_name: agency,
          };
        }),
      ],
    };
  });
export const saveEmailVersion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ key: z.string().max(60), content: EmailContent }).parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertReportPermission(context.supabase, "send_messages");
    const result = await context.supabase.rpc("email_centre_save_version", {
      _key: data.key,
      _content: data.content,
    });
    if (result.error)
      throw databaseError(result.error, "The new version could not be saved. Please try again.");
    return { id: result.data };
  });
export const decideEmailVersion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ versionId: z.string().uuid(), approve: z.boolean() }).parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertReportPermission(context.supabase, "approve_large_sends");
    const result = await context.supabase.rpc("email_centre_decide", {
      _version: data.versionId,
      _approve: data.approve,
    });
    if (result.error)
      throw databaseError(result.error, "The decision could not be saved. Please try again.");
    return { ok: true };
  });
export const setEmailsPaused = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ paused: z.boolean() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertReportPermission(context.supabase, "send_messages");
    const result = await context.supabase.rpc("email_centre_set_paused", { _paused: data.paused });
    if (result.error)
      throw databaseError(result.error, "The switch could not be changed. Please try again.");
    return { ok: true };
  });
export const setEmailState = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ key: z.string().max(60), state: z.enum(["live", "draft", "paused"]) }).parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertReportPermission(context.supabase, "send_messages");
    const result = await context.supabase.rpc("email_centre_set_state", {
      _key: data.key,
      _state: data.state,
    });
    if (result.error)
      throw databaseError(result.error, "The status could not be changed. Please try again.");
    return { ok: true };
  });
