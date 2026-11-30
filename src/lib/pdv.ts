/** Counter (PDV) cart: pure helpers, so the screen and the tests agree on the math. Prices here are only a preview;
 * the database prices the order again. */

export type PdvAddon = { optionId: string; name: string; priceCents: number; quantity: number };
export type PdvLine = {
  key: string; productId: string; name: string; variantId: string | null; variantName: string | null;
  unitCents: number; quantity: number; addons: PdvAddon[]; notes: string;
};

export const lineTotal = (l: PdvLine) => (l.unitCents + l.addons.reduce((s, a) => s + a.priceCents * a.quantity, 0)) * l.quantity;
export const cartTotal = (lines: PdvLine[]) => lines.reduce((s, l) => s + lineTotal(l), 0);

/** Same product, variant, add-ons and notes → one line with more quantity. */
export function addLine(lines: PdvLine[], line: Omit<PdvLine, "key">): PdvLine[] {
  const sig = (l: Omit<PdvLine, "key">) => JSON.stringify([l.productId, l.variantId, l.addons.map((a) => [a.optionId, a.quantity]).sort(), l.notes]);
  const existing = lines.find((l) => sig(l) === sig(line));
  if (existing) return lines.map((l) => (l === existing ? { ...l, quantity: Math.min(99, l.quantity + line.quantity) } : l));
  return [...lines, { ...line, key: `${line.productId}:${Date.now().toString(36)}:${lines.length}` }];
}

export function setQuantity(lines: PdvLine[], key: string, quantity: number): PdvLine[] {
  if (quantity <= 0) return lines.filter((l) => l.key !== key);
  return lines.map((l) => (l.key === key ? { ...l, quantity: Math.min(99, quantity) } : l));
}

/** Lines → database payload items (ids and quantities only). */
export const toItems = (lines: PdvLine[]) => lines.map((l) => ({
  product_id: l.productId, variant_id: l.variantId, quantity: l.quantity,
  ...(l.notes ? { notes: l.notes.slice(0, 140) } : {}),
  addons: l.addons.map((a) => ({ option_id: a.optionId, quantity: a.quantity })),
}));

/** Change to give back for a cash payment, or null when not enough was given. */
export function changeDue(totalCents: number, givenCents: number | null): number | null {
  if (givenCents === null || givenCents < totalCents) return null;
  return givenCents - totalCents;
}
