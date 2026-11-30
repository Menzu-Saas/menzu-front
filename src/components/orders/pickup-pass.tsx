"use client";

import { useEffect, useState } from "react";
import { SuccessCheck } from "@/components/ui/success-check";
import { formatPickupCode, type PickupPassState } from "@/lib/pickup";
import { pickupPassAction } from "@/server/actions/pickup";

const POLL_MS = 5000;

/**
 * Customer's pickup pass: QR + code + order number, nothing else. When the restaurant scans it, the pass turns into
 * an animated check.
 */
export function PickupPass({ orderId, initial, qrSvg }: { orderId: string; initial: PickupPassState; qrSvg: string }) {
  const [state, setState] = useState(initial);
  const verified = Boolean(state.verified_at);
  const ready = state.status === "READY";

  useEffect(() => {
    if (verified || state.status === "CANCELLED") return;
    let stop = false;
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      const next = await pickupPassAction(orderId).catch(() => null);
      if (!stop && next) setState(next);
    };
    const timer = window.setInterval(tick, POLL_MS);
    return () => { stop = true; window.clearInterval(timer); };
  }, [orderId, verified, state.status]);

  if (!state.code || state.status === "CANCELLED") return null;

  if (verified) {
    return <section role="status" aria-live="polite" className="flex flex-col items-center gap-3 rounded-3xl border border-success/30 bg-success-soft p-6 text-center">
      <SuccessCheck size={88} label="Retirada confirmada" />
      <h2 className="text-title-md">Retirada confirmada</h2>
      <p className="text-body-sm text-ink-secondary">Pedido #{state.number} entregue. Bom apetite!</p>
    </section>;
  }

  return <section aria-labelledby="pickup-pass-title" className="mz-enter flex flex-col items-center gap-4 rounded-3xl border-2 border-dashed border-brand-soft-border bg-brand-soft p-5 text-center sm:flex-row sm:text-left">
    <div className="rounded-2xl bg-white p-3 shadow-sm">
      <div className="size-40 [&_svg]:size-full" role="img" aria-label={`QR Code de retirada do pedido ${state.number}`} dangerouslySetInnerHTML={{ __html: qrSvg }} />
    </div>
    <div className="flex flex-col gap-1.5">
      <h2 id="pickup-pass-title" className="text-subheading">Comanda de retirada</h2>
      <p className="text-body-sm text-ink-secondary">Mostre este QR Code (ou diga o código) no balcão para retirar.</p>
      <p className="mt-1 font-mono text-3xl font-extrabold tracking-[0.18em] text-ink">{formatPickupCode(state.code)}</p>
      <p className="text-body-sm font-bold">Pedido #{state.number}</p>
      <p className={ready ? "text-body-sm font-bold text-success" : "text-caption text-ink-muted"}>{ready ? "Pronto! Pode retirar." : "Avisamos aqui quando estiver pronto."}</p>
    </div>
  </section>;
}
