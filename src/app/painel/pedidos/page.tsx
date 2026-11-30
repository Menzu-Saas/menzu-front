import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { OrdersBoard } from "@/components/orders/orders-board";
import { AutoAcceptToggle } from "@/components/orders/auto-accept-toggle";
import { MANAGEMENT_ROLES } from "@/lib/roles";
import { formatDayLong } from "@/lib/order-board";
import { ADMIN_ROLES } from "@/lib/role-home";
import { requireMember } from "@/server/auth";
import { getRestaurantInfo, listBoardOrders } from "@/server/orders/queries";
import { isPreviewRestaurant, previewOrders } from "@/lib/restaurant-preview";
import type { BoardOrder } from "@/lib/order-board";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ORDER_STATUS_LABEL, type OrderStatus } from "@/lib/order-status";
import { isUuid } from "@/lib/uuid";

export const metadata: Metadata = { title: "Pedidos" };

/** Whether the restaurant's plan includes a feature (read through the member's own session). */
async function featureOn(restaurantId: string, key: string): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("restaurant_entitlements", { p_restaurant_id: restaurantId });
  return Boolean((data as { features?: Record<string, { enabled?: boolean }> } | null)?.features?.[key]?.enabled);
}

/** Orders board (reference P2). KITCHEN has no RLS access to orders, so the board is admin roles only. */
export default async function PedidosPage({ searchParams }: { searchParams: Promise<{ pedido?: string | string[]; referencia?: string | string[] }> }) {
  const { restaurantId, role, restaurant } = await requireMember(ADMIN_ROLES);
  const { pedido, referencia } = await searchParams;
  const reference = typeof referencia === "string" ? referencia.trim().replace(/^#/, "").slice(0, 40) : "";
  const selectedOrderId = isUuid(pedido) ? pedido : null;
  let matches: { id: string; number: number; status: OrderStatus }[] = [];
  let lookupError: string | null = null;
  if (reference) {
    if (/^\d{1,9}$/.test(reference)) {
      // Order number (#123): today's or any older one of this restaurant.
      const supabase: SupabaseClient = await createSupabaseServerClient();
      const { data, error } = await supabase.from("orders").select("id,number,status").eq("restaurant_id", restaurantId)
        .eq("number", Number(reference)).order("created_at", { ascending: false }).limit(5);
      if (error) lookupError = "Não foi possível buscar agora.";
      else matches = (data ?? []) as typeof matches;
    } else if (!/^[0-9a-f]{12}$/i.test(reference)) {
      lookupError = "Digite o número do pedido (ex.: 123) ou a referência de 12 caracteres que aparece para o cliente.";
    } else {
      const supabase: SupabaseClient = await createSupabaseServerClient();
      const { data, error } = await supabase.rpc("find_guest_order_attempt", {
        p_restaurant_id: restaurantId, p_reference: reference,
      });
      if (error) lookupError = "Não foi possível consultar a referência agora.";
      else if (Array.isArray(data)) matches = data;
    }
  }
  const info = await getRestaurantInfo(restaurantId);
  const now = new Date();
  const orders = await listBoardOrders(restaurantId, info.timezone, now);
  const examples: BoardOrder[] = isPreviewRestaurant(restaurant) ? previewOrders(now).slice(0, 8).map(({ order, dish, quantity }, index) => ({
    ...order,
    status: index === 2 ? "PENDING" : index === 3 ? "CONFIRMED" : index === 4 ? "READY" : order.status,
    customer_name: order.customer_name + " · Demo",
    customer_phone: "",
    payment_method: "CASH",
    scheduled_for: null,
    table_number: order.type === "DINE_IN" ? 2 : null,
    confirmed_at: null,
    preparing_at: null,
    ready_at: null,
    out_for_delivery_at: null,
    delivered_at: order.status === "DELIVERED" && index >= 5 ? order.created_at : null,
    cancelled_at: null,
    items: [{ product_name: dish.name, variant_name: null, quantity }],
  })) : [];

  return (
    <div className="flex flex-col gap-4">
    <section aria-label="Buscar pedido" className="flex flex-col gap-2">
      {(MANAGEMENT_ROLES as readonly string[]).includes(role) && <div className="flex justify-end"><AutoAcceptToggle initial={Boolean(info.auto_accept_orders)} /></div>}
      <form action="/painel/pedidos" role="search" className="flex w-full max-w-xl items-center gap-2 rounded-2xl border border-line bg-surface p-1.5 pl-3.5 focus-within:border-accent">
        <Search size={18} aria-hidden className="shrink-0 text-ink-muted" />
        <label htmlFor="busca-pedido" className="sr-only">Número do pedido ou referência</label>
        <input id="busca-pedido" name="referencia" maxLength={13} defaultValue={reference} autoComplete="off"
          placeholder="Buscar pelo nº do pedido ou pela referência do cliente"
          className="min-w-0 flex-1 bg-transparent py-2 text-body-sm outline-none placeholder:text-ink-faint" />
        <button type="submit" className="mz-press shrink-0 rounded-xl bg-ink px-4 py-2 text-body-sm font-bold text-white">Buscar</button>
      </form>
      {reference && <div role="status" className="mz-enter flex flex-wrap items-center gap-2 text-body-sm">
        {lookupError ? <span className="text-danger">{lookupError}</span>
          : matches.length ? matches.map((order) => <Link key={order.id} href={`/painel/pedidos?pedido=${order.id}`}
              className="mz-press inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1.5 font-bold hover-fine:bg-surface-muted">
              Pedido #{order.number}<span className="font-normal text-ink-muted">{ORDER_STATUS_LABEL[order.status]}</span>
            </Link>)
          : <span className="text-ink-muted">Nenhum pedido encontrado. Se o cliente ainda está pagando, espere um pouco e busque de novo antes de pedir outro envio.</span>}
        <Link href="/painel/pedidos" className="text-ink-muted underline">Limpar</Link>
      </div>}
    </section>
    {examples.length > 0 && <p className="text-caption text-ink-muted">Pedidos marcados como Demo são fictícios e ficam apenas para visualização.</p>}
    <OrdersBoard
      key={`${restaurantId}:${selectedOrderId ?? ""}`}
      restaurantId={restaurantId}
      role={role}
      timeZone={info.timezone}
      avgPrepMinutes={info.avg_prep_minutes}
      autoPrint={Boolean(info.auto_print_orders) && await featureOn(restaurantId, "print.auto")}
      dayLabel={formatDayLong(now, info.timezone)}
      serverNow={now.getTime()}
      devPayments={false}
      initialOrders={[...orders, ...examples]}
      initialOrderId={selectedOrderId}
    />
    </div>
  );
}
