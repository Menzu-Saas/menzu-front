"use server";

import { revalidatePath } from "next/cache";
import { printSettingsSchema, type PrintSettings } from "@/lib/print-settings";
import { MANAGEMENT_ROLES } from "@/lib/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireMemberOf } from "@/server/auth";

/** Saves how receipts are printed. OWNER/MANAGER. */
export async function savePrintSettingsAction(rid: string, input: PrintSettings): Promise<{ ok: true } | { ok: false; error: string }> {
  const member = await requireMemberOf(rid, MANAGEMENT_ROLES);
  if (!member.ok) return { ok: false, error: member.error };
  const parsed = printSettingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Confira os campos: cabeçalho e rodapé têm até 40 caracteres, de 1 a 5 vias." };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("restaurants").update({ print_settings: parsed.data }).eq("id", member.restaurantId).select("id");
  if (error || !data?.length) return { ok: false, error: "Não foi possível salvar a impressão." };
  revalidatePath("/painel/configuracoes/impressao");
  return { ok: true };
}
