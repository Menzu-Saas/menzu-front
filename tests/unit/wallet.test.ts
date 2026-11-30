import { describe, expect, it } from "vitest";
import { normalizePixKey, periodRange, pixKeyHint, summarizeMovements, walletCsv } from "@/lib/wallet";

describe("resumo da carteira", () => {
  it("separa entradas, saídas e o resultado, e compara com o período anterior", () => {
    const now = [{ value: 100 }, { value: 50.5 }, { value: -30 }];
    const before = [{ value: 80 }, { value: -10 }];
    expect(summarizeMovements(now, before)).toEqual({ incomeCents: 15050, expensesCents: 3000, netCents: 12050, previousNetCents: 7000, changePct: 72 });
  });

  it("sem período anterior não inventa variação; prejuízo aparece negativo", () => {
    expect(summarizeMovements([{ value: -20 }], [])).toMatchObject({ netCents: -2000, changePct: null });
  });

  it("período em dias corridos, terminando hoje", () => {
    expect(periodRange(7, new Date("2026-11-29T15:00:00-03:00"))).toEqual({ start: "2026-11-23", end: "2026-11-29", prevStart: "2026-11-16", prevEnd: "2026-11-22" });
  });
});

describe("chave Pix do saque", () => {
  it("limpa e valida conforme o tipo", () => {
    expect(normalizePixKey("CPF", "529.982.247-25")).toBe("52998224725");
    expect(normalizePixKey("CNPJ", "11.222.333/0001-81")).toBe("11222333000181");
    expect(normalizePixKey("PHONE", "(81) 99999-9999")).toBe("81999999999");
    expect(normalizePixKey("EMAIL", " Loja@Exemplo.com ")).toBe("loja@exemplo.com");
    expect(normalizePixKey("CPF", "123")).toBeNull();
    expect(normalizePixKey("EVP", "nao-e-uuid")).toBeNull();
  });

  it("mostra só um pedaço da chave", () => {
    expect(pixKeyHint("CPF", "52998224725")).toBe("CPF •••.982.247-••");
    expect(pixKeyHint("EMAIL", "loja@exemplo.com")).toBe("E-mail lo•••@exemplo.com");
    expect(pixKeyHint("PHONE", "81999999999")).toBe("Celular (81) •••••-9999");
  });
});

describe("extrato em CSV", () => {
  it("datas, descrição e valor em reais, sem permitir fórmula", () => {
    const csv = walletCsv([{ id: "1", date: "2026-11-20", description: "=HYPERLINK()", value: -12.5, type: "TRANSFER" }]);
    expect(csv).toContain("Data;Descrição;Tipo;Valor (R$)");
    expect(csv).toContain("20/11/2026;'=HYPERLINK();Saída;-12,50");
  });
});
