import { z } from "zod";
import { isValidBrPhone, onlyDigits } from "@/lib/phone";

/** Request for a custom plan (large restaurants). */
export const customPlanSchema = z.object({
  units: z.coerce.number().int("Informe um número inteiro.").min(1, "Pelo menos 1 unidade.").max(500, "Fale com a gente pelo suporte."),
  ordersPerMonth: z.coerce.number().int("Informe um número inteiro.").min(0, "Informe a média de pedidos.").max(10_000_000, "Valor muito alto."),
  phone: z.string().transform(onlyDigits).refine(isValidBrPhone, "Informe um telefone com DDD."),
  message: z.string().trim().max(1000, "No máximo 1000 caracteres.").optional(),
});
export type CustomPlanInput = z.input<typeof customPlanSchema>;
