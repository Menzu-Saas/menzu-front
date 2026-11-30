import { describe, expect, it } from "vitest";
import { cycleFromParam, cycleParam, PLAN_INCLUDES, yearlyDeal } from "@/lib/plan-offer";

describe("plano único", () => {
  it("anual de R$ 990 equivale a R$ 82,50 por mês, com 2 meses grátis", () => {
    expect(yearlyDeal(9900, 99000)).toEqual({ perMonthCents: 8250, savingCents: 19800, freeMonths: 2 });
    expect(yearlyDeal(9900, null)).toBeNull();
  });

  it("ciclo na URL", () => {
    expect(cycleFromParam("anual")).toBe("yearly");
    expect(cycleFromParam("mensal")).toBe("monthly");
    expect(cycleFromParam(undefined)).toBe("monthly");
    expect(cycleParam("yearly")).toBe("anual");
  });

  it("lista tudo o que o plano inclui", () => {
    expect(PLAN_INCLUDES).toHaveLength(12);
    expect(PLAN_INCLUDES).toContain("Frente de Caixa");
  });
});
