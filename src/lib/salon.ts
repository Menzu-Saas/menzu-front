import type { OrderStatus } from "@/lib/order-status";

export type SalonCheck = {
  id: string; status: "open" | "closing"; opened_at: string; subtotal_cents: number;
  orders: { id: string; number: number; status: OrderStatus; total_cents: number; items: { name: string; quantity: number }[] }[];
};
export type SalonSpot = { id: string; number: number; label: string; check: SalonCheck | null };
export type SalonBoard = { service_fee: { enabled: boolean; bps: number }; tables: SalonSpot[]; tabs: SalonSpot[] };

export type SpotState = "free" | "busy" | "closing";
export const spotState = (s: SalonSpot): SpotState => (!s.check ? "free" : s.check.status === "closing" ? "closing" : "busy");
export const SPOT_LABEL: Record<SpotState, string> = { free: "Livre", busy: "Ocupada", closing: "Fechando conta" };

/** Service fee of a bill, in cents (rounded down, like the database). */
export const serviceFee = (subtotalCents: number, fee: { enabled: boolean; bps: number }, apply: boolean) =>
  apply && fee.enabled ? Math.floor((subtotalCents * fee.bps) / 10000) : 0;

/** Filter by name/number and state. */
export function filterSpots(spots: SalonSpot[], query: string, state: SpotState | "all") {
  const q = query.trim().toLowerCase();
  return spots.filter((s) => (state === "all" || spotState(s) === state) && (!q || s.label.toLowerCase().includes(q) || String(s.number) === q));
}
