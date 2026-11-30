"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useRestaurantId } from "@/components/admin/current-restaurant";
import { Button, ConfirmationDialog, notify } from "@/components/ui";
import { cancelSubscriptionAction } from "@/server/actions/subscription";

const date = (value: string | null) =>
  value ? new Date(value).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : null;

/**
 * Cancels the monthly plan after a confirmation. `refundable` tells whether the first payment is within 7 days
 * (the database decides again; this only picks the text).
 */
export function CancelPlanButton({ planName, refundable, periodEnd, pendingOnly = false }: {
  planName: string; refundable: boolean; periodEnd: string | null; pendingOnly?: boolean;
}) {
  const rid = useRestaurantId();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const description = pendingOnly
    ? "A cobrança ainda não paga é cancelada e nada é cobrado."
    : refundable
      ? "Você está dentro dos 7 dias do primeiro pagamento: devolvemos o valor integral e o plano é encerrado agora."
      : `O plano continua liberado até ${date(periodEnd) ?? "o fim do período pago"} e não haverá novas cobranças.`;

  async function confirm() {
    const res = await cancelSubscriptionAction(rid);
    if (!res.ok) { notify.error(res.error); throw new Error(res.error); }
    notify.success(res.mode === "refunded_now" ? "Plano cancelado. O reembolso foi solicitado ao Asaas."
      : res.mode === "pending_cancelled" ? "Cobrança cancelada."
      : `Plano cancelado. Ele segue liberado até ${date(res.periodEnd) ?? "o fim do período"}.`);
    router.refresh();
  }

  return <>
    <Button variant="outline" onClick={() => setOpen(true)}>{pendingOnly ? "Cancelar esta cobrança" : "Cancelar plano"}</Button>
    <ConfirmationDialog open={open} onOpenChange={setOpen} tone="danger"
      title={pendingOnly ? "Cancelar a cobrança?" : `Cancelar o plano ${planName}?`}
      description={description} confirmLabel={pendingOnly ? "Cancelar cobrança" : "Cancelar plano"} cancelLabel="Voltar"
      onConfirm={confirm} />
  </>;
}
