import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/components/ui", async (original) => ({ ...(await original<object>()), notify: { success: vi.fn(), error: vi.fn() } }));

import { SettingsSaveProvider, useSectionSave } from "@/components/settings/save-all";

function Section({ id, run }: { id: string; run: () => Promise<{ ok: true } | { ok: false; fieldErrors: Record<string, string> }> }) {
  const [value, setValue] = useState("");
  const { errors, submit } = useSectionSave(id, id, { dirty: value !== "", run });
  return <form onSubmit={submit}>
    <input aria-label={id} value={value} onChange={(e) => setValue(e.target.value)} />
    {errors.name && <p role="alert">{errors.name}</p>}
  </form>;
}

describe("um botão de salvar para todas as configurações", () => {
  it("só aparece com alteração e salva todas as seções alteradas de uma vez", async () => {
    const a = vi.fn().mockResolvedValue({ ok: true });
    const b = vi.fn().mockResolvedValue({ ok: false, fieldErrors: { name: "Nome obrigatório." } });
    const c = vi.fn().mockResolvedValue({ ok: true });
    render(<SettingsSaveProvider><Section id="Perfil" run={a} /><Section id="Horários" run={b} /><Section id="Endereço" run={c} /></SettingsSaveProvider>);
    expect(screen.queryByRole("button", { name: "Salvar alterações" })).toBeNull();
    await userEvent.type(screen.getByLabelText("Perfil"), "x");
    await userEvent.type(screen.getByLabelText("Horários"), "y");
    expect(screen.getByText(/Perfil, Horários/)).toBeTruthy();
    await act(async () => { await userEvent.click(screen.getByRole("button", { name: "Salvar alterações" })); });
    expect(a).toHaveBeenCalledOnce();
    expect(b).toHaveBeenCalledOnce();
    expect(c).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe("Nome obrigatório.");
  });
});
