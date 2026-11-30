import type { OrderStatus } from "@/lib/order-status";

/** What the QR code carries: only the code, nothing about the customer. */
export const pickupQrPayload = (code: string) => `MENZU:${code}`;

/** Reads a scanned QR or a typed code ("menzu:ab-12cd" → "AB12CD"); null when it cannot be a pickup code. */
export function parsePickupCode(raw: string): string | null {
  let value = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (value.length === 11 && value.startsWith("MENZU")) value = value.slice(5);
  return /^[A-HJ-NP-Z2-9]{6}$/.test(value) ? value : null;
}

/** "AB12CD" → "AB1 2CD", easier to read aloud. */
export const formatPickupCode = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;

type Item = { name: string; quantity: number };

export type PickupCheck =
  | { result: "approved"; number: number; customer?: string; items: Item[] }
  | { result: "not_ready"; number: number; status: OrderStatus; items: Item[] }
  | { result: "already_used"; number: number; verified_at: string | null }
  | { result: "cancelled"; number: number }
  | { result: "invalid" }
  | { result: "error"; message: string };

export type PickupBoardOrder = {
  id: string; number: number; status: OrderStatus; customer: string; created_at: string;
  ready_at: string | null; delivered_at: string | null; verified_at: string | null; items: Item[];
};

export type PickupPassState = { number: number; code: string | null; status: OrderStatus; verified_at: string | null };

/** Columns of the pickup tab. */
export function splitPickupBoard(orders: PickupBoardOrder[]) {
  return {
    preparing: orders.filter((o) => o.status === "PENDING" || o.status === "CONFIRMED" || o.status === "PREPARING"),
    ready: orders.filter((o) => o.status === "READY"),
    done: orders.filter((o) => o.status === "DELIVERED").sort((a, b) => (b.delivered_at ?? "").localeCompare(a.delivered_at ?? "")).slice(0, 6),
  };
}
