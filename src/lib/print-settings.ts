import { z } from "zod";

/** How the restaurant's receipts (comandas) are printed. Stored in restaurants.print_settings. */
export const printSettingsSchema = z.object({
  paper: z.enum(["80", "58"]).default("80"),
  copies: z.number().int().min(1).max(5).default(1),
  removeAccents: z.boolean().default(false),
  header: z.string().trim().max(40).default(""),
  footer: z.string().trim().max(40).default(""),
  showTable: z.boolean().default(true),
  groupItems: z.boolean().default(false),
  addonGroupNames: z.boolean().default(false),
  highlight: z.object({ DELIVERY: z.boolean().default(false), PICKUP: z.boolean().default(false), DINE_IN: z.boolean().default(false) }).default({ DELIVERY: false, PICKUP: false, DINE_IN: false }),
});
export type PrintSettings = z.output<typeof printSettingsSchema>;

export const DEFAULT_PRINT_SETTINGS: PrintSettings = printSettingsSchema.parse({});

/** Whatever is stored (maybe old or partial) → full settings with defaults. */
export function readPrintSettings(value: unknown): PrintSettings {
  const parsed = printSettingsSchema.safeParse(value && typeof value === "object" ? value : {});
  return parsed.success ? parsed.data : DEFAULT_PRINT_SETTINGS;
}

/** "Pão de açúcar" → "Pao de acucar" (some thermal printers print accents as garbage). */
export const stripAccents = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "");

export const HIGHLIGHT_TEXT = { DELIVERY: "PARA ENTREGA", PICKUP: "RETIRADA NO LOCAL", DINE_IN: "CONSUMO NO LOCAL" } as const;

/** Items with the same name, size, add-ons and notes printed as one line ("economizar papel"). */
export function groupReceiptItems<T extends { product_name: string; variant_name: string | null; notes: string | null; quantity: number; total_cents: number; addons: { option_name: string; quantity: number }[] }>(items: T[]): T[] {
  const out: T[] = [];
  for (const item of items) {
    const sig = JSON.stringify([item.product_name, item.variant_name, item.notes, item.addons.map((a) => [a.option_name, a.quantity])]);
    const same = out.find((o) => JSON.stringify([o.product_name, o.variant_name, o.notes, o.addons.map((a) => [a.option_name, a.quantity])]) === sig);
    if (same) { same.quantity += item.quantity; same.total_cents += item.total_cents; } else out.push({ ...item });
  }
  return out;
}
