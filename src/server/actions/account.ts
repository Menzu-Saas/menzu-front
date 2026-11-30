"use server";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/server/auth";
import { ownedRestaurants } from "@/server/account-data";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceRoleClient } from "@/server/payments/service-client";

export type AccountResult = { ok: true } | { ok: false; error: string };

/** Leaves (or rejoins) the e-mail list for news. Service e-mails (password, orders) are always sent. */
export async function setMarketingEmailsAction(receive: boolean): Promise<AccountResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Faça login novamente." };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ data: { marketing_opt_out: !receive } });
  return error ? { ok: false, error: "Não foi possível salvar agora." } : { ok: true };
}

/**
 * Deletes the account. Restaurant owners must delete (or hand over) their restaurants first, so no restaurant is
 * left without an owner. Orders stay with the restaurants (fiscal obligation) without the link to the account.
 */
export async function deleteAccountAction(confirm: string): Promise<AccountResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Faça login novamente." };
  if (confirm.trim().toUpperCase() !== "EXCLUIR") return { ok: false, error: "Digite EXCLUIR para confirmar." };
  const owned = await ownedRestaurants(user.id);
  if (owned.length) return { ok: false, error: `Você é dono de ${owned.join(", ")}. Exclua o restaurante em Configurações antes de excluir a conta.` };
  const service = createServiceRoleClient() as unknown as SupabaseClient | null;
  if (!service) return { ok: false, error: "Exclusão indisponível agora. Escreva para o contato da página de privacidade." };
  await service.from("buyer_documents").delete().eq("user_id", user.id);
  await service.from("buyer_delivery_addresses").delete().eq("user_id", user.id);
  await service.from("orders").update({ buyer_user_id: null }).eq("buyer_user_id", user.id);
  const { error } = await service.auth.admin.deleteUser(user.id);
  if (error) return { ok: false, error: "Não foi possível excluir agora. Tente novamente." };
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut().catch(() => null);
  redirect("/?conta=excluida");
}
