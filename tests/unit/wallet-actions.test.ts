import { beforeEach, describe, expect, it, vi } from "vitest";

const rid = "11111111-1111-4111-8111-111111111111";
const m = vi.hoisted(() => ({
  requireMemberOf: vi.fn(), account: vi.fn(), count: vi.fn(), insert: vi.fn(), updates: [] as unknown[],
  upsert: vi.fn(), audit: vi.fn(), client: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/auth", () => ({ requireMemberOf: m.requireMemberOf }));
vi.mock("@/server/payments/asaas-store", () => ({
  restaurantAsaasClient: m.client,
  asaasStore: () => ({
    from: (table: string) => {
      if (table === "audit_logs") return { insert: m.audit };
      if (table === "restaurant_payout_accounts") return { upsert: m.upsert, select: () => ({ eq: () => ({ maybeSingle: m.account }) }) };
      return {
        select: () => ({ eq: () => ({ gte: m.count }) }),
        insert: (row: unknown) => ({ select: () => ({ single: () => m.insert(row) }) }),
        update: (patch: unknown) => ({ eq: async () => { m.updates.push(patch); return { error: null }; } }),
      };
    },
  }),
}));

import { encryptAsaasKey } from "@/server/payments/asaas-security";
import { AsaasError } from "@/server/payments/asaas-client";
import { savePayoutAccountAction, withdrawAction } from "@/server/actions/wallet";

const asaas = { getBalanceCents: vi.fn(), requestPixWithdrawal: vi.fn() };

beforeEach(() => {
  vi.stubEnv("ASAAS_ENCRYPTION_KEY", "a".repeat(64));
  m.requireMemberOf.mockReset().mockResolvedValue({ ok: true, restaurantId: rid, user: { id: "owner" } });
  m.account.mockReset().mockResolvedValue({ data: { pix_key_type: "CPF", encrypted_pix_key: encryptAsaasKey("52998224725", `payout-pix:${rid}`), available_at: "2020-01-01T00:00:00Z" } });
  m.count.mockReset().mockResolvedValue({ count: 0 });
  m.insert.mockReset().mockResolvedValue({ data: { id: "w-1" }, error: null });
  m.upsert.mockReset().mockResolvedValue({ error: null });
  m.audit.mockReset().mockResolvedValue({ error: null });
  m.updates.length = 0;
  asaas.getBalanceCents.mockReset().mockResolvedValue(50_000);
  asaas.requestPixWithdrawal.mockReset().mockResolvedValue({ id: "tra_1", status: "PENDING" });
  m.client.mockReset().mockResolvedValue(asaas);
});

describe("chave Pix do saque", () => {
  it("guarda a chave cifrada e libera saques só depois de 24 horas", async () => {
    const res = await savePayoutAccountAction(rid, { type: "CPF", key: "529.982.247-25" });
    expect(res).toMatchObject({ ok: true, hint: "CPF •••.982.247-••" });
    const row = m.upsert.mock.calls[0]![0];
    expect(row.encrypted_pix_key).not.toContain("52998224725");
    expect(new Date(row.available_at).getTime() - Date.now()).toBeGreaterThan(23 * 3600 * 1000);
    expect(m.audit).toHaveBeenCalled();
  });

  it("recusa chave inválida e quem não é dono", async () => {
    expect(await savePayoutAccountAction(rid, { type: "CPF", key: "111" })).toMatchObject({ ok: false });
    m.requireMemberOf.mockResolvedValue({ ok: false, error: "Sem permissão." });
    expect(await savePayoutAccountAction(rid, { type: "CPF", key: "52998224725" })).toEqual({ ok: false, error: "Sem permissão." });
    expect(m.upsert).not.toHaveBeenCalled();
  });
});

describe("saque", () => {
  it("sem chave cadastrada pede o cadastro", async () => {
    m.account.mockResolvedValue({ data: null });
    expect(await withdrawAction(rid, { amountCents: 1000 })).toMatchObject({ ok: false, code: "NO_ACCOUNT" });
  });

  it("chave nova espera 24 horas", async () => {
    m.account.mockResolvedValue({ data: { pix_key_type: "CPF", encrypted_pix_key: "x", available_at: new Date(Date.now() + 3600_000).toISOString() } });
    expect(await withdrawAction(rid, { amountCents: 1000 })).toMatchObject({ ok: false, code: "WAITING" });
    expect(asaas.requestPixWithdrawal).not.toHaveBeenCalled();
  });

  it("não saca mais que o saldo", async () => {
    expect(await withdrawAction(rid, { amountCents: 60_000 })).toMatchObject({ ok: false, code: "INSUFFICIENT" });
    expect(m.insert).not.toHaveBeenCalled();
  });

  it("registra antes de enviar e usa o registro como referência (sem pagar duas vezes)", async () => {
    expect(await withdrawAction(rid, { amountCents: 12_345 })).toEqual({ ok: true, status: "pending", amountCents: 12_345 });
    expect(asaas.requestPixWithdrawal).toHaveBeenCalledWith({ amountCents: 12_345, externalReference: "withdrawal:w-1", pixAddressKey: "52998224725", pixAddressKeyType: "CPF" });
    expect(m.updates[0]).toMatchObject({ status: "pending", provider_transfer_id: "tra_1" });
  });

  it("recusa do Asaas vira falha; resposta perdida pede para conferir o extrato", async () => {
    asaas.requestPixWithdrawal.mockRejectedValueOnce(new AsaasError("REQUEST_FAILED", 400));
    expect(await withdrawAction(rid, { amountCents: 1000 })).toMatchObject({ ok: false, code: "FAILED" });
    asaas.requestPixWithdrawal.mockRejectedValueOnce(new AsaasError("UNKNOWN_RESULT"));
    expect(await withdrawAction(rid, { amountCents: 1000 })).toMatchObject({ ok: false, code: "UNKNOWN" });
  });

  it("limite de saques por dia", async () => {
    m.count.mockResolvedValue({ count: 3 });
    expect(await withdrawAction(rid, { amountCents: 1000 })).toMatchObject({ ok: false, code: "LIMIT" });
  });
});
