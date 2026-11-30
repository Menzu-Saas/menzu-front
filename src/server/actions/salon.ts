"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { cartItemSchema } from "@/lib/schemas/order";
import { parseMenzuError } from "@/lib/order-errors";
import { MANAGEMENT_ROLES } from "@/lib/roles";
import type { SalonBoard } from "@/lib/salon";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/uuid";
import { requireMemberOf } from "@/server/auth";

const STAFF = [...MANAGEMENT_ROLES, "ATTENDANT"] as const;
type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const fail = (error: unknown, fallback: string) => {
  const e = parseMenzuError(error);
  return { ok: false as const, error: e.code === "UNKNOWN" ? fallback : e.message };
};

const salonOrderSchema = z.object({
  items: z.array(cartItemSchema).min(1, "Adicione pelo menos um item.").max(50),
  notes: z.string().trim().max(500).optional(),
  customerName: z.string().trim().max(80).optional(),
});

export async function salonBoardAction(rid: string): Promise<Result<{ board: SalonBoard }>> {
  const member = await requireMemberOf(rid, STAFF);
  if (!member.ok) return { ok: false, error: member.error };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("salon_board", { p_restaurant_id: member.restaurantId });
  return error ? fail(error, "Não foi possível carregar o salão.") : { ok: true, board: data as unknown as SalonBoard };
}

/** Order from the floor for a table or a tab (the bill opens on the first order). */
export async function salonOrderAction(rid: string, target: { tableId?: string; tabId?: string }, input: z.input<typeof salonOrderSchema>): Promise<Result<{ number: number; label: string }>> {
  const member = await requireMemberOf(rid, STAFF);
  if (!member.ok) return { ok: false, error: member.error };
  const tableId = isUuid(target.tableId) ? target.tableId : null;
  const tabId = isUuid(target.tabId) ? target.tabId : null;
  if (!tableId === !tabId) return { ok: false, error: "Escolha uma mesa ou uma comanda." };
  const parsed = salonOrderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Pedido inválido." };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("salon_order", {
    p_restaurant_id: member.restaurantId, p_table_id: tableId as string, p_tab_id: tabId as string,
    p_payload: { items: parsed.data.items, ...(parsed.data.notes ? { notes: parsed.data.notes } : {}), customer: { name: parsed.data.customerName ?? "" } },
  });
  if (error || !data) return fail(error, "Não foi possível enviar o pedido.");
  revalidatePath("/painel/salao");
  const r = data as { number: number; label: string };
  return { ok: true, number: r.number, label: r.label };
}

export async function setCheckClosingAction(rid: string, checkId: string, closing: boolean): Promise<Result> {
  const member = await requireMemberOf(rid, STAFF);
  if (!member.ok) return { ok: false, error: member.error };
  if (!isUuid(checkId)) return { ok: false, error: "Conta inválida." };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_check_closing", { p_restaurant_id: member.restaurantId, p_check_id: checkId, p_closing: closing });
  return error ? fail(error, "Não foi possível atualizar a conta.") : { ok: true };
}

export async function closeCheckAction(rid: string, checkId: string, paidWith: "CASH" | "CARD" | "PIX", serviceFee: boolean): Promise<Result<{ subtotalCents: number; feeCents: number; totalCents: number; cashOpen: boolean }>> {
  const member = await requireMemberOf(rid, STAFF);
  if (!member.ok) return { ok: false, error: member.error };
  if (!isUuid(checkId) || !["CASH", "CARD", "PIX"].includes(paidWith)) return { ok: false, error: "Dados inválidos." };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("close_check", { p_restaurant_id: member.restaurantId, p_check_id: checkId, p_paid_with: paidWith, p_service_fee: Boolean(serviceFee) });
  if (error || !data) return fail(error, "Não foi possível fechar a conta.");
  revalidatePath("/painel/salao");
  const r = data as { subtotal_cents: number; service_fee_cents: number; total_cents: number; cash_open: boolean };
  return { ok: true, subtotalCents: r.subtotal_cents, feeCents: r.service_fee_cents, totalCents: r.total_cents, cashOpen: r.cash_open };
}

export async function createTabsAction(rid: string, count: number): Promise<Result> {
  const member = await requireMemberOf(rid, MANAGEMENT_ROLES);
  if (!member.ok) return { ok: false, error: member.error };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("create_tabs", { p_restaurant_id: member.restaurantId, p_count: Math.trunc(Number(count)) });
  if (error) return fail(error, "Não foi possível criar as comandas.");
  revalidatePath("/painel/salao");
  return { ok: true };
}

export async function deleteTabAction(rid: string, tabId: string): Promise<Result> {
  const member = await requireMemberOf(rid, MANAGEMENT_ROLES);
  if (!member.ok) return { ok: false, error: member.error };
  if (!isUuid(tabId)) return { ok: false, error: "Comanda inválida." };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("delete_tab", { p_restaurant_id: member.restaurantId, p_tab_id: tabId });
  if (error) return fail(error, "Não foi possível excluir a comanda.");
  revalidatePath("/painel/salao");
  return { ok: true };
}

export async function saveServiceFeeAction(rid: string, enabled: boolean, percent: number): Promise<Result> {
  const member = await requireMemberOf(rid, MANAGEMENT_ROLES);
  if (!member.ok) return { ok: false, error: member.error };
  const bps = Math.round(Number(percent) * 100);
  if (!Number.isFinite(bps) || bps < 0 || bps > 2000) return { ok: false, error: "A taxa de serviço vai de 0% a 20% (Lei 13.419/17)." };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("restaurants").update({ service_fee_enabled: Boolean(enabled), service_fee_bps: bps }).eq("id", member.restaurantId).select("id");
  if (error || !data?.length) return fail(error, "Não foi possível salvar a taxa de serviço.");
  revalidatePath("/painel/salao");
  return { ok: true };
}
