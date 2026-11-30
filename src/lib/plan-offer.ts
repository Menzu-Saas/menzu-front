/** What the single Menzu plan includes, in the order shown on the plan page and the checkout. */
export const PLAN_INCLUDES = [
  "Cardápio Digital",
  "Pagamento Online (rápido e seguro, com antifraude)",
  "Pedidos em Balcão (PDV)",
  "QR Code para mesas",
  "Sistema para Garçom com Comanda Digital",
  "Suporte todos os dias, exceto feriados",
  "Cupons e Cashback",
  "Recuperador de Vendas",
  "Agendamento de Pedidos",
  "Cadastro de Entregadores",
  "Frente de Caixa",
  "Display de pedidos para a cozinha (KDS)",
] as const;

export type BillingCycle = "monthly" | "yearly";

/** "anual" / "mensal" in the URL ↔ cycle. */
export const cycleFromParam = (value: string | string[] | undefined): BillingCycle => (value === "anual" ? "yearly" : "monthly");
export const cycleParam = (cycle: BillingCycle) => (cycle === "yearly" ? "anual" : "mensal");

/** Yearly price as a monthly figure and the saving against twelve monthly payments. */
export function yearlyDeal(monthlyCents: number, yearlyCents: number | null) {
  if (!yearlyCents || yearlyCents <= 0) return null;
  const perMonth = Math.round(yearlyCents / 12);
  const saving = monthlyCents * 12 - yearlyCents;
  return { perMonthCents: perMonth, savingCents: Math.max(0, saving), freeMonths: Math.max(0, Math.round(saving / monthlyCents)) };
}
