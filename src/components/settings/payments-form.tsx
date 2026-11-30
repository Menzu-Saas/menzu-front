"use client";

import Link from "next/link";
import { Banknote, CreditCard, QrCode } from "lucide-react";
import { useState } from "react";
import { Switch } from "@/components/ui";
import { useRestaurantId } from "@/components/admin/current-restaurant";
import { updatePaymentsAction } from "@/server/actions/settings";
import { PAYMENT_METHODS, type PaymentMethodValue } from "@/lib/schemas/settings";
import { SettingsSection, SwitchRow } from "./shared";
import { useSectionSave } from "./save-all";

const ROWS: { method: PaymentMethodValue; label: string; hint: string; icon: typeof QrCode; online: boolean }[] = [
  { method: "PIX", label: "Pix", hint: "O cliente paga na hora pelo cardápio.", icon: QrCode, online: true },
  { method: "CARD_ONLINE", label: "Cartão de crédito e débito", hint: "Pago online, na página segura do Asaas.", icon: CreditCard, online: true },
  { method: "CASH", label: "Dinheiro", hint: "Na entrega, na retirada ou na mesa, com troco.", icon: Banknote, online: false },
];

/** Accepted payment methods. Everything comes on; online methods only show to customers once the payment account is ready. */
export function PaymentsForm({ methods, onlineReady }: { methods: PaymentMethodValue[]; onlineReady: boolean }) {
  const rid = useRestaurantId();
  const initial = PAYMENT_METHODS.filter((m) => methods.includes(m));
  const [selected, setSelected] = useState<PaymentMethodValue[]>(initial);
  const dirty = selected.join() !== initial.join();
  const { errors, clear, submit } = useSectionSave("pagamentos", "Pagamentos", {
    dirty, run: () => updatePaymentsAction(rid, { payment_methods: selected }),
  });

  function toggle(method: PaymentMethodValue, on: boolean) {
    setSelected((list) => PAYMENT_METHODS.filter((m) => (m === method ? on : list.includes(m))));
    clear("payment_methods");
  }

  return <SettingsSection id="pagamentos" title="Pagamentos" description="Escolha o que o cliente pode usar no cardápio.">
    <form noValidate onSubmit={submit} className="flex flex-col gap-3.5">
      {ROWS.map(({ method, label, hint, icon: Icon, online }) => (
        <SwitchRow key={method} id={`pay-${method}`}
          label={label}
          hint={online && !onlineReady ? `${hint} Aparece depois que a conta de pagamentos estiver pronta.` : hint}
          icon={<span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-ink-secondary"><Icon size={18} aria-hidden /></span>}
          control={<Switch id={`pay-${method}`} checked={selected.includes(method)} onCheckedChange={(v) => toggle(method, v)} />}
        />
      ))}
      {errors.payment_methods && <p role="alert" className="mz-shake text-caption font-semibold text-danger">{errors.payment_methods}</p>}
      {!onlineReady && <p className="rounded-xl bg-surface-muted px-3.5 py-3 text-caption text-ink-secondary">
        Para receber Pix e cartão, crie a conta de pagamentos na <Link href="/painel/carteira" className="font-bold text-brand underline">Carteira</Link>.
      </p>}
    </form>
  </SettingsSection>;
}
