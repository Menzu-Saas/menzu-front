import { z } from "zod";
import { cartItemSchema } from "@/lib/schemas/order";
import { isValidBrPhone, onlyDigits } from "@/lib/phone";

/** Counter sale (PDV): what the cashier sends. Prices are always computed by the database. */
export const counterOrderSchema = z.object({
  type: z.enum(["PICKUP", "DINE_IN"]),
  tableNumber: z.number().int().min(1).max(999).nullable().optional(),
  customerName: z.string().trim().min(2, "Informe o nome do cliente.").max(80),
  customerPhone: z.string().transform(onlyDigits).refine(isValidBrPhone, "Informe um telefone com DDD."),
  notes: z.string().trim().max(500).optional(),
  items: z.array(cartItemSchema).min(1, "Adicione pelo menos um item.").max(50),
  paidWith: z.enum(["CASH", "CARD", "PIX"]),
  paidNow: z.boolean(),
  changeForCents: z.number().int().min(0).max(100_000_00).nullable().optional(),
  useCashback: z.boolean().optional(),
}).refine((v) => v.type !== "DINE_IN" || Boolean(v.tableNumber), { message: "Informe o número da mesa.", path: ["tableNumber"] });

export type CounterOrderInput = z.input<typeof counterOrderSchema>;

/** Payload for the database (same shape as the menu's order, minus what the counter decides). */
export function counterPayload(v: z.output<typeof counterOrderSchema>) {
  return {
    type: v.type,
    ...(v.type === "DINE_IN" ? { table_number: v.tableNumber } : {}),
    customer: { name: v.customerName, phone: v.customerPhone },
    ...(v.notes ? { notes: v.notes } : {}),
    ...(v.paidWith === "CASH" && v.changeForCents ? { change_for_cents: v.changeForCents } : {}),
    items: v.items,
    ...(v.useCashback ? { use_cashback: true } : {}),
  };
}
