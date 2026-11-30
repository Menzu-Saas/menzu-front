import type { Metadata } from "next";
import { SalonBoard } from "@/components/salon/salon-board";
import { PageHeader } from "@/components/ui";
import { MANAGEMENT_ROLES } from "@/lib/roles";
import type { SalonBoard as Board } from "@/lib/salon";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireMember } from "@/server/auth";

export const metadata: Metadata = { title: "Salão" };
export const dynamic = "force-dynamic";

/** Floor management: tables and tabs, bills, service fee. Waiters (Atendente) use it on the phone. */
export default async function SalonPage() {
  const { restaurantId, role } = await requireMember([...MANAGEMENT_ROLES, "ATTENDANT"]);
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("salon_board", { p_restaurant_id: restaurantId });
  const board = (data ?? { service_fee: { enabled: false, bps: 1000 }, tables: [], tabs: [] }) as unknown as Board;
  return <div className="flex flex-col gap-5">
    <PageHeader title="Salão" description="Mesas e comandas: lance pedidos, acompanhe a conta e feche com taxa de serviço." />
    <SalonBoard initial={board} canManage={(MANAGEMENT_ROLES as readonly string[]).includes(role)} />
  </div>;
}
