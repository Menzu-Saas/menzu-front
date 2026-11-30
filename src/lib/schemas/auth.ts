import { z } from "zod";
import { isValidCpf } from "@/lib/cpf";

export const PASSWORD_MIN = 8;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: "Informe um e-mail válido." }));

/** Rules of a new password, in the order they are shown and checked. */
export const PASSWORD_RULES = [
  { key: "length", label: `${PASSWORD_MIN} caracteres ou mais`, test: (v: string) => v.length >= PASSWORD_MIN, error: `A senha deve ter pelo menos ${PASSWORD_MIN} caracteres.` },
  { key: "upper", label: "Uma letra maiúscula", test: (v: string) => /\p{Lu}/u.test(v), error: "Use pelo menos uma letra maiúscula." },
  { key: "lower", label: "Uma letra minúscula", test: (v: string) => /\p{Ll}/u.test(v), error: "Use pelo menos uma letra minúscula." },
  { key: "digit", label: "Um número", test: (v: string) => /\d/.test(v), error: "Use pelo menos um número." },
  { key: "symbol", label: "Um caractere especial (@ ! % #)", test: (v: string) => /[^\p{L}\d\s]/u.test(v), error: "Use pelo menos um caractere especial, como @ ! % #." },
] as const;

/** Each rule and whether the password meets it (for the live checklist). */
export function passwordChecks(value: string) {
  return PASSWORD_RULES.map((rule) => ({ key: rule.key, label: rule.label, ok: rule.test(value) }));
}

const newPassword = z
  .string()
  .max(72, { error: "A senha deve ter no máximo 72 caracteres." })
  .superRefine((value, ctx) => {
    const broken = PASSWORD_RULES.find((rule) => !rule.test(value));
    if (broken) ctx.addIssue({ code: "custom", message: broken.error });
  });

/** Minimum age to create an account. */
export const MIN_AGE = 12;

/** Whole years between a YYYY-MM-DD birth date and today. */
export function ageOn(birth: string, today = new Date()): number {
  const [y, m, d] = birth.split("-").map(Number);
  let age = today.getFullYear() - y!;
  if (today.getMonth() + 1 < m! || (today.getMonth() + 1 === m! && today.getDate() < d!)) age--;
  return age;
}

const birthDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Informe sua data de nascimento." })
  .refine((v) => !Number.isNaN(new Date(v + "T12:00:00").getTime()), { error: "Informe uma data válida." })
  .refine((v) => ageOn(v) <= 120, { error: "Informe uma data válida." })
  .refine((v) => ageOn(v) >= MIN_AGE, { error: `É preciso ter ${MIN_AGE} anos ou mais para criar uma conta.` });

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, { error: "Informe sua senha." }),
});

export const signupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, { error: "Informe seu nome." })
    .max(80, { error: "O nome deve ter no máximo 80 caracteres." })
    .refine((v) => !/[<>{}\\`]/.test(v), { error: "Use apenas letras, números e pontuação comum no nome." }),
  email: emailSchema,
  password: newPassword,
  birthDate,
});

/** CPF exigido no cadastro feito a partir do checkout do comprador (necessário para cobranças Pix). */
export const cpfSchema = z
  .string()
  .transform((v) => v.replace(/\D/g, ""))
  .refine(isValidCpf, { error: "Informe um CPF válido." });

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({ password: newPassword, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { error: "As senhas não conferem.", path: ["confirm"] });

export type LoginInput = z.input<typeof loginSchema>;
export type SignupInput = z.input<typeof signupSchema>;
export type ForgotPasswordInput = z.input<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.input<typeof resetPasswordSchema>;

/** Field name → first error message. */
export type FieldErrors = Record<string, string>;

/** Flattens a ZodError into `{ "path.joined.by.dots": firstMessage }` ("_form" for root-level issues). */
export function fieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.map(String).join(".") || "_form";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
