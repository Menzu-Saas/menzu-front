"use client";

import { useState, useTransition } from "react";
import { PiggyBank } from "lucide-react";
import { useRestaurantId } from "@/components/admin/current-restaurant";
import { Button, Input, notify, Switch } from "@/components/ui";
import { formatMoney, parseMoneyToCents } from "@/lib/money";
import { saveCashbackAction } from "@/server/actions/growth";

/** Cashback: a share of each delivered order goes back to the customer, used at the counter. */
export function CashbackSettings({ initial }: { initial: { enabled: boolean; bps: number; minOrderCents: number } }) {
  const rid = useRestaurantId();
  const [enabled, setEnabled] = useState(initial.enabled);
  const [percent, setPercent] = useState(initial.bps / 100);
  const [min, setMin] = useState(initial.minOrderCents ? (initial.minOrderCents / 100).toFixed(2).replace(".", ",") : "");
  const [pending, startTransition] = useTransition();
  const example = Math.floor(5000 * percent / 100);

  return <section className="mz-enter flex flex-col gap-4 rounded-3xl border border-line bg-surface p-5 sm:p-6" aria-labelledby="cashback-title">
    <div className="flex items-start justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-brand-soft text-brand"><PiggyBank size={20} aria-hidden /></span>
        <div><h2 id="cashback-title" className="text-subheading">Cashback</h2><p className="text-body-sm text-ink-muted">Devolva parte do valor e traga o cliente de volta.</p></div>
      </div>
      <Switch checked={enabled} onCheckedChange={setEnabled} aria-label="Ativar cashback" />
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="flex flex-col gap-1.5 text-body-sm font-bold">Porcentagem devolvida
        <span className="flex items-center gap-2">
          <button type="button" aria-label="Diminuir" onClick={() => setPercent((p) => Math.max(0, p - 1))} className="mz-press size-10 rounded-xl border border-line">−</button>
          <span className="w-16 text-center text-2xl font-extrabold tabular-nums">{percent}%</span>
          <button type="button" aria-label="Aumentar" onClick={() => setPercent((p) => Math.min(50, p + 1))} className="mz-press size-10 rounded-xl border border-line">+</button>
        </span>
      </label>
      <label className="flex flex-col gap-1.5 text-body-sm font-bold">Pedido mínimo para ganhar
        <Input inputMode="decimal" placeholder="0,00" value={min} onChange={(e) => setMin(e.target.value.replace(/[^\d.,]/g, ""))} />
      </label>
    </div>
    <p className="rounded-xl bg-surface-muted p-3 text-caption text-ink-secondary">Ex.: num pedido de {formatMoney(5000)} entregue, o cliente ganha {formatMoney(example)}. O saldo fica no telefone dele e é usado no PDV, na próxima compra.</p>
    <Button className="self-end" loading={pending} onClick={() => startTransition(async () => {
      const res = await saveCashbackAction(rid, enabled, percent, min ? parseMoneyToCents(min) : 0);
      if (!res.ok) notify.error(res.error); else notify.success("Cashback salvo.");
    })}>Salvar cashback</Button>
  </section>;
}
