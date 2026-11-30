"use client";

import { useState, useTransition } from "react";
import { Zap } from "lucide-react";
import { useRestaurantId } from "@/components/admin/current-restaurant";
import { notify, Switch } from "@/components/ui";
import { setAutoAcceptAction } from "@/server/actions/settings";

/** "Aceitar os pedidos automaticamente", right on the orders screen. */
export function AutoAcceptToggle({ initial }: { initial: boolean }) {
  const rid = useRestaurantId();
  const [on, setOn] = useState(initial);
  const [pending, startTransition] = useTransition();
  return <label className="inline-flex items-center gap-2.5 rounded-2xl border border-line bg-surface px-3.5 py-2 text-body-sm font-bold">
    <Zap size={16} className={on ? "text-brand" : "text-ink-muted"} aria-hidden />
    Aceitar pedidos automaticamente
    <Switch checked={on} disabled={pending} aria-label="Aceitar pedidos automaticamente" onCheckedChange={(next) => {
      setOn(next);
      startTransition(async () => {
        const res = await setAutoAcceptAction(rid, next);
        if (!res.ok) { setOn(!next); notify.error(res.error ?? "Não foi possível mudar."); return; }
        notify.success(next ? "Pedidos novos entram aceitos." : "Pedidos novos aguardam o seu aceite.");
      });
    }} />
  </label>;
}
