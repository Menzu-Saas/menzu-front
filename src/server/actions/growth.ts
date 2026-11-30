"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { isValidBrPhone, onlyDigits } from "@/lib/phone";
import { MANAGEMENT_ROLES } from "@/lib/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/uuid";
import { requireMemberOf } from "@/server/auth";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const db = async () => (await createSupabaseServerClient()) as unknown as SupabaseClient;

// ---------- Couriers ----------
export const courierSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome.").max(80),
  phone: z.string().transform(onlyDigits).refine(isValidBrPhone, "Informe um telefone com DDD."),
  vehicle: z.enum(["moto", "bicicleta", "carro", "a_pe"]),
  plate: z.string().trim().max(10).optional(),
  feeCents: z.number().int().min(0).max(100000),
  isActive: z.boolean(),
});

export async function saveCourierAction(rid: string, id: string | null, input: z.input<typeof courierSchema>): Promise<Result> {
  const member = await requireMemberOf(rid, MANAGEMENT_ROLES);
  if (!member.ok) return { ok: false, error: member.error };
  const parsed = courierSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const row = { restaurant_id: member.restaurantId, name: parsed.data.name, phone: parsed.data.phone, vehicle: parsed.data.vehicle,
    plate: parsed.data.plate || null, fee_cents: parsed.data.feeCents, is_active: parsed.data.isActive };
  const client = await db();
  const { error } = id && isUuid(id)
    ? await client.from("restaurant_couriers").update(row).eq("id", id).eq("restaurant_id", member.restaurantId)
    : await client.from("restaurant_couriers").insert(row);
  if (error) return { ok: false, error: error.code === "23505" ? "Já existe um entregador com este telefone." : "Não foi possível salvar o entregador." };
  revalidatePath("/painel/entregadores");
  return { ok: true };
}

export async function removeCourierAction(rid: string, id: string): Promise<Result> {
  const member = await requireMemberOf(rid, MANAGEMENT_ROLES);
  if (!member.ok) return { ok: false, error: member.error };
  if (!isUuid(id)) return { ok: false, error: "Entregador inválido." };
  const { error } = await (await db()).from("restaurant_couriers").delete().eq("id", id).eq("restaurant_id", member.restaurantId);
  if (error) return { ok: false, error: "Não foi possível remover." };
  revalidatePath("/painel/entregadores");
  return { ok: true };
}

// ---------- Cashback ----------
export async function saveCashbackAction(rid: string, enabled: boolean, percent: number, minOrderCents: number): Promise<Result> {
  const member = await requireMemberOf(rid, MANAGEMENT_ROLES);
  if (!member.ok) return { ok: false, error: member.error };
  const bps = Math.round(Number(percent) * 100);
  if (!Number.isFinite(bps) || bps < 0 || bps > 5000) return { ok: false, error: "O cashback vai de 0% a 50%." };
  if (!Number.isSafeInteger(minOrderCents) || minOrderCents < 0) return { ok: false, error: "Valor mínimo inválido." };
  const { data, error } = await (await db()).from("restaurants").update({ cashback_enabled: Boolean(enabled), cashback_bps: bps, cashback_min_order_cents: minOrderCents })
    .eq("id", member.restaurantId).select("id");
  if (error || !data?.length) return { ok: false, error: "Não foi possível salvar o cashback." };
  revalidatePath("/painel/cupons");
  return { ok: true };
}

/** Cashback of a phone, for the counter (the staff sees the customer in person). */
export async function cashbackBalanceAction(rid: string, phone: string): Promise<{ found: boolean; cents: number; name?: string }> {
  const member = await requireMemberOf(rid, [...MANAGEMENT_ROLES, "ATTENDANT"]);
  if (!member.ok || !isValidBrPhone(onlyDigits(phone))) return { found: false, cents: 0 };
  const { data } = await (await db()).rpc("cashback_balance", { p_restaurant_id: member.restaurantId, p_phone: onlyDigits(phone) });
  return (data as { found: boolean; cents: number; name?: string } | null) ?? { found: false, cents: 0 };
}
