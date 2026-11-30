"use server";

import { fieldErrors, type FieldErrors } from "@/lib/schemas/auth";
import { customPlanSchema, type CustomPlanInput } from "@/lib/schemas/custom-plan";
import { parseMenzuError } from "@/lib/order-errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireMemberOf } from "@/server/auth";

export type CustomPlanResult = { ok: true } | { ok: false; error?: string; fieldErrors?: FieldErrors };

/** Saves a request for a custom plan. OWNER only; the database limits it to a few per day. */
export async function requestCustomPlanAction(rid: string, input: CustomPlanInput): Promise<CustomPlanResult> {
  const member = await requireMemberOf(rid, ["OWNER"]);
  if (!member.ok) return { ok: false, error: member.error };
  const parsed = customPlanSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("request_custom_plan", {
    p_restaurant_id: member.restaurantId, p_units: parsed.data.units, p_orders_per_month: parsed.data.ordersPerMonth,
    p_phone: parsed.data.phone, p_message: parsed.data.message ?? "",
  });
  if (error) {
    const e = parseMenzuError(error);
    return { ok: false, error: e.code === "UNKNOWN" ? "Não foi possível enviar agora. Tente novamente." : e.message };
  }
  return { ok: true };
}
