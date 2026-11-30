import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const signUp = vi.fn();
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); } }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({ auth: { signUp } }) }));
const registered = vi.fn();
vi.mock("@/server/payments/service-client", () => ({ createServiceRoleClient: () => ({ rpc: registered }) }));

import { signUpAction } from "@/server/actions/auth";
import { signupSchema } from "@/lib/schemas/auth";
import { trialDaysLeft } from "@/components/plan/trial-banner";

const form = (name = "Pessoa de Teste") => {
  const data = new FormData();
  data.set("name", name);
  data.set("email", "existe@example.com");
  data.set("password", "Forte@123");
  data.set("birthDate", "1990-01-01");
  return data;
};

beforeEach(() => {
  vi.stubEnv("APP_URL", "https://menzu.example.com");
  registered.mockReset().mockResolvedValue({ data: false, error: null });
  signUp.mockReset().mockResolvedValue({ data: { user: { id: "u", identities: [{ id: "i" }] }, session: null }, error: null });
});
afterEach(() => vi.unstubAllEnvs());

describe("segurança do cadastro", () => {
  it("e-mail já cadastrado não cria outra conta (nem manda e-mail)", async () => {
    registered.mockResolvedValue({ data: true, error: null });
    expect(await signUpAction(form())).toMatchObject({ ok: false, fieldErrors: { email: expect.stringContaining("já está cadastrado") } });
    expect(registered).toHaveBeenCalledWith("menzu_email_registered", { p_email: "existe@example.com" });
    expect(signUp).not.toHaveBeenCalled();
  });

  it("se a conferência prévia falhar, a resposta do Supabase ainda barra o e-mail repetido", async () => {
    registered.mockResolvedValue({ data: null, error: { message: "down" } });
    signUp.mockResolvedValue({ data: { user: { id: "u", identities: [] }, session: null }, error: null });
    expect(await signUpAction(form())).toMatchObject({ ok: false, fieldErrors: { email: expect.stringContaining("já está cadastrado") } });
    signUp.mockResolvedValue({ data: { user: null, session: null }, error: { code: "user_already_exists", message: "exists" } });
    expect(await signUpAction(form())).toMatchObject({ ok: false, fieldErrors: { email: expect.stringContaining("já está cadastrado") } });
  });

  it("e-mail novo segue para a confirmação", async () => {
    expect(await signUpAction(form())).toEqual({ ok: true, status: "check_email", email: "existe@example.com" });
    expect(signUp).toHaveBeenCalledOnce();
  });

  it("nome não aceita código", () => {
    const base = { email: "a@b.com", password: "Forte@123", birthDate: "1990-01-01" };
    expect(signupSchema.safeParse({ ...base, name: "<script>alert(1)</script>" }).success).toBe(false);
    expect(signupSchema.safeParse({ ...base, name: "Maria D'Ávila-Souza" }).success).toBe(true);
  });
});

describe("aviso do fim do teste", () => {
  const now = Date.parse("2026-11-30T12:00:00Z");
  it("conta os dias que faltam e some fora do teste", () => {
    expect(trialDaysLeft("trialing", "2026-12-03T10:00:00Z", now)).toBe(3);
    expect(trialDaysLeft("trialing", "2026-11-29T10:00:00Z", now)).toBe(0);
    expect(trialDaysLeft("active", "2026-12-03T10:00:00Z", now)).toBeNull();
  });
});
