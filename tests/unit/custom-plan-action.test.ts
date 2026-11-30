import { beforeEach, describe, expect, it, vi } from "vitest";

const rid = "11111111-1111-4111-8111-111111111111";
const m = vi.hoisted(() => ({ requireMemberOf: vi.fn(), rpc: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/server/auth", () => ({ requireMemberOf: m.requireMemberOf }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({ rpc: m.rpc }) }));

import { requestCustomPlanAction } from "@/server/actions/custom-plan";

beforeEach(() => {
  m.requireMemberOf.mockReset().mockResolvedValue({ ok: true, restaurantId: rid, user: { id: "u" } });
  m.rpc.mockReset().mockResolvedValue({ data: "id", error: null });
});

describe("plano sob medida", () => {
  it("envia o pedido do dono com o telefone só em dígitos", async () => {
    expect(await requestCustomPlanAction(rid, { units: "3", ordersPerMonth: "4000", phone: "(81) 99999-9999", message: "3 lojas" })).toEqual({ ok: true });
    expect(m.requireMemberOf).toHaveBeenCalledWith(rid, ["OWNER"]);
    expect(m.rpc).toHaveBeenCalledWith("request_custom_plan", { p_restaurant_id: rid, p_units: 3, p_orders_per_month: 4000, p_phone: "81999999999", p_message: "3 lojas" });
  });

  it("valida antes de gravar", async () => {
    const res = await requestCustomPlanAction(rid, { units: "0", ordersPerMonth: "", phone: "123" });
    expect(res).toMatchObject({ ok: false, fieldErrors: { units: expect.any(String), phone: "Informe um telefone com DDD." } });
    expect(m.rpc).not.toHaveBeenCalled();
  });

  it("mostra o limite diário vindo do banco", async () => {
    m.rpc.mockResolvedValue({ data: null, error: { message: "MENZU:RATE_LIMITED", details: "Recebemos seu pedido. Aguarde o nosso contato." } });
    expect(await requestCustomPlanAction(rid, { units: 1, ordersPerMonth: 10, phone: "81999999999" })).toEqual({ ok: false, error: "Recebemos seu pedido. Aguarde o nosso contato." });
  });
});
