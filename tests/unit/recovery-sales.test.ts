import { describe, expect, it } from "vitest";
import { recoveryMessage, recoveryReason, type RecoveryOrder } from "@/lib/recovery";

const now = Date.parse("2026-12-01T12:00:00Z");
const order = (o: Partial<RecoveryOrder>): RecoveryOrder => ({
  id: "1", number: 10, customer_name: "Ana Souza", customer_phone: "81999990000", total_cents: 5000,
  created_at: "2026-12-01T11:00:00Z", status: "PENDING", cancel_reason: null, payments: [{ status: "PENDING", method: "PIX" }], ...o,
});

describe("recuperador de vendas", () => {
  it("Pix não pago há mais de 15 minutos", () => {
    expect(recoveryReason(order({}), now)).toBe("unpaid");
    expect(recoveryReason(order({ created_at: "2026-12-01T11:50:00Z" }), now)).toBeNull();
  });

  it("pedido cancelado sem pagamento; sem telefone válido fica de fora", () => {
    expect(recoveryReason(order({ status: "CANCELLED" }), now)).toBe("cancelled");
    expect(recoveryReason(order({ status: "CANCELLED", payments: [{ status: "PAID", method: "PIX" }] }), now)).toBeNull();
    expect(recoveryReason(order({ customer_phone: "" }), now)).toBeNull();
  });

  it("mensagem com o primeiro nome e o link do cardápio", () => {
    expect(recoveryMessage("Burger House", "Ana Souza", "unpaid", "https://x.test/cardapio/bh")).toContain("Oi, Ana!");
    expect(recoveryMessage("Burger House", "Ana", "cancelled", "https://x.test/cardapio/bh")).toContain("https://x.test/cardapio/bh");
  });
});
