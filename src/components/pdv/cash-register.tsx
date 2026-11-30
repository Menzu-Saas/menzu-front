"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { ArrowDownLeft, ArrowUpRight, Banknote, CreditCard, Lock, QrCode, Unlock } from "lucide-react";
import { useRestaurantId } from "@/components/admin/current-restaurant";
import { Button, Input, ResponsiveSheet } from "@/components/ui";
import { SuccessCheck } from "@/components/ui/success-check";
import { cn } from "@/lib/cn";
import { formatMoney, parseMoneyToCents } from "@/lib/money";
import { cashMovementAction, closeCashAction, openCashAction, type CashResult, type CashSummary } from "@/server/actions/counter";

const time = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
const KIND = { sale: "Venda", supply: "Suprimento", withdrawal: "Sangria" } as const;
const METHOD = { CASH: { label: "Dinheiro", icon: Banknote }, CARD: { label: "Cartão", icon: CreditCard }, PIX: { label: "Pix", icon: QrCode } } as const;

/** Cash register: open with the starting cash, record supplies and withdrawals, close by counting the drawer. */
export function CashRegister({ initial }: { initial: CashSummary }) {
  const rid = useRestaurantId();
  const [summary, setSummary] = useState(initial);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [sheet, setSheet] = useState<null | "supply" | "withdrawal" | "close">(null);
  const [error, setError] = useState("");
  const [closed, setClosed] = useState<{ expected_cents: number; counted_cents: number; difference_cents: number } | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<CashResult>, after?: (r: Extract<CashResult, { ok: true }>) => void) {
    setError("");
    startTransition(async () => {
      const res = await action();
      if (!res.ok) { setError(res.error); return; }
      setSummary(res.summary); setAmount(""); setNote(""); setSheet(null);
      after?.(res);
    });
  }

  if (!summary.open) {
    return <section className="mz-enter mx-auto flex w-full max-w-md flex-col gap-4 rounded-[2rem] border border-line bg-surface p-6 text-center sm:p-8">
      <span className="mx-auto inline-flex size-14 items-center justify-center rounded-2xl bg-surface-muted"><Lock size={24} aria-hidden /></span>
      <div>
        <h2 className="text-2xl font-extrabold">Caixa fechado</h2>
        <p className="mt-1 text-body-sm text-ink-muted">{summary.last ? `Último fechamento: ${new Date(summary.last.closed_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}.` : "Abra o caixa para começar a registrar as vendas do balcão."}</p>
      </div>
      <label className="flex flex-col gap-1.5 text-left text-body-sm font-bold">Dinheiro na gaveta para começar (troco)
        <Input inputMode="decimal" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))} autoFocus />
      </label>
      {error && <p role="alert" className="mz-shake text-caption font-semibold text-danger">{error}</p>}
      <Button size="lg" loading={pending} onClick={() => run(() => openCashAction(rid, parseMoneyToCents(amount || "0")))}><Unlock size={18} aria-hidden /> Abrir caixa</Button>
    </section>;
  }

  const sales = summary.sales ?? {};
  return <div className="flex flex-col gap-5">
    <section className="mz-enter grid gap-4 lg:grid-cols-[1.2fr_2fr]">
      <div className="flex flex-col justify-between gap-5 rounded-[2rem] bg-inverse p-6 text-white">
        <div>
          <p className="text-body-sm text-white/70">Dinheiro esperado na gaveta</p>
          <p className="mt-1 text-5xl font-extrabold tracking-tight tabular-nums">{formatMoney(summary.expected_cents)}</p>
          <p className="mt-1 text-caption text-white/60">Aberto às {time(summary.opened_at)} com {formatMoney(summary.opening_cents)}.</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setSheet("supply")} className="mz-press flex items-center justify-center gap-1.5 rounded-xl bg-white/10 py-2.5 text-body-sm font-bold"><ArrowDownLeft size={16} aria-hidden /> Suprimento</button>
          <button type="button" onClick={() => setSheet("withdrawal")} className="mz-press flex items-center justify-center gap-1.5 rounded-xl bg-white/10 py-2.5 text-body-sm font-bold"><ArrowUpRight size={16} aria-hidden /> Sangria</button>
          <Button variant="white" className="col-span-2" onClick={() => setSheet("close")}><Lock size={16} aria-hidden /> Fechar caixa</Button>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {(Object.keys(METHOD) as (keyof typeof METHOD)[]).map((m, i) => {
          const { label, icon: Icon } = METHOD[m];
          return <div key={m} className="mz-enter flex flex-col gap-2 rounded-3xl border border-line bg-surface p-5" style={{ ["--i" as string]: i + 1 }}>
            <span className="inline-flex size-9 items-center justify-center rounded-xl bg-surface-muted"><Icon size={18} aria-hidden /></span>
            <span className="text-body-sm text-ink-muted">Vendas em {label.toLowerCase()}</span>
            <span className="text-2xl font-extrabold tabular-nums">{formatMoney(sales[m] ?? 0)}</span>
          </div>;
        })}
        <p className="text-caption text-ink-muted sm:col-span-3">Suprimentos {formatMoney(summary.supply_cents)} · Sangrias {formatMoney(summary.withdrawal_cents)}. Vendas no cartão e Pix não entram na gaveta.</p>
      </div>
    </section>

    <section className="rounded-3xl border border-line bg-surface p-5 sm:p-6" aria-labelledby="mov-caixa">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="mov-caixa" className="text-subheading">Movimentações</h2>
        <Link href="/painel/pdv" className="text-body-sm font-bold text-brand">Ir para o PDV →</Link>
      </div>
      {summary.movements.length === 0 ? <p className="py-6 text-center text-body-sm text-ink-muted">Nenhuma movimentação ainda.</p>
        : <ul className="divide-y divide-line">{summary.movements.map((m) => <li key={m.id} className="flex items-center justify-between gap-3 py-2.5 text-body-sm">
          <span className="min-w-0"><span className="font-bold">{KIND[m.kind]}</span>{m.order_number && <span className="text-ink-muted"> · pedido #{m.order_number}</span>}{m.kind === "sale" && <span className="text-ink-muted"> · {METHOD[m.method as keyof typeof METHOD]?.label}</span>}{m.note && <span className="text-ink-muted"> · {m.note}</span>}</span>
          <span className="flex shrink-0 items-center gap-3"><span className="text-caption text-ink-muted">{time(m.created_at)}</span>
            <span className={cn("font-bold tabular-nums", m.kind === "withdrawal" ? "text-danger" : "text-success")}>{m.kind === "withdrawal" ? "−" : "+"} {formatMoney(m.amount_cents)}</span></span>
        </li>)}</ul>}
    </section>

    <ResponsiveSheet open={sheet !== null} onOpenChange={(open) => { if (!open) { setSheet(null); setError(""); } }} size="sm"
      title={sheet === "supply" ? "Suprimento (colocar dinheiro)" : sheet === "withdrawal" ? "Sangria (retirar dinheiro)" : "Fechar caixa"}
      description={sheet === "close" ? `Conte o dinheiro da gaveta. O esperado é ${formatMoney(summary.expected_cents)}.` : undefined}>
      <div className="flex flex-col gap-3">
        <Input inputMode="decimal" placeholder="0,00" aria-label={sheet === "close" ? "Dinheiro contado" : "Valor"} value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))} autoFocus />
        <Input placeholder={sheet === "close" ? "Observação (opcional)" : "Motivo (opcional)"} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
        {error && <p role="alert" className="mz-shake text-caption font-semibold text-danger">{error}</p>}
        <Button loading={pending} disabled={!amount.trim()} onClick={() => {
          const cents = parseMoneyToCents(amount);
          if (sheet === "close") run(() => closeCashAction(rid, cents, note), (r) => setClosed(r.closed ?? null));
          else if (sheet) run(() => cashMovementAction(rid, sheet, cents, note));
        }}>{sheet === "close" ? "Fechar caixa" : "Registrar"}</Button>
      </div>
    </ResponsiveSheet>

    <ResponsiveSheet open={closed !== null} onOpenChange={(open) => { if (!open) setClosed(null); }} title="Caixa fechado" size="sm">
      {closed && <div role="status" className="flex flex-col items-center gap-3 py-4 text-center">
        <SuccessCheck size={84} tone={closed.difference_cents === 0 ? "success" : "neutral"} />
        <p className="text-body-sm">Esperado {formatMoney(closed.expected_cents)} · Contado {formatMoney(closed.counted_cents)}</p>
        <p className={cn("text-2xl font-extrabold", closed.difference_cents === 0 ? "text-success" : closed.difference_cents > 0 ? "text-warning" : "text-danger")}>
          {closed.difference_cents === 0 ? "Caixa batido" : `${closed.difference_cents > 0 ? "Sobra" : "Falta"} de ${formatMoney(Math.abs(closed.difference_cents))}`}
        </p>
        <Button className="mt-2" onClick={() => setClosed(null)}>Ok</Button>
      </div>}
    </ResponsiveSheet>
  </div>;
}
