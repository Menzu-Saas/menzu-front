import "server-only";
import type { AsaasClient } from "@/server/payments/asaas-client";
import { asaasStore } from "@/server/payments/asaas-store";
import type { Movement } from "@/lib/wallet";

export const WALLET_PAGE_SIZE = 15;
const MAX_PAGES = 5;

/** Every movement between two dates (capped at 500 so a busy account still answers fast). */
export async function movementsBetween(client: AsaasClient, startDate: string, finishDate: string): Promise<Movement[]> {
  const all: Movement[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await client.getStatement({ startDate, finishDate, limit: 100, offset: page * 100 });
    all.push(...res.data);
    if (!res.hasMore) break;
  }
  return all;
}

/** One page of the statement for the table. */
export async function movementsPage(client: AsaasClient, page: number, startDate: string, finishDate: string) {
  const res = await client.getStatement({ startDate, finishDate, limit: WALLET_PAGE_SIZE, offset: (page - 1) * WALLET_PAGE_SIZE });
  return { rows: res.data as Movement[], hasMore: res.hasMore };
}

/** The Pix key that receives withdrawals, without the key itself. */
export async function payoutAccount(restaurantId: string): Promise<{ hint: string; availableAt: string } | null> {
  try {
    const { data } = await asaasStore().from("restaurant_payout_accounts").select("key_hint,available_at").eq("restaurant_id", restaurantId).maybeSingle();
    return data ? { hint: data.key_hint, availableAt: data.available_at } : null;
  } catch {
    return null;
  }
}
