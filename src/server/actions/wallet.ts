"use server";

import { revalidatePath } from "next/cache";
import { normalizePixKey, pixKeyHint, type PixKeyType } from "@/lib/wallet";
import { requireMemberOf } from "@/server/auth";
import { AsaasError } from "@/server/payments/asaas-client";
import { encryptAsaasKey, decryptAsaasKey } from "@/server/payments/asaas-security";
import { asaasStore, restaurantAsaasClient } from "@/server/payments/asaas-store";

const KEY_TYPES: PixKeyType[] = ["CPF", "CNPJ", "EMAIL", "PHONE", "EVP"];
const MAX_WITHDRAWALS_PER_DAY = 3;

export type PayoutResult = { ok: true; hint: string; availableAt: string } | { ok: false; error: string };
export type WithdrawResult =
  | { ok: true; status: "done" | "pending"; amountCents: number }
  | { ok: false; code: "NO_ACCOUNT" | "WAITING" | "INSUFFICIENT" | "LIMIT" | "FAILED" | "UNKNOWN" | "FORBIDDEN" | "INVALID"; error: string };

const context = (restaurantId: string) => `payout-pix:${restaurantId}`;

/** Saves the Pix key that receives withdrawals. OWNER only. A new key only receives money after 24 hours. */
export async function savePayoutAccountAction(rid: string, input: { type: string; key: string }): Promise<PayoutResult> {
  const member = await requireMemberOf(rid, ["OWNER"]);
  if (!member.ok) return { ok: false, error: member.error };
  const type = KEY_TYPES.find((t) => t === input.type);
  const key = type ? normalizePixKey(type, String(input.key ?? "")) : null;
  if (!type || !key) return { ok: false, error: "Confira a chave Pix: ela não é válida para o tipo escolhido." };
  const db = asaasStore();
  const hint = pixKeyHint(type, key);
  const availableAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  let encrypted: string;
  try { encrypted = encryptAsaasKey(key, context(member.restaurantId)); } catch { return { ok: false, error: "A carteira ainda não está configurada no servidor." }; }
  const { error } = await db.from("restaurant_payout_accounts").upsert({
    restaurant_id: member.restaurantId, pix_key_type: type, encrypted_pix_key: encrypted,
    key_hint: hint, updated_by: member.user.id, updated_at: new Date().toISOString(), available_at: availableAt,
  });
  if (error) return { ok: false, error: "Não foi possível salvar a chave agora. Tente novamente." };
  await db.from("audit_logs").insert({ restaurant_id: member.restaurantId, actor_id: member.user.id, action: "wallet.payout_key_changed", entity: "restaurant_payout_accounts", entity_id: member.restaurantId, data: { type, hint } });
  revalidatePath("/painel/carteira");
  return { ok: true, hint, availableAt };
}

/**
 * Sends part of the balance to the restaurant's Pix key. OWNER only. Checks the balance at Asaas, keeps a record
 * first (so a retry never pays twice) and reports the transfer as Asaas returns it.
 */
export async function withdrawAction(rid: string, input: { amountCents: number }): Promise<WithdrawResult> {
  const member = await requireMemberOf(rid, ["OWNER"]);
  if (!member.ok) return { ok: false, code: "FORBIDDEN", error: member.error };
  const amountCents = Math.round(Number(input.amountCents));
  if (!Number.isSafeInteger(amountCents) || amountCents < 100) return { ok: false, code: "INVALID", error: "O saque mínimo é de R$ 1,00." };

  const db = asaasStore();
  const { data: account } = await db.from("restaurant_payout_accounts").select("pix_key_type,encrypted_pix_key,available_at").eq("restaurant_id", member.restaurantId).maybeSingle();
  if (!account) return { ok: false, code: "NO_ACCOUNT", error: "Cadastre a chave Pix que vai receber o dinheiro." };
  if (new Date(account.available_at).getTime() > Date.now()) {
    return { ok: false, code: "WAITING", error: "Por segurança, uma chave nova só recebe saques 24 horas depois de cadastrada." };
  }
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count } = await db.from("wallet_withdrawals").select("id", { count: "exact", head: true }).eq("restaurant_id", member.restaurantId).gte("created_at", since);
  if ((count ?? 0) >= MAX_WITHDRAWALS_PER_DAY) return { ok: false, code: "LIMIT", error: "Limite de 3 saques por dia atingido. Tente amanhã." };

  const client = await restaurantAsaasClient(member.restaurantId).catch(() => null);
  if (!client) return { ok: false, code: "FAILED", error: "A conta de pagamentos não está disponível agora." };
  let balance: number;
  try { balance = await client.getBalanceCents(); } catch { return { ok: false, code: "FAILED", error: "Não conseguimos consultar o saldo agora. Tente novamente." }; }
  if (amountCents > balance) return { ok: false, code: "INSUFFICIENT", error: "O valor é maior que o saldo disponível." };

  const { data: row, error } = await db.from("wallet_withdrawals").insert({ restaurant_id: member.restaurantId, amount_cents: amountCents, requested_by: member.user.id }).select("id").single();
  if (error || !row) return { ok: false, code: "FAILED", error: "Não foi possível registrar o saque. Nada foi enviado." };

  let status: "done" | "pending" | "failed" | "unknown";
  let transferId: string | null = null;
  let failure: string | null = null;
  try {
    const key = decryptAsaasKey(account.encrypted_pix_key, context(member.restaurantId));
    const transfer = await client.requestPixWithdrawal({ amountCents, externalReference: `withdrawal:${row.id}`, pixAddressKey: key, pixAddressKeyType: account.pix_key_type as PixKeyType });
    transferId = transfer.id;
    status = transfer.status === "DONE" ? "done" : transfer.status === "FAILED" || transfer.status === "CANCELLED" ? "failed" : "pending";
  } catch (e) {
    status = e instanceof AsaasError && e.code === "UNKNOWN_RESULT" ? "unknown" : "failed";
    failure = e instanceof AsaasError ? `${e.code}:${e.status ?? ""}` : "ERROR";
  }
  await db.from("wallet_withdrawals").update({ status, provider_transfer_id: transferId, error: failure, updated_at: new Date().toISOString() }).eq("id", row.id);
  await db.from("audit_logs").insert({ restaurant_id: member.restaurantId, actor_id: member.user.id, action: "wallet.withdrawal", entity: "wallet_withdrawals", entity_id: row.id, data: { amount_cents: amountCents, status } });
  revalidatePath("/painel/carteira");

  if (status === "failed") return { ok: false, code: "FAILED", error: "O Asaas recusou o saque. Confira a chave Pix e o saldo e tente de novo." };
  if (status === "unknown") return { ok: false, code: "UNKNOWN", error: "Não tivemos a confirmação do Asaas. Confira o extrato antes de tentar de novo." };
  return { ok: true, status, amountCents };
}
