import { beforeEach, describe, expect, it, vi } from "vitest";

const rid = "11111111-1111-4111-8111-111111111111";
const m = vi.hoisted(() => ({
  requireMemberOf: vi.fn(),
  rpc: vi.fn(),
  process: vi.fn(),
  client: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath }));
vi.mock("@/server/auth", () => ({ requireMemberOf: m.requireMemberOf }));
vi.mock("@/server/payments/asaas-store", () => ({ asaasStore: () => ({ rpc: m.rpc }), restaurantAsaasClient: vi.fn() }));
vi.mock("@/server/payments/asaas-subscription", () => ({
  menzuAsaasClient: m.client,
  openInvoiceUrl: vi.fn(),
  processSubscriptionCancellations: m.process,
}));

import { cancelSubscriptionAction } from "@/server/actions/subscription";

beforeEach(() => {
  m.requireMemberOf.mockReset().mockResolvedValue({ ok: true, restaurantId: rid, user: { id: "owner-1" } });
  m.rpc.mockReset().mockResolvedValue({ data: { mode: "at_period_end", period_end: "2026-12-20T00:00:00Z" }, error: null });
  m.process.mockReset().mockResolvedValue({ done: 1, failed: 0 });
  m.client.mockReset().mockReturnValue({ fake: true });
  m.revalidatePath.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("cancelSubscriptionAction", () => {
  it("só o dono cancela", async () => {
    m.requireMemberOf.mockResolvedValue({ ok: false, error: "Sem permissão." });
    expect(await cancelSubscriptionAction(rid)).toEqual({ ok: false, error: "Sem permissão." });
    expect(m.requireMemberOf).toHaveBeenCalledWith(rid, ["OWNER"]);
    expect(m.rpc).not.toHaveBeenCalled();
  });

  it("cancela no banco com o usuário da sessão e já envia ao Asaas", async () => {
    expect(await cancelSubscriptionAction(rid)).toEqual({ ok: true, mode: "at_period_end", periodEnd: "2026-12-20T00:00:00Z" });
    expect(m.rpc).toHaveBeenCalledWith("cancel_restaurant_subscription", { p_restaurant_id: rid, p_actor_id: "owner-1" });
    expect(m.process).toHaveBeenCalledWith(expect.anything(), { fake: true });
    expect(m.revalidatePath).toHaveBeenCalledWith("/painel/plano");
  });

  it("em até 7 dias devolve o dinheiro e encerra na hora", async () => {
    m.rpc.mockResolvedValue({ data: { mode: "refunded_now", period_end: "2026-11-29T12:00:00Z" }, error: null });
    expect(await cancelSubscriptionAction(rid)).toMatchObject({ ok: true, mode: "refunded_now" });
  });

  it("falha do Asaas não desfaz o cancelamento (a fila tenta de novo)", async () => {
    m.process.mockRejectedValue(new Error("down"));
    expect(await cancelSubscriptionAction(rid)).toMatchObject({ ok: true, mode: "at_period_end" });
  });

  it("mostra o motivo do banco quando não há plano para cancelar", async () => {
    m.rpc.mockResolvedValue({ data: null, error: { message: "MENZU:NOT_FOUND", details: "Não há plano pago ativo para cancelar." } });
    expect(await cancelSubscriptionAction(rid)).toEqual({ ok: false, error: "Não há plano pago ativo para cancelar." });
    expect(m.process).not.toHaveBeenCalled();
  });

  it("erro desconhecido vira mensagem genérica", async () => {
    m.rpc.mockResolvedValue({ data: null, error: { message: "connection reset" } });
    expect(await cancelSubscriptionAction(rid)).toEqual({ ok: false, error: "Não foi possível cancelar agora. Tente novamente." });
  });
});
