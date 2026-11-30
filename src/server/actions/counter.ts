"use server";

import { revalidatePath } from "next/cache";
import { fieldErrors, type FieldErrors } from "@/lib/schemas/auth";
import { counterOrderSchema, counterPayload, type CounterOrderInput } from "@/lib/schemas/counter";
import { parseMenzuError } from "@/lib/order-errors";
import { MANAGEMENT_ROLES } from "@/lib/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireMemberOf } from "@/server/auth";

const CASHIER = [...MANAGEMENT_ROLES, "ATTENDANT"] as const;

export type CounterOrderResult =
  | { ok: true; orderId: string; number: number; totalCents: number; paidNow: boolean; cashOpen: boolean; cashbackUsedCents: number }
  | { ok: false; error?: string; fieldErrors?: FieldErrors };

const dbError = (error: unknown, fallback: string) => {
  const e = parseMenzuError(error);
  return e.code === "UNKNOWN" ? fallback : e.message;
};

/** Counter sale: priced and accepted by the database; when paid now, it goes into the open register. */
export async function createCounterOrderAction(rid: string, input: CounterOrderInput): Promise<CounterOrderResult> {
  const member = await requireMemberOf(rid, CASHIER);
  if (!member.ok) return { ok: false, error: member.error };
  const parsed = counterOrderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("create_counter_order", {
    p_restaurant_id: member.restaurantId, p_payload: counterPayload(parsed.data),
    p_paid_now: parsed.data.paidNow, p_paid_with: parsed.data.paidWith,
  });
  if (error || !data) return { ok: false, error: dbError(error, "Não foi possível gerar o pedido. Tente novamente.") };
  const r = data as { order_id: string; number: number; total_cents: number; paid_now: boolean; cash_open: boolean; cashback_used_cents?: number };
  revalidatePath("/painel/pedidos");
  return { ok: true, orderId: r.order_id, number: r.number, totalCents: r.total_cents, paidNow: r.paid_now, cashOpen: r.cash_open, cashbackUsedCents: r.cashback_used_cents ?? 0 };
}

export type CashSummary =
  | { open: false; last: { closed_at: string; expected_cents: number; counted_cents: number } | null }
  | {
    open: true; session_id: string; opened_at: string; opening_cents: number; expected_cents: number;
    sales: Record<string, number> | null; supply_cents: number; withdrawal_cents: number;
    movements: { id: string; kind: "sale" | "supply" | "withdrawal"; method: string; amount_cents: number; note: string | null; created_at: string; order_number: number | null }[];
  };

export type CashResult = { ok: true; summary: CashSummary; closed?: { expected_cents: number; counted_cents: number; difference_cents: number } } | { ok: false; error: string };

async function summary(rid: string): Promise<CashSummary | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("cash_summary", { p_restaurant_id: rid });
  return error ? null : (data as unknown as CashSummary);
}

export async function cashSummaryAction(rid: string): Promise<CashResult> {
  const member = await requireMemberOf(rid, CASHIER);
  if (!member.ok) return { ok: false, error: member.error };
  const s = await summary(member.restaurantId);
  return s ? { ok: true, summary: s } : { ok: false, error: "Não foi possível consultar o caixa." };
}

const cents = (v: unknown) => (Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) <= 100_000_000 ? (v as number) : null);

export async function openCashAction(rid: string, openingCents: number): Promise<CashResult> {
  const member = await requireMemberOf(rid, CASHIER);
  if (!member.ok) return { ok: false, error: member.error };
  const value = cents(openingCents);
  if (value === null) return { ok: false, error: "Informe o valor inicial do caixa." };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("open_cash_session", { p_restaurant_id: member.restaurantId, p_opening_cents: value });
  if (error) return { ok: false, error: dbError(error, "Não foi possível abrir o caixa.") };
  const s = await summary(member.restaurantId);
  return s ? { ok: true, summary: s } : { ok: false, error: "Caixa aberto, mas não foi possível atualizar a tela." };
}

export async function cashMovementAction(rid: string, kind: "supply" | "withdrawal", amountCents: number, note: string): Promise<CashResult> {
  const member = await requireMemberOf(rid, CASHIER);
  if (!member.ok) return { ok: false, error: member.error };
  const value = cents(amountCents);
  if (!value || (kind !== "supply" && kind !== "withdrawal")) return { ok: false, error: "Informe um valor maior que zero." };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("add_cash_movement", { p_restaurant_id: member.restaurantId, p_kind: kind, p_amount_cents: value, p_note: String(note ?? "").slice(0, 200) });
  if (error) return { ok: false, error: dbError(error, "Não foi possível registrar.") };
  const s = await summary(member.restaurantId);
  return s ? { ok: true, summary: s } : { ok: false, error: "Registrado, mas não foi possível atualizar a tela." };
}

export async function closeCashAction(rid: string, countedCents: number, notes: string): Promise<CashResult> {
  const member = await requireMemberOf(rid, CASHIER);
  if (!member.ok) return { ok: false, error: member.error };
  const value = cents(countedCents);
  if (value === null) return { ok: false, error: "Informe quanto há no caixa." };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("close_cash_session", { p_restaurant_id: member.restaurantId, p_counted_cents: value, p_notes: String(notes ?? "").slice(0, 500) });
  if (error) return { ok: false, error: dbError(error, "Não foi possível fechar o caixa.") };
  const s = await summary(member.restaurantId);
  return { ok: true, summary: s ?? { open: false, last: null }, closed: data as unknown as { expected_cents: number; counted_cents: number; difference_cents: number } };
}
