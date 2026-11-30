import type { Metadata } from "next";
import { PickupBoard } from "@/components/pickup/pickup-board";
import type { PickupBoardOrder } from "@/lib/pickup";
import { ADMIN_ROLES, KITCHEN_ROLES } from "@/lib/role-home";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireMember } from "@/server/auth";

export const metadata: Metadata = { title: "Retirada" };
export const dynamic = "force-dynamic";

/** Pickup counter: orders in preparation and ready, plus the code scanner that hands them over. */
export default async function RetiradaPage() {
  const { restaurantId, role, restaurant } = await requireMember(KITCHEN_ROLES);
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("pickup_board", { p_restaurant_id: restaurantId });
  return (
    <PickupBoard
      restaurantId={restaurantId}
      restaurantName={restaurant.name}
      initial={(data ?? []) as unknown as PickupBoardOrder[]}
      showPanelLink={(ADMIN_ROLES as readonly string[]).includes(role)}
    />
  );
}
