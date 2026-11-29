import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { assertReportPermission } from "./reports-access";
import { databaseError } from "./security-errors";
import { PlanAllowances, PlanRow } from "./plan-allowances";

/** The signed-in talent's plan, cycle and allowance use. Null for people with no talent account. */
export const getMyPlan = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { myPlanRow } = await import("./plan-allowances.server");
    const [row, current] = await Promise.all([
      myPlanRow(context.supabase),
      context.supabase.rpc("plan_allowances_at"),
    ]);
    if (current.error) throw databaseError(current.error, "Your plan could not be loaded.");
    const allowances = PlanAllowances.safeParse(current.data);
    return { plan: row, plus: allowances.success ? allowances.data.plus : null };
  });

const Version = z.object({
  id: z.string(),
  effective_from: z.string(),
  allowances: PlanAllowances,
  note: z.string().nullable(),
  created_by: z.string().nullable(),
  created_at: z.string(),
  cancelled_at: z.string().nullable(),
});
/** Launch admin → Plan settings: the allowances in force, scheduled changes and Plus set by hand. */
export const getPlanSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertReportPermission(context.supabase, "view_reports");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [versions, grants, talent, rows, role] = await Promise.all([
      context.supabase
        .from("plan_allowance_versions")
        .select("id,effective_from,allowances,note,created_by,created_at,cancelled_at")
        .order("effective_from", { ascending: false })
        .order("created_at", { ascending: false }),
      context.supabase
        .from("talent_plus_grants")
        .select("id,user_id,starts_at,ends_at,reason")
        .order("starts_at", { ascending: false }),
      supabaseAdmin
        .from("talent_profiles")
        .select("user_id,full_name,is_test")
        .is("deleted_at", null)
        .not("user_id", "is", null)
        .order("full_name")
        .limit(1000),
      supabaseAdmin.rpc("plan_allowance_rows"),
      context.supabase.from("reports_access").select("role").eq("user_id", context.userId).single(),
    ]);
    const failed = versions.error ?? grants.error ?? talent.error ?? rows.error ?? role.error;
    if (failed) throw databaseError(failed, "Plan settings could not be loaded.");
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Johannesburg" }).format(
      new Date(),
    );
    const all = z.array(Version).parse(versions.data ?? []),
      live = all.filter((v) => !v.cancelled_at),
      current = live.find((v) => v.effective_from <= today) ?? null,
      plans = new Map(
        z
          .array(PlanRow)
          .parse(rows.data ?? [])
          .map((r) => [r.user_id, r]),
      );
    const name = new Map(
      (talent.data ?? []).map((t) => [t.user_id, t.full_name?.trim() || "Name not recorded"]),
    );
    return {
      can_edit: role.data?.role === "owner",
      today,
      current,
      scheduled: live.filter((v) => v.effective_from > today),
      earlier: live.filter((v) => v.effective_from <= today && v.id !== current?.id),
      plus: (grants.data ?? []).map((g) => ({
        id: g.id,
        user_id: g.user_id,
        name: name.get(g.user_id) ?? "Name not recorded",
        starts_at: g.starts_at,
        ends_at: g.ends_at,
        reason: g.reason,
      })),
      /** Talent accounts for the "set Plus" picker: a name, the plan now and whether it is a Test account. */
      talent: (talent.data ?? []).flatMap((t) =>
        t.user_id
          ? [
              {
                user_id: t.user_id,
                name: t.full_name?.trim() || "Name not recorded",
                is_test: t.is_test,
                plan: plans.get(t.user_id)?.plan ?? null,
                plus_source: plans.get(t.user_id)?.plus_source ?? null,
              },
            ]
          : [],
      ),
    };
  });
export const schedulePlanAllowances = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        allowances: PlanAllowances,
        effective_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        note: z.string().trim().max(300).optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertReportPermission(context.supabase, "manage_prices");
    const result = await context.supabase.rpc("plan_allowances_schedule", {
      _allowances: data.allowances,
      _effective_from: data.effective_from,
      ...(data.note ? { _note: data.note } : {}),
    });
    if (result.error) throw databaseError(result.error, "The change could not be saved.");
    return { id: result.data };
  });
export const cancelPlanAllowances = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertReportPermission(context.supabase, "manage_prices");
    const result = await context.supabase.rpc("plan_allowances_cancel", { _id: data.id });
    if (result.error) throw databaseError(result.error, "The change could not be cancelled.");
    return { ok: true };
  });
export const setPlusPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        user_id: z.string().uuid(),
        on: z.boolean(),
        reason: z.string().trim().min(3).max(300),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertReportPermission(context.supabase, "manage_prices");
    const result = await context.supabase.rpc("plan_plus_set", {
      _user: data.user_id,
      _on: data.on,
      _reason: data.reason,
    });
    if (result.error) throw databaseError(result.error, "The plan could not be changed.");
    return { ok: true };
  });
