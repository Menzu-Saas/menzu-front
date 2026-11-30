import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PdvBoard } from "@/components/pdv/pdv-board";
import { MANAGEMENT_ROLES } from "@/lib/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/uuid";
import { requireMember } from "@/server/auth";
import { getPublicMenu } from "@/server/queries/public-menu";

export const metadata: Metadata = { title: "Pedido do salão" };
export const dynamic = "force-dynamic";

/** Order for a table (?mesa=id) or a tab (?comanda=id), with the same product picker as the counter. */
export default async function SalonOrderPage({ searchParams }: { searchParams: Promise<{ mesa?: string; comanda?: string }> }) {
  const [{ restaurantId, restaurant }, q] = await Promise.all([requireMember([...MANAGEMENT_ROLES, "ATTENDANT"]), searchParams]);
  const tableId = isUuid(q.mesa) ? q.mesa : undefined;
  const tabId = !tableId && isUuid(q.comanda) ? q.comanda : undefined;
  if (!tableId && !tabId) notFound();
  const supabase = await createSupabaseServerClient();
  const spot = tableId
    ? await supabase.from("restaurant_tables").select("number,label").eq("id", tableId).eq("restaurant_id", restaurantId).maybeSingle()
    : await (supabase as unknown as SupabaseClient).from("restaurant_tabs").select("number").eq("id", tabId!).eq("restaurant_id", restaurantId).maybeSingle();
  if (!spot.data) notFound();
  const row = spot.data as { number: number; label?: string | null };
  const label = tableId ? row.label || `Mesa ${row.number}` : `Comanda ${row.number}`;
  const menu = await getPublicMenu(restaurant.slug);
  const categories = (menu?.menus ?? []).flatMap((m) => m.categories).filter((c) => c.products.length > 0);
  return <PdvBoard categories={categories} cashOpen salon={{ tableId, tabId, label }} />;
}
