/** Sales recovery: orders that did not turn into a sale and are worth a message to the customer. */

export type RecoveryOrder = {
  id: string; number: number; customer_name: string; customer_phone: string; total_cents: number; created_at: string;
  status: string; cancel_reason: string | null; payments: { status: string; method: string }[];
};

export type RecoveryReason = "unpaid" | "cancelled";

const ONLINE = ["PIX", "CARD_ONLINE"];

/** Why an order is worth recovering, or null. Unpaid online orders wait 15 minutes before showing up. */
export function recoveryReason(o: RecoveryOrder, now: number): RecoveryReason | null {
  if (!/^[1-9][1-9]\d{8,9}$/.test(o.customer_phone)) return null;
  const age = now - new Date(o.created_at).getTime();
  const online = o.payments.find((p) => ONLINE.includes(p.method));
  if (o.status === "PENDING" && online && online.status !== "PAID" && age > 15 * 60_000) return "unpaid";
  if (o.status === "CANCELLED" && (!online || online.status !== "PAID")) return "cancelled";
  return null;
}

/** WhatsApp message, short and friendly, with the link to the menu. */
export function recoveryMessage(restaurant: string, firstName: string, reason: RecoveryReason, menuUrl: string): string {
  const name = firstName.split(" ")[0] || "";
  return reason === "unpaid"
    ? `Oi${name ? `, ${name}` : ""}! Vimos que seu pedido no ${restaurant} ficou aguardando o pagamento. Quer ajuda para finalizar? É só pedir de novo por aqui: ${menuUrl}`
    : `Oi${name ? `, ${name}` : ""}! Sentimos falta do seu pedido no ${restaurant}. Que tal tentar de novo? ${menuUrl}`;
}
