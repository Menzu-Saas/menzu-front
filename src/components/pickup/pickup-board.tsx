"use client";

import { useCallback, useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Camera, CameraOff, ChefHat, PackageCheck, ScanLine } from "lucide-react";
import { OpsHeader } from "@/components/kitchen/ops-header";
import { Button, ResponsiveSheet } from "@/components/ui";
import { SuccessCheck } from "@/components/ui/success-check";
import { cn } from "@/lib/cn";
import { ORDER_STATUS_LABEL } from "@/lib/order-status";
import { parsePickupCode, splitPickupBoard, type PickupBoardOrder, type PickupCheck } from "@/lib/pickup";
import { pickupBoardAction, verifyPickupAction } from "@/server/actions/pickup";

const POLL_MS = 8000;

type Detector = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type DetectorCtor = new (options: { formats: string[] }) => Detector;

/** Camera scanner using the browser's QR reader (Chrome/Android/Edge). Falls back to typing the code. */
function useQrScanner(onCode: (code: string) => void) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"off" | "on" | "unsupported" | "denied">("off");
  const stream = useRef<MediaStream | null>(null);

  const stop = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setState((s) => (s === "on" ? "off" : s));
  }, []);

  const start = useCallback(async () => {
    const Ctor = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
    if (!Ctor || !navigator.mediaDevices?.getUserMedia) { setState("unsupported"); return; }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
    } catch { setState("denied"); return; }
    if (!video.current) return;
    video.current.srcObject = stream.current;
    await video.current.play().catch(() => null);
    setState("on");
    const detector = new Ctor({ formats: ["qr_code"] });
    const loop = async () => {
      if (!stream.current || !video.current) return;
      const found = await detector.detect(video.current).catch(() => []);
      const code = found.map((f) => parsePickupCode(f.rawValue)).find(Boolean);
      if (code) { stop(); onCode(code); return; }
      window.setTimeout(loop, 250);
    };
    void loop();
  }, [onCode, stop]);

  useEffect(() => stop, [stop]);
  return { video, state, start, stop };
}

const RESULT_TEXT: Record<Exclude<PickupCheck["result"], "approved">, string> = {
  not_ready: "Ainda não está pronto",
  already_used: "Este pedido já foi retirado",
  cancelled: "Pedido cancelado",
  invalid: "Código não encontrado",
  error: "Não foi possível conferir",
};

