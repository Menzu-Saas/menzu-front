import { describe, expect, it } from "vitest";
import { buildPlanCatalog, upgradeGains, usageRows } from "@/lib/plan-catalog";

const plans = [
  { id: "b", slug: "basico", name: "Básico", description: "x", price_monthly_cents: 4900, sort_order: 10 },
  { id: "p", slug: "pro", name: "Pro", description: "y", price_monthly_cents: 9900, sort_order: 20 },
  { id: "m", slug: "premium", name: "Premium", description: "z", price_monthly_cents: 19900, sort_order: 30 },
];
const f = (plan_id: string, feature_key: string, limit_value: number | null = null) => ({ plan_id, feature_key, enabled: true, limit_value });
const features = [
  f("b", "limit.products", 50), f("b", "limit.orders_month"), f("b", "branding.colors"),
  f("p", "limit.products", 200), f("p", "limit.orders_month"), f("p", "branding.colors"), f("p", "customers.history"), f("p", "reports.period"), f("p", "reports.products"),
  f("m", "limit.products", 500), f("m", "limit.orders_month"), f("m", "branding.colors"), f("m", "customers.history"), f("m", "reports.period"),
  f("m", "orders.auto_accept"), f("m", "loyalty"),
];

describe("catálogo de planos", () => {
  it("lista os limites e só os recursos novos de cada plano, com 'Tudo do anterior'", () => {
    const [basic, pro, premium] = buildPlanCatalog(plans, features);
    expect(basic!.lines).toEqual(["Produtos: 50", "Pedidos por mês: ilimitado", "Cor da loja"]);
    expect(pro!.inherits).toBe("Básico");
    expect(pro!.lines).toEqual(["Produtos: 200", "Pedidos por mês: ilimitado", "Relatórios mais detalhados", "Histórico de clientes"]);
    expect(premium!.inherits).toBe("Pro");
    expect(premium!.lines).toEqual(["Produtos: 500", "Pedidos por mês: ilimitado", "Aceite automático"]);
  });

  it("nunca anuncia recurso que o sistema ainda não tem", () => {
    const premium = buildPlanCatalog(plans, features)[2]!;
    expect(premium.lines.join(" ")).not.toMatch(/fidelidade/i);
  });

  it("mostra o que melhora no próximo plano", () => {
    const catalog = buildPlanCatalog(plans, features);
    expect(upgradeGains(catalog[0]!, catalog[1]!)).toEqual(["Produtos: 50 → 200", "Relatórios mais detalhados", "Histórico de clientes"]);
  });

  it("uso do plano atual, com o que está perto do limite", () => {
    const rows = usageRows(
      { "limit.products": { enabled: true, limit: 50 }, "limit.orders_month": { enabled: true, limit: null } },
      { "limit.products": 46, "limit.orders_month": 300 },
    );
    expect(rows).toEqual([
      { key: "limit.products", label: "Produtos", used: 46, limit: 50, ratio: 0.92, near: true },
      { key: "limit.orders_month", label: "Pedidos por mês", used: 300, limit: null, ratio: 0, near: false },
    ]);
  });
});
