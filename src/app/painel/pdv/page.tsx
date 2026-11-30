import type { Metadata } from "next";
import { PdvBoard } from "@/components/pdv/pdv-board";
import { PageHeader } from "@/components/ui";
import { MANAGEMENT_ROLES } from "@/lib/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireMember } from "@/server/auth";
import { getPublicMenu } from "@/server/queries/public-menu";

export const metadata: Metadata = { title: "Pedidos balcão (PDV)" };
export const dynamic = "force-dynamic";

/** Counter sale screen. Uses the published menu; the register state tells whether sales go into the cash drawer. */
export default async function PdvPage() {
  const { restaurantId, restaurant } = await requireMember([...MANAGEMENT_ROLES, "ATTENDANT"]);
  const supabase = await createSupabaseServerClient();
  const [menu, cash] = await Promise.all([
    getPublicMenu(restaurant.slug),
    supabase.rpc("cash_summary", { p_restaurant_id: restaurantId }),
  ]);
  const categories = (menu?.menus ?? []).flatMap((m) => m.categories).filter((c) => c.products.length > 0);
  const cashOpen = Boolean((cash.data as { open?: boolean } | null)?.open);
  return <div className="flex flex-col gap-4">
    <PageHeader title="Pedidos balcão (PDV)" description="Monte o pedido, receba e gere. Atalhos: P pesquisar · B balcão · M mesa · O observação · R pagamento · Enter gerar." />
    {categories.length === 0
      ? <p className="rounded-3xl border border-dashed border-line p-8 text-center text-body-sm text-ink-muted">Publique produtos no Cardápio para vender no balcão.</p>
      : <PdvBoard categories={categories} cashOpen={cashOpen} />}
  </div>;
}