/** Operation tab for pickup: orders in preparation, ready to pick up, and the code scanner with an animated result. */
export function PickupBoard({ restaurantId, restaurantName, initial, showPanelLink }: {
  restaurantId: string; restaurantName: string; initial: PickupBoardOrder[]; showPanelLink: boolean;
}) {
  const [orders, setOrders] = useState(initial);
  const [typed, setTyped] = useState("");
  const [check, setCheck] = useState<PickupCheck | null>(null);
  const [pending, startTransition] = useTransition();

  const refresh = useCallback(async () => {
    const next = await pickupBoardAction(restaurantId).catch(() => null);
    if (next) setOrders(next);
  }, [restaurantId]);

  useEffect(() => {
    const t = window.setInterval(() => { if (document.visibilityState === "visible") void refresh(); }, POLL_MS);
    return () => window.clearInterval(t);
  }, [refresh]);

  const verify = useCallback((code: string) => {
    startTransition(async () => {
      const res = await verifyPickupAction(restaurantId, code).catch(() => ({ result: "error", message: "Sem conexão." }) as PickupCheck);
      setCheck(res);
      setTyped("");
      void refresh();
    });
  }, [restaurantId, refresh]);

  const { video: cameraRef, state: cameraState, start: startCamera, stop: stopCamera } = useQrScanner(verify);
  const board = splitPickupBoard(orders);

  function submit(event: FormEvent) {
    event.preventDefault();
    const code = parsePickupCode(typed);
    if (!code) { setCheck({ result: "invalid" }); return; }
    verify(code);
  }

  return <div className="flex min-h-full flex-1 flex-col">
    <OpsHeader eyebrow="Retirada" restaurantName={restaurantName} connection="live" clock="" showPanelLink={showPanelLink} />
    <main className="mx-auto grid w-full max-w-container flex-1 gap-5 px-4 py-5 sm:px-5 lg:grid-cols-[360px_1fr]">
      <section aria-labelledby="scan-title" className="flex flex-col gap-4 self-start rounded-3xl border border-line bg-surface p-5 lg:sticky lg:top-20">
        <h2 id="scan-title" className="flex items-center gap-2 text-subheading"><ScanLine size={20} className="text-brand" aria-hidden /> Conferir retirada</h2>
        <div className="relative aspect-square overflow-hidden rounded-2xl bg-inverse">
          <video ref={cameraRef} muted playsInline className={cn("size-full object-cover", cameraState !== "on" && "hidden")} />
          {cameraState === "on" && <span aria-hidden className="pointer-events-none absolute inset-[18%] rounded-2xl border-4 border-white/80 shadow-[0_0_0_999px_rgba(0,0,0,0.35)]" />}
          {cameraState !== "on" && <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-white">
            {cameraState === "unsupported" ? <><CameraOff size={32} aria-hidden /><p className="text-body-sm">Este navegador não lê QR Code. Digite o código abaixo.</p></>
              : cameraState === "denied" ? <><CameraOff size={32} aria-hidden /><p className="text-body-sm">Sem acesso à câmera. Libere a câmera ou digite o código.</p></>
              : <><Camera size={32} aria-hidden /><Button variant="white" onClick={startCamera} className="mz-press">Abrir câmera</Button></>}
          </div>}
        </div>
        {cameraState === "on" && <Button variant="outline" onClick={stopCamera}>Fechar câmera</Button>}
        <form onSubmit={submit} className="flex gap-2">
          <label htmlFor="pickup-code" className="sr-only">Código de retirada</label>
          <input id="pickup-code" value={typed} onChange={(e) => setTyped(e.target.value.toUpperCase())} maxLength={12} autoComplete="off" placeholder="Código (ex.: AB2 CDE)"
            className="min-w-0 flex-1 rounded-xl border border-line bg-surface-muted px-3.5 font-mono text-lg font-bold tracking-widest outline-none focus:border-accent" />
          <Button type="submit" loading={pending} disabled={!typed.trim()}>Conferir</Button>
        </form>
      </section>

      <div className="grid content-start gap-5 md:grid-cols-2">
        {([["Em preparo", board.preparing, ChefHat], ["Prontos para retirada", board.ready, PackageCheck]] as const).map(([title, list, Icon]) => (
          <section key={title} aria-label={title} className="flex flex-col gap-3">
            <h2 className="flex items-center gap-2 px-1 text-heading"><Icon size={20} className="text-brand" aria-hidden />{title}
              <span className="ml-auto inline-flex min-w-7 justify-center rounded-full bg-inverse px-2 py-0.5 text-caption font-extrabold text-white">{list.length}</span></h2>
            {list.length === 0 ? <p className="rounded-3xl border border-dashed border-line-strong p-6 text-center text-body-sm text-ink-muted">Nada por aqui.</p>
              : <ul className="flex flex-col gap-2.5">{list.map((o, i) => <li key={o.id} className={cn("mz-enter rounded-2xl border bg-surface p-4", o.status === "READY" ? "border-success/40" : "border-line")} style={{ ["--i" as string]: i }}>
                <div className="flex items-baseline justify-between gap-2"><span className="text-title-md font-extrabold">#{o.number}</span><span className="text-body-sm font-bold">{o.customer}</span></div>
                <p className="mt-1 text-caption text-ink-muted">{ORDER_STATUS_LABEL[o.status]}</p>
                <p className="mt-2 text-body-sm text-ink-secondary">{o.items.map((it) => `${it.quantity}× ${it.name}`).join(" · ")}</p>
              </li>)}</ul>}
          </section>
        ))}
        {board.done.length > 0 && <section className="md:col-span-2"><h2 className="mb-2 px-1 text-body-sm font-bold text-ink-muted">Retirados há pouco</h2>
          <p className="flex flex-wrap gap-2">{board.done.map((o) => <span key={o.id} className="rounded-full bg-success-soft px-3 py-1 text-body-sm font-bold text-success">#{o.number} ✓</span>)}</p></section>}
      </div>
    </main>

    <ResponsiveSheet open={check !== null} onOpenChange={(open) => { if (!open) setCheck(null); }} size="sm"
      title={check?.result === "approved" ? "Retirada aprovada" : check ? RESULT_TEXT[check.result] : ""}>
      {check && <div role="status" className="flex flex-col items-center gap-3 py-4 text-center">
        <SuccessCheck size={96} tone={check.result === "approved" ? "success" : check.result === "not_ready" ? "neutral" : "danger"} className={check.result === "approved" || check.result === "not_ready" ? undefined : "mz-shake"} />
        {"number" in check && <p className="text-title-md font-extrabold">Pedido #{check.number}</p>}
        {check.result === "approved" && <><p className="text-body">Entregue para <strong>{check.customer}</strong>.</p>
          <ul className="text-body-sm text-ink-secondary">{check.items.map((it) => <li key={it.name}>{it.quantity}× {it.name}</li>)}</ul></>}
        {check.result === "not_ready" && <p className="text-body-sm text-ink-secondary">Status: {ORDER_STATUS_LABEL[check.status]}. Entregue só quando estiver pronto.</p>}
        {check.result === "invalid" && <p className="text-body-sm text-ink-secondary">Confira o código com o cliente. Ele aparece na tela do pedido dele.</p>}
        {check.result === "error" && <p className="text-body-sm text-ink-secondary">{check.message}</p>}
        <Button className="mt-2" onClick={() => setCheck(null)}>{check.result === "approved" ? "Próximo" : "Fechar"}</Button>
      </div>}
    </ResponsiveSheet>
  </div>;
}
