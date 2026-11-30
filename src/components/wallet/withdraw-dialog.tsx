"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowUpRight, KeyRound } from "lucide-react";
import { useRestaurantId } from "@/components/admin/current-restaurant";
import { safely } from "@/components/admin/safely";
import { Button, FormField, Input, ResponsiveSheet, SegmentedControl } from "@/components/ui";
import { SuccessCheck } from "@/components/ui/success-check";
import { formatMoney, parseMoneyToCents } from "@/lib/money";
import { PIX_KEY_LABEL, type PixKeyType } from "@/lib/wallet";
import { savePayoutAccountAction, withdrawAction } from "@/server/actions/wallet";

type Step = "account" | "amount" | "success" | "failed" | "cancelled";
const KEY_TYPES = Object.entries(PIX_KEY_LABEL).map(([value, label]) => ({ value: value as PixKeyType, label }));
const date = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

/**
 * Withdrawal: shows the receiving Pix key right away (or asks for one), then the amount, then an animated result:
 * done, failed or cancelled.
 */
export function WithdrawDialog({ balanceCents, account }: { balanceCents: number | null; account: { hint: string; availableAt: string } | null }) {
  const rid = useRestaurantId();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>(account ? "amount" : "account");
  const [current, setCurrent] = useState(account);
  const [keyType, setKeyType] = useState<PixKeyType>("CNPJ");
  const [key, setKey] = useState("");
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const cents = parseMoneyToCents(amount);
  const [now, setNow] = useState(0);
  const waiting = current ? new Date(current.availableAt).getTime() > now : false;

  function start() {
    setStep(current ? "amount" : "account");
    setError(""); setAmount(""); setNow(Date.now()); setOpen(true);
  }

  function close(next: boolean) {
    if (next) return setOpen(true);
    if (pending) return;
    // Closing in the middle of the flow is a cancellation: say so before leaving.
    if (step === "amount" && amount) { setStep("cancelled"); setMessage("Nenhum valor foi enviado."); return; }
    setOpen(false);
  }

  function saveKey() {
    setError("");
    startTransition(safely(async () => {
      const res = await savePayoutAccountAction(rid, { type: keyType, key });
      if (!res.ok) { setError(res.error); return; }
      setCurrent({ hint: res.hint, availableAt: res.availableAt });
      setKey(""); setStep("amount");
      router.refresh();
    }));
  }

  function withdraw() {
    setError("");
    startTransition(safely(async () => {
      const res = await withdrawAction(rid, { amountCents: cents });
      if (res.ok) {
        setMessage(res.status === "done" ? `${formatMoney(res.amountCents)} enviado para ${current?.hint}.` : `${formatMoney(res.amountCents)} a caminho de ${current?.hint}. O Pix costuma cair em minutos.`);
        setStep("success");
        router.refresh();
        return;
      }
      if (res.code === "NO_ACCOUNT") { setStep("account"); setError(res.error); return; }
      if (res.code === "INVALID" || res.code === "INSUFFICIENT") { setError(res.error); return; }
      setMessage(res.error); setStep("failed");
    }));
  }

  return <>
    <Button size="lg" onClick={start} className="mz-press">Sacar <ArrowUpRight size={18} aria-hidden /></Button>
    <ResponsiveSheet open={open} onOpenChange={close} size="sm"
      title={step === "account" ? "Conta para receber" : step === "amount" ? "Sacar saldo" : step === "success" ? "Saque solicitado" : step === "failed" ? "Saque não realizado" : "Saque cancelado"}
      description={step === "account" ? "O saque vai para uma chave Pix sua. Use, de preferência, o CNPJ ou CPF da conta." : undefined}>
      {step === "account" && <div className="flex flex-col gap-4">
        <SegmentedControl aria-label="Tipo de chave" block options={KEY_TYPES} value={keyType} onChange={setKeyType} />
        <FormField label={`Chave Pix (${PIX_KEY_LABEL[keyType]})`} htmlFor="payout-key" error={error || undefined}>
          <Input value={key} onChange={(e) => { setKey(e.target.value); setError(""); }} autoComplete="off" inputMode={keyType === "EMAIL" || keyType === "EVP" ? "text" : "numeric"} disabled={pending} />
        </FormField>
        <p className="text-caption text-ink-muted">Por segurança, uma chave nova ou trocada só recebe saques 24 horas depois.</p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {current && <Button variant="outline" onClick={() => setStep("amount")} disabled={pending}>Voltar</Button>}
          <Button onClick={saveKey} loading={pending} disabled={!key.trim()}>Salvar chave</Button>
        </div>
      </div>}

      {step === "amount" && current && <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface-muted p-3.5">
          <span className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-surface"><KeyRound size={16} aria-hidden /></span>
            <span className="min-w-0"><span className="block text-caption text-ink-muted">Vai para</span><span className="block truncate font-bold">{current.hint}</span></span>
          </span>
          <button type="button" className="text-body-sm font-bold text-brand" onClick={() => setStep("account")}>Trocar</button>
        </div>
        {waiting ? <p role="status" className="rounded-xl bg-warning-soft p-3.5 text-body-sm text-warning">Chave cadastrada há pouco. Saques liberados a partir de {date(current.availableAt)}.</p> : <>
          <FormField label="Valor" htmlFor="withdraw-amount" error={error || undefined}
            hint={balanceCents !== null ? `Disponível: ${formatMoney(balanceCents)}` : undefined}>
            <Input inputMode="decimal" placeholder="0,00" value={amount} disabled={pending} autoFocus
              onChange={(e) => { setAmount(e.target.value.replace(/[^\d.,]/g, "")); setError(""); }} />
          </FormField>
          {balanceCents !== null && balanceCents > 0 && <button type="button" className="w-fit text-body-sm font-bold text-brand" onClick={() => setAmount((balanceCents / 100).toFixed(2).replace(".", ","))}>Sacar tudo</button>}
        </>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => close(false)} disabled={pending}>Cancelar</Button>
          <Button onClick={withdraw} loading={pending} disabled={waiting || cents < 100}>Sacar {cents >= 100 ? formatMoney(cents) : ""}</Button>
        </div>
      </div>}

      {(step === "success" || step === "failed" || step === "cancelled") && <div role="status" className="flex flex-col items-center gap-3 py-6 text-center">
        <SuccessCheck tone={step === "success" ? "success" : step === "failed" ? "danger" : "neutral"} className={step === "failed" ? "mz-shake" : undefined} />
        <p className="max-w-xs text-body-sm text-ink-secondary">{message}</p>
        <Button variant={step === "success" ? "primary" : "outline"} onClick={() => setOpen(false)} className="mt-2">{step === "failed" ? "Entendi" : "Fechar"}</Button>
      </div>}
    </ResponsiveSheet>
  </>;
}
