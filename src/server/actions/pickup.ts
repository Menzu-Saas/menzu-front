"use server";

import { cookies } from "next/headers";
import { KITCHEN_ROLES } from "@/lib/role-home";
import { isUuid } from "@/lib/uuid";
import type { PickupBoardOrder, PickupCheck, PickupPassState } from "@/lib/pickup";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireMemberOf } from "@/server/auth";

/** Restaurant: checks a scanned or typed pickup code and, when the order is ready, hands it over. */
export async function verifyPickupAction(rid: string, code: string): Promise<PickupCheck> {
  const member = await requireMemberOf(rid, KITCHEN_ROLES);
  if (!member.ok) return { result: "error", message: member.error };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("verify_pickup_code", { p_restaurant_id: member.restaurantId, p_code: String(code ?? "").slice(0, 40) });
  if (error || !data) return { result: "error", message: "Não foi possível conferir o código agora." };
  return data as unknown as PickupCheck;
}

/** Restaurant: pickup orders in preparation and ready. */
export async function pickupBoardAction(rid: string): Promise<PickupBoardOrder[] | null> {
  const member = await requireMemberOf(rid, KITCHEN_ROLES);
  if (!member.ok) return null;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("pickup_board", { p_restaurant_id: member.restaurantId });
  return error ? null : ((data ?? []) as unknown as PickupBoardOrder[]);
}

/** Customer: the pickup code of their order (same receipt cookie as the order page). */
export async function pickupPassAction(orderId: string): Promise<PickupPassState | null> {
  if (!isUuid(orderId)) return null;
  const token = (await cookies()).get(`menzu_receipt_${orderId}`)?.value;
  if (!token) return null;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_public_pickup", { p_order_id: orderId, p_token: token });
  return error || !data ? null : (data as unknown as PickupPassState);
}
