import { describe, expect, it } from "vitest";
import { addLine, cartTotal, changeDue, lineTotal, setQuantity, toItems, type PdvLine } from "@/lib/pdv";
import { counterOrderSchema, counterPayload } from "@/lib/schemas/counter";

const burger = { productId: "11111111-1111-4111-8111-111111111111", name: "X-Burger", variantId: null, variantName: null, unitCents: 2500, quantity: 1, notes: "", addons: [] };
const bacon = { optionId: "22222222-2222-4222-8222-222222222222", name: "Bacon", priceCents: 400, quantity: 1 };

describe("carrinho do PDV", () => {
  it("soma itens e adicionais", () => {
    let lines: PdvLine[] = [];
    lines = addLine(lines, burger);
    lines = addLine(lines, { ...burger, addons: [bacon], quantity: 2 });
    expect(lines).toHaveLength(2);
    expect(lineTotal(lines[1]!)).toBe(5800);
    expect(cartTotal(lines)).toBe(8300);
  });

  it("o mesmo item junta na mesma linha; quantidade zero remove", () => {
    let lines = addLine(addLine([], burger), burger);
    expect(lines).toHaveLength(1);
    expect(lines[0]!.quantity).toBe(2);
    lines = setQuantity(lines, lines[0]!.key, 0);
    expect(lines).toEqual([]);
  });

  it("troco só quando o valor dado cobre o total", () => {
    expect(changeDue(8300, 10000)).toBe(1700);
    expect(changeDue(8300, 5000)).toBeNull();
  });

  it("envia só ids e quantidades (o preço é do banco)", () => {
    const items = toItems(addLine([], { ...burger, addons: [bacon], notes: "sem cebola" }));
    expect(items).toEqual([{ product_id: burger.productId, variant_id: null, quantity: 1, notes: "sem cebola", addons: [{ option_id: bacon.optionId, quantity: 1 }] }]);
    expect(JSON.stringify(items)).not.toContain("2500");
  });

  it("pedido de mesa exige o número da mesa", () => {
    const base = { type: "DINE_IN" as const, customerName: "Ana", customerPhone: "(81) 99999-0000", items: toItems(addLine([], burger)), paidWith: "CASH" as const, paidNow: true };
    expect(counterOrderSchema.safeParse(base).success).toBe(false);
    const ok = counterOrderSchema.parse({ ...base, tableNumber: 4, changeForCents: 5000 });
    expect(counterPayload(ok)).toMatchObject({ type: "DINE_IN", table_number: 4, customer: { phone: "81999990000" }, change_for_cents: 5000 });
  });
});
