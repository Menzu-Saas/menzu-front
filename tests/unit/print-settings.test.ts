import { describe, expect, it } from "vitest";
import { groupReceiptItems, readPrintSettings, stripAccents } from "@/lib/print-settings";

describe("impressão", () => {
  it("lê configurações antigas ou vazias com os padrões", () => {
    expect(readPrintSettings(null)).toMatchObject({ paper: "80", copies: 1, header: "", highlight: { DELIVERY: false } });
    expect(readPrintSettings({ paper: "58", copies: 2 })).toMatchObject({ paper: "58", copies: 2 });
    expect(readPrintSettings({ copies: 99 })).toMatchObject({ copies: 1 });
  });

  it("remove acentos para impressoras que não imprimem", () => {
    expect(stripAccents("Pão de açúcar à moda")).toBe("Pao de acucar a moda");
  });

  it("agrupa itens iguais em uma linha", () => {
    const item = (name: string, q: number) => ({ product_name: name, variant_name: null, notes: null, quantity: q, total_cents: 1000 * q, addons: [] });
    const grouped = groupReceiptItems([item("Coca", 1), item("X-Burger", 1), item("Coca", 2)]);
    expect(grouped.map((i) => [i.product_name, i.quantity, i.total_cents])).toEqual([["Coca", 3, 3000], ["X-Burger", 1, 1000]]);
  });
});
