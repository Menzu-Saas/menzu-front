import { centsToCsv, toCsv } from "@/lib/csv";
import { isValidCpf } from "@/lib/cpf";

export type Movement = { id: string; date: string; description?: string | null; value: number; type: string };
export type PixKeyType = "CPF" | "CNPJ" | "EMAIL" | "PHONE" | "EVP";

export const PIX_KEY_LABEL: Record<PixKeyType, string> = { CPF: "CPF", CNPJ: "CNPJ", EMAIL: "E-mail", PHONE: "Celular", EVP: "Chave aleatória" };

const toCents = (value: number) => Math.round(value * 100);

/** Money in and out of a period, the result, and how it compares with the period before. */
export function summarizeMovements(current: { value: number }[], previous: { value: number }[]) {
  const income = current.filter((m) => m.value > 0).reduce((s, m) => s + toCents(m.value), 0);
  const expenses = current.filter((m) => m.value < 0).reduce((s, m) => s - toCents(m.value), 0);
  const net = income - expenses;
  const previousNet = previous.reduce((s, m) => s + toCents(m.value), 0);
  const changePct = previous.length === 0 || previousNet === 0 ? null : Math.round(((net - previousNet) / Math.abs(previousNet)) * 100);
  return { incomeCents: income, expensesCents: expenses, netCents: net, previousNetCents: previousNet, changePct };
}

const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);
const shift = (base: Date, days: number) => new Date(base.getTime() + days * 86_400_000);

/** Last `days` calendar days ending today (Brasília), and the same span right before. */
export function periodRange(days: number, today = new Date()) {
  return {
    start: ymd(shift(today, -(days - 1))), end: ymd(today),
    prevStart: ymd(shift(today, -(2 * days - 1))), prevEnd: ymd(shift(today, -days)),
  };
}

/** Cleans a Pix key for its type; null when it is not valid. */
export function normalizePixKey(type: PixKeyType, raw: string): string | null {
  const value = raw.trim();
  const digits = value.replace(/\D/g, "");
  switch (type) {
    case "CPF": return digits.length === 11 && isValidCpf(digits) ? digits : null;
    case "CNPJ": return digits.length === 14 ? digits : null;
    case "PHONE": {
      const local = digits.startsWith("55") && digits.length >= 12 ? digits.slice(2) : digits;
      return /^\d{2}9\d{8}$/.test(local) ? local : null;
    }
    case "EMAIL": { const email = value.toLowerCase(); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 77 ? email : null; }
    case "EVP": return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) ? value.toLowerCase() : null;
  }
}

/** A partial view of the key, safe to show on screen. */
export function pixKeyHint(type: PixKeyType, key: string): string {
  const label = PIX_KEY_LABEL[type];
  switch (type) {
    case "CPF": return `${label} •••.${key.slice(3, 6)}.${key.slice(6, 9)}-••`;
    case "CNPJ": return `${label} ••.${key.slice(2, 5)}.${key.slice(5, 8)}/••••-••`;
    case "EMAIL": { const [user = "", domain = ""] = key.split("@"); return `${label} ${user.slice(0, 2)}•••@${domain}`; }
    case "PHONE": return `${label} (${key.slice(0, 2)}) •••••-${key.slice(-4)}`;
    case "EVP": return `${label} ${key.slice(0, 4)}…${key.slice(-4)}`;
  }
}

const brDate = (iso: string) => { const [y, m, d] = iso.slice(0, 10).split("-"); return `${d}/${m}/${y}`; };

/** Statement for Excel (pt-BR). */
export function walletCsv(rows: Movement[]): string {
  return toCsv(rows, [
    { header: "Data", value: (r) => brDate(r.date) },
    { header: "Descrição", value: (r) => r.description || r.type },
    { header: "Tipo", value: (r) => (r.value >= 0 ? "Entrada" : "Saída") },
    { header: "Valor (R$)", value: (r) => centsToCsv(toCents(r.value)) },
  ]);
}
