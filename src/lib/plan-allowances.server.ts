import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { databaseError } from "./security-errors";
import {
  allowanceNotice,
  limitMessage,
  PlanRow,
  type AllowanceKey,
  type LimitCode,
  type PlanRowType,
} from "./plan-allowances";

type Db = SupabaseClient<Database>;
const CODES = ["size", "storage", "personal_shares"] as const;

/** The signed-in talent's plan and use, or null for someone with no talent account. */
export async function myPlanRow(supabase: Db): Promise<PlanRowType | null> {
  const { data, error } = await supabase.rpc("my_plan");
  if (error) throw databaseError(error, "Your plan could not be loaded. Please try again.");
  return data ? PlanRow.parse(data) : null;
}
/**
 * Asks the database whether the caller's plan allows a new upload or personal share.
 * A refusal is recorded there and thrown here in plain words; nothing existing is touched.
 */
export async function assertPlanAllows(
  supabase: Db,
  action: "upload" | "personal_share",
  bytes?: number | null,
): Promise<PlanRowType | null> {
  const { data, error } = await supabase.rpc("plan_check", {
    _action: action,
    ...(typeof bytes === "number" ? { _bytes: bytes } : {}),
  });
  if (error) throw databaseError(error, "Your plan could not be checked. Please try again.");
  const verdict =
    data && typeof data === "object" && !Array.isArray(data) ? data : { allowed: true };
  if (!("user_id" in verdict)) return null;
  const row = PlanRow.parse(verdict),
    code: LimitCode | undefined = CODES.find((c) => c === verdict["code"]);
  if (verdict["allowed"] === false && code) throw new Error(limitMessage(code, row));
  return row;
}
/** The 80% (or limit) notice for one allowance after an action, read fresh. */
export async function noticeAfter(supabase: Db, key: AllowanceKey): Promise<string | null> {
  try {
    const row = await myPlanRow(supabase);
    return row ? allowanceNotice(row, key) : null;
  } catch {
    return null;
  }
}
/** Why an analysis was skipped for this person's plan, in plain words. */
export async function aiPlanNote(userId: string, errorCode: string | null): Promise<string | null> {
  if (errorCode !== "plan_no_ai" && errorCode !== "plan_limit") return null;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.rpc("plan_allowance_rows", { _only: userId });
  const row = PlanRow.safeParse(data?.[0]);
  if (!row.success) return null;
  return limitMessage(errorCode === "plan_no_ai" ? "no_ai" : "ai", row.data);
}
