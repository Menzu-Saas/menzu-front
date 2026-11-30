import "server-only";
import type { User } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceRoleClient } from "@/server/payments/service-client";

/**
 * Everything Menzu keeps about a person (LGPD art. 18): account, team roles, orders made with the account,
 * saved addresses, payment document (only the last digits: the full CPF stays encrypted) and reviews.
 */
export async function collectAccountData(user: User) {
  const supabase = (await createSupabaseServerClient()) as unknown as SupabaseClient;
  const service = createServiceRoleClient() as unknown as SupabaseClient | null;
  const [memberships, orders, addresses, documents] = await Promise.all([
    supabase.from("restaurant_members").select("role,created_at,restaurant:restaurants(name,slug)").eq("user_id", user.id),
    supabase.from("orders").select("number,type,status,created_at,total_cents,payment_method,customer_name,customer_phone,address,notes,restaurant:restaurants(name),items:order_items(product_name,variant_name,quantity,total_cents,notes)")
      .eq("buyer_user_id", user.id).order("created_at", { ascending: false }).limit(1000),
    supabase.from("buyer_delivery_addresses").select("address,created_at,updated_at").eq("user_id", user.id),
    service ? service.from("buyer_documents").select("cpf_last3,created_at").eq("user_id", user.id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  return {
    gerado_em: new Date().toISOString(),
    conta: {
      id: user.id, email: user.email, criada_em: user.created_at, ultimo_acesso: user.last_sign_in_at,
      nome: meta.full_name ?? null, data_de_nascimento: meta.birth_date ?? null,
      recebe_novidades_por_email: meta.marketing_opt_out === true ? false : null,
    },
    equipes: memberships.data ?? [],
    pedidos: orders.data ?? [],
    enderecos_salvos: addresses.data ?? [],
    documento_de_pagamento: documents.data ? { cpf_final: documents.data.cpf_last3, observacao: "O CPF completo fica cifrado e só é usado para cobranças online." } : null,
  };
}

/** Restaurants this person owns: an account that owns a restaurant cannot be deleted before the restaurant. */
export async function ownedRestaurants(userId: string): Promise<string[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("restaurant_members").select("restaurant:restaurants(name)").eq("user_id", userId).eq("role", "OWNER");
  return (data ?? []).map((row) => {
    const r = row.restaurant as unknown as { name?: string } | { name?: string }[] | null;
    return (Array.isArray(r) ? r[0]?.name : r?.name) ?? "Restaurante";
  });
}
