import type { Metadata } from "next";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CouriersManager, type Courier } from "@/components/growth/couriers-manager";
import { PageHeader } from "@/components/ui";
import { MANAGEMENT_ROLES } from "@/lib/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireMember } from "@/server/auth";

export const metadata: Metadata = { title: "Entregadores" };
export const dynamic = "force-dynamic";

/** The restaurant's own couriers. */
export default async function CouriersPage() {
  const { restaurantId, role } = await requireMember([...MANAGEMENT_ROLES, "ATTENDANT"]);
  const supabase = (await createSupabaseServerClient()) as unknown as SupabaseClient;
  const { data } = await supabase.from("restaurant_couriers").select("id,name,phone,vehicle,plate,fee_cents,is_active")
    .eq("restaurant_id", restaurantId).order("is_active", { ascending: false }).order("name");
  return <div className="flex flex-col gap-5">
    <PageHeader title="Entregadores" description="Cadastre quem faz as entregas da loja: contato, veículo e taxa por entrega." />
    <CouriersManager couriers={(data ?? []) as Courier[]} canEdit={(MANAGEMENT_ROLES as readonly string[]).includes(role)} />
  </div>;
}
