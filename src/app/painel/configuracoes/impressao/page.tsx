import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PrintSettingsForm } from "@/components/settings/print-settings-form";
import { PageHeader } from "@/components/ui";
import { readPrintSettings } from "@/lib/print-settings";
import { MANAGEMENT_ROLES } from "@/lib/roles";
import { requireMember } from "@/server/auth";
import { getRestaurantInfo, type OrderDetail } from "@/server/orders/queries";

export const metadata: Metadata = { title: "Impressão" };
export const dynamic = "force-dynamic";

/** A fake order, only to preview the receipt while configuring it. */
function sampleOrder(restaurantId: string): OrderDetail {
  const now = new Date().toISOString();
  const addon = (id: string, group_name: string, option_name: string, unit_price_cents: number) => ({ id, group_name, option_name, quantity: 1, unit_price_cents });
  return {
    id: "00000000-0000-4000-8000-000000000000", restaurant_id: restaurantId, number: 123, status: "CONFIRMED", type: "DELIVERY",
    customer_id: null, customer_name: "Maria Exemplo", customer_phone: "81999990000",
    address: { street: "Rua das Flores", number: "100", neighborhood: "Centro", city: "Recife", state: "PE", cep: "50000-000" },
    table_number: null, scheduled_for: null, notes: "Tocar a campainha", payment_method: "CASH", change_for_cents: 10000,
    subtotal_cents: 7480, discount_cents: 0, delivery_fee_cents: 500, total_cents: 7980, coupon_id: null, delivery_zone_id: null,
    cancel_reason: null, created_at: now, updated_at: now, confirmed_at: now, preparing_at: null, ready_at: null,
    out_for_delivery_at: null, delivered_at: null, cancelled_at: null,
    items: [
      { id: "i1", product_name: "X-Burger", variant_name: null, quantity: 1, unit_price_cents: 2500, total_cents: 2900, notes: "Sem cebola", created_at: now, addons: [addon("a1", "Adicionais", "Bacon", 400)] },
      { id: "i2", product_name: "Batata média", variant_name: null, quantity: 1, unit_price_cents: 1800, total_cents: 1800, notes: null, created_at: now, addons: [] },
      { id: "i3", product_name: "X-Burger", variant_name: null, quantity: 1, unit_price_cents: 2500, total_cents: 2900, notes: "Sem cebola", created_at: now, addons: [addon("a2", "Adicionais", "Bacon", 400)] },
    ],
    payment: null, history: [], customer_orders_count: null, coupon_code: null,
  } as unknown as OrderDetail;
}

/** Receipt (comanda) settings: paper, copies, header/footer and what each receipt shows. */
export default async function PrintSettingsPage() {
  const { restaurantId } = await requireMember(MANAGEMENT_ROLES);
  const restaurant = await getRestaurantInfo(restaurantId);
  return <div className="flex flex-col gap-5">
    <Link href="/painel/configuracoes" className="inline-flex w-fit items-center gap-1.5 text-body-sm font-bold text-ink-muted hover-fine:text-ink"><ArrowLeft size={16} aria-hidden /> Configurações</Link>
    <PageHeader title="Impressão" description="Papel, vias, cabeçalho, rodapé e o que aparece na comanda." />
    <PrintSettingsForm initial={readPrintSettings(restaurant.print_settings)} sample={sampleOrder(restaurantId)} restaurant={restaurant} />
  </div>;
}
