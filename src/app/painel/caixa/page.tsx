import type { Metadata } from "next";
import { CashRegister } from "@/components/pdv/cash-register";
import { PageHeader } from "@/components/ui";
import { MANAGEMENT_ROLES } from "@/lib/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireMember } from "@/server/auth";
import type { CashSummary } from "@/server/actions/counter";

export const metadata: Metadata = { title: "Frente de caixa" };
export const dynamic = "force-dynamic";

/** Cash register of the counter: open, supplies and withdrawals, close by counting. */
export default async function CashPage() {
  const { restaurantId } = await requireMember([...MANAGEMENT_ROLES, "ATTENDANT"]);
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("cash_summary", { p_restaurant_id: restaurantId });
  return <div className="flex flex-col gap-5">
    <PageHeader title="Frente de caixa" description="Abertura, sangria, suprimento e fechamento do caixa do balcão." />
    <CashRegister initial={(data ?? { open: false, last: null }) as unknown as CashSummary} />
  </div>;
}
