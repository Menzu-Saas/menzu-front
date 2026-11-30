import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const m = vi.hoisted(() => ({ updateUser: vi.fn(), signOut: vi.fn(), getUser: vi.fn(), recovery: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); } }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({ auth: { updateUser: m.updateUser, signOut: m.signOut, getUser: m.getUser } }) }));
vi.mock("@/server/auth", async (original) => ({ ...(await original<object>()), hasRecoverySession: m.recovery }));

import { resetPasswordAction } from "@/server/actions/auth";

const form = (password: string) => {
  const data = new FormData();
  data.set("password", password);
  data.set("confirm", password);
  return data;
};

beforeEach(() => {
  m.updateUser.mockReset().mockResolvedValue({ error: null });
  m.signOut.mockReset().mockResolvedValue({ error: null });
  m.getUser.mockReset().mockResolvedValue({ data: { user: { id: "u1" } } });
  m.recovery.mockReset().mockResolvedValue(true);
});

describe("nova senha", () => {
  it("recusa senha fraca sem falar com o Supabase", async () => {
    expect(await resetPasswordAction(form("senhafraca1"))).toMatchObject({ ok: false });
    expect(m.updateUser).not.toHaveBeenCalled();
  });

  it("troca a senha e desconecta todos os outros aparelhos", async () => {
    await expect(resetPasswordAction(form("Forte@123"))).rejects.toThrow("redirect");
    expect(m.updateUser).toHaveBeenCalledWith({ password: "Forte@123" });
    expect(m.signOut).toHaveBeenCalledWith({ scope: "others" });
  });
});
