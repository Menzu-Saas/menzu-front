"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Banknote, CreditCard, Plus, QrCode, Receipt, Search, Settings2, Trash2 } from "lucide-react";
import { useRestaurantId } from "@/components/admin/current-restaurant";
import { Button, Input, notify, ResponsiveSheet, SegmentedControl, Switch } from "@/components/ui";
import { SuccessCheck } from "@/components/ui/success-check";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/money";
import { ORDER_STATUS_LABEL } from "@/lib/order-status";
import { filterSpots, serviceFee, SPOT_LABEL, spotState, type SalonBoard as Board, type SalonSpot, type SpotState } from "@/lib/salon";
import { closeCheckAction, createTabsAction, deleteTabAction, salonBoardAction, saveServiceFeeAction, setCheckClosingAction } from "@/server/actions/salon";

const STATE_TONE: Record<SpotState, { dot: string; bar: string }> = {
  free: { dot: "bg-success", bar: "bg-success-soft text-success" },
  busy: { dot: "bg-brand", bar: "bg-brand-soft text-brand" },
  closing: { dot: "bg-warning", bar: "bg-warning-soft text-warning" },
};
const PAY = [{ value: "CASH", label: "Dinheiro", icon: Banknote }, { value: "CARD", label: "Cartão", icon: CreditCard }, { value: "PIX", label: "Pix", icon: QrCode }] as const;

/** Floor: tables and tabs with their bill. Staff open orders, mark "fechando conta" and close the bill. */
export function SalonBoard({ initial, canManage }: { initial: Board; canManage: boolean }) {
  const rid = useRestaurantId();
  const router = useRouter();
  const [board, setBoard] = useState(initial);
  const [view, setView] = useState<"tables" | "tabs">("tables");
  const [query, setQuery] = useState("");
  const [state, setState] = useState<SpotState | "all">("all");
  const [open, setOpen] = useState<SalonSpot | null>(null);
  const [settings, setSettings] = useState(false);
  const [paid, setPaid] = useState<"CASH" | "CARD" | "PIX">("CASH");
  const [withFee, setWithFee] = useState(true);
  const [closed, setClosed] = useState<{ label: string; total: number; fee: number } | null>(null);
  const [pending, startTransition] = useTransition();

  // Keep the floor fresh while it is on screen (other staff add orders too).
  useEffect(() => {
    const t = window.setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      const res = await salonBoardAction(rid).catch(() => null);
      if (res?.ok) setBoard(res.board);
    }, 10_000);
    return () => window.clearInterval(t);
  }, [rid]);

  const refresh = async () => { const res = await salonBoardAction(rid); if (res.ok) setBoard(res.board); };
  const spots = filterSpots(view === "tables" ? board.tables : board.tabs, query, state);
  const current = open ? [...board.tables, ...board.tabs].find((s) => s.id === open.id) ?? open : null;
  const sub = current?.check?.subtotal_cents ?? 0;
  const fee = serviceFee(sub, board.service_fee, withFee);
  const newOrderHref = (s: SalonSpot) => `/painel/salao/pedido?${view === "tables" ? "mesa" : "comanda"}=${s.id}`;

  return <div className="flex flex-col gap-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <SegmentedControl aria-label="Mesas ou comandas" options={[{ value: "tables", label: `Mesas (${board.tables.length})` }, { value: "tabs", label: `Comandas (${board.tabs.length})` }]} value={view} onChange={(v) => setView(v as "tables" | "tabs")} />
      <div className="flex flex-wrap items-center gap-3 text-caption text-ink-muted">
        {(Object.keys(SPOT_LABEL) as SpotState[]).map((s) => <span key={s} className="inline-flex items-center gap-1.5"><span className={cn("size-2 rounded-full", STATE_TONE[s].dot)} />{SPOT_LABEL[s]}</span>)}
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-line bg-surface px-3 sm:max-w-xs">
        <Search size={16} className="text-ink-muted" aria-hidden /><span className="sr-only">Buscar</span>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={view === "tables" ? "Mesa" : "Comanda"} className="min-h-10 min-w-0 flex-1 bg-transparent text-body-sm outline-none" />
      </label>
      <select aria-label="Filtrar por estado" value={state} onChange={(e) => setState(e.target.value as SpotState | "all")} className="min-h-10 rounded-xl border border-line bg-surface px-3 text-body-sm">
        <option value="all">Todos os estados</option>{(Object.keys(SPOT_LABEL) as SpotState[]).map((s) => <option key={s} value={s}>{SPOT_LABEL[s]}</option>)}
      </select>
      {canManage && <Button variant="outline" onClick={() => setSettings(true)} className="ml-auto"><Settings2 size={16} aria-hidden /> Configurar salão</Button>}
    </div>

    {spots.length === 0 ? <div className="rounded-3xl border border-dashed border-line p-10 text-center text-body-sm text-ink-muted">
      {view === "tables" ? <>Nenhuma mesa. Crie as mesas e os QR Codes em <Link className="font-bold text-brand" href="/painel/qrcodes">QR Codes</Link>.</> : "Nenhuma comanda. Crie comandas em Configurar salão."}
    </div> : <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {spots.map((s, i) => {
        const st = spotState(s);
        return <li key={s.id} className="mz-enter overflow-hidden rounded-2xl border border-line bg-surface" style={{ ["--i" as string]: Math.min(i, 12) }}>
          <button type="button" onClick={() => (s.check ? setOpen(s) : router.push(newOrderHref(s)))} className="mz-press flex w-full flex-col gap-1 p-3.5 text-left">
            <span className="flex items-center justify-between gap-2"><span className="text-subheading">{s.label}</span>{s.check && <Receipt size={16} className="text-ink-muted" aria-hidden />}</span>
            <span className="text-body-sm text-ink-muted">{s.check ? `${s.check.orders.length} pedido(s) · ${formatMoney(s.check.subtotal_cents)}` : "Toque para abrir um pedido"}</span>
          </button>
          <div className="flex items-center gap-1 px-3 pb-3">
            <Link href={newOrderHref(s)} className="mz-press inline-flex min-h-9 flex-1 items-center justify-center gap-1 rounded-xl border border-line text-body-sm font-bold"><Plus size={14} aria-hidden /> Pedido</Link>
          </div>
          <p className={cn("py-1.5 text-center text-caption font-bold", STATE_TONE[st].bar)}>{SPOT_LABEL[st]}</p>
        </li>;
      })}
    </ul>}

    {/* Bill */}
    <ResponsiveSheet open={current !== null} onOpenChange={(o) => { if (!o) setOpen(null); }} title={current ? `Conta · ${current.label}` : ""} size="md">
      {current?.check && <div className="flex flex-col gap-4">
        <ul className="flex max-h-[40vh] flex-col gap-2 overflow-y-auto">
          {current.check.orders.map((o) => <li key={o.id} className="rounded-xl border border-line p-3 text-body-sm">
            <div className="flex justify-between gap-2"><span className="font-bold">Pedido #{o.number} <span className="font-normal text-ink-muted">· {ORDER_STATUS_LABEL[o.status]}</span></span><span className="font-bold tabular-nums">{formatMoney(o.total_cents)}</span></div>
            <p className="text-caption text-ink-muted">{o.items.map((it) => `${it.quantity}× ${it.name}`).join(" · ")}</p>
          </li>)}
        </ul>
        <div className="flex flex-col gap-1.5 rounded-2xl bg-surface-muted p-3.5 text-body-sm">
          <div className="flex justify-between"><span>Subtotal</span><span className="tabular-nums">{formatMoney(sub)}</span></div>
          {board.service_fee.enabled && <label className="flex items-center justify-between gap-2"><span>Taxa de serviço ({board.service_fee.bps / 100}%)</span>
            <span className="flex items-center gap-2"><span className="tabular-nums">{formatMoney(fee)}</span><Switch aria-label="Cobrar taxa de serviço" checked={withFee} onCheckedChange={setWithFee} /></span></label>}
          <div className="flex justify-between border-t border-line pt-1.5 text-subheading"><span>Total</span><span className="tabular-nums">{formatMoney(sub + fee)}</span></div>
        </div>
        <div role="radiogroup" aria-label="Forma de pagamento" className="grid grid-cols-3 gap-1.5">
          {PAY.map(({ value, label, icon: Icon }) => <button key={value} type="button" role="radio" aria-checked={paid === value} onClick={() => setPaid(value)}
            className={cn("mz-press flex flex-col items-center gap-1 rounded-xl border py-2 text-caption font-bold", paid === value ? "border-brand bg-brand-soft" : "border-line text-ink-secondary")}><Icon size={16} aria-hidden />{label}</button>)}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" disabled={pending} onClick={() => startTransition(async () => {
            const res = await setCheckClosingAction(rid, current.check!.id, current.check!.status !== "closing");
            if (!res.ok) notify.error(res.error); else await refresh();
          })}>{current.check.status === "closing" ? "Voltar a aberta" : "Fechando conta"}</Button>
          <Button loading={pending} onClick={() => startTransition(async () => {
            const res = await closeCheckAction(rid, current.check!.id, paid, withFee);
            if (!res.ok) { notify.error(res.error); return; }
            setOpen(null); setClosed({ label: current.label, total: res.totalCents, fee: res.feeCents }); await refresh();
          })}>Fechar conta</Button>
        </div>
        <Link href={newOrderHref(current)} className="text-center text-body-sm font-bold text-brand">+ Adicionar pedido</Link>
      </div>}
    </ResponsiveSheet>

    <ResponsiveSheet open={closed !== null} onOpenChange={(o) => { if (!o) setClosed(null); }} title="Conta fechada" size="sm">
      {closed && <div role="status" className="flex flex-col items-center gap-3 py-4 text-center">
        <SuccessCheck size={84} />
        <p className="text-subheading">{closed.label}</p>
        <p className="text-3xl font-extrabold tabular-nums">{formatMoney(closed.total)}</p>
        {closed.fee > 0 && <p className="text-caption text-ink-muted">Inclui {formatMoney(closed.fee)} de taxa de serviço.</p>}
        <Button className="mt-2" onClick={() => setClosed(null)}>Ok</Button>
      </div>}
    </ResponsiveSheet>

    {canManage && <SalonSettings open={settings} onClose={() => setSettings(false)} board={board} onChanged={refresh} />}
  </div>;
}

function SalonSettings({ open, onClose, board, onChanged }: { open: boolean; onClose: () => void; board: Board; onChanged: () => Promise<void> }) {
  const rid = useRestaurantId();
  const [enabled, setEnabled] = useState(board.service_fee.enabled);
  const [percent, setPercent] = useState(board.service_fee.bps / 100);
  const [count, setCount] = useState("10");
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, success: string) => startTransition(async () => {
    const res = await fn();
    if (!res.ok) notify.error(res.error ?? "Não foi possível salvar."); else { notify.success(success); await onChanged(); }
  });

  return <ResponsiveSheet open={open} onOpenChange={(o) => { if (!o) onClose(); }} title="Configurar salão" size="md">
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <h3 className="text-subheading">Taxa de serviço</h3>
        <label className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-line p-3.5 text-body-sm">
          <span><span className="block font-bold">Cobrar taxa de serviço em mesas e comandas</span><span className="text-caption text-ink-muted">Aplicada no fechamento da conta. Pode ser tirada na hora.</span></span>
          <Switch checked={enabled} onCheckedChange={setEnabled} aria-label="Cobrar taxa de serviço" />
        </label>
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Diminuir taxa" onClick={() => setPercent((p) => Math.max(0, p - 1))} className="mz-press size-10 rounded-xl border border-line font-bold">−</button>
          <span className="w-16 text-center text-2xl font-extrabold tabular-nums">{percent}%</span>
          <button type="button" aria-label="Aumentar taxa" onClick={() => setPercent((p) => Math.min(20, p + 1))} className="mz-press size-10 rounded-xl border border-line font-bold">+</button>
          <Button className="ml-auto" loading={pending} onClick={() => run(() => saveServiceFeeAction(rid, enabled, percent), "Taxa de serviço salva.")}>Salvar</Button>
        </div>
        <p className="text-caption text-ink-muted">Máximo de 20%, conforme a Lei 13.419/17.</p>
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="text-subheading">Comandas</h3>
        <p className="text-caption text-ink-muted">Comandas separam os pedidos por cliente, sem precisar de mesa. Numeradas em sequência.</p>
        <div className="flex items-center gap-2">
          <Input inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value.replace(/\D/g, "").slice(0, 3))} aria-label="Quantas comandas criar" wrapperClassName="w-24" />
          <Button variant="outline" loading={pending} onClick={() => run(() => createTabsAction(rid, Number(count)), "Comandas criadas.")}><Plus size={16} aria-hidden /> Criar comandas</Button>
        </div>
        {board.tabs.length > 0 && <ul className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
          {board.tabs.map((t) => <li key={t.id} className="inline-flex items-center gap-1 rounded-full border border-line py-1 pr-1 pl-3 text-body-sm">
            {t.number}
            <button type="button" aria-label={`Excluir comanda ${t.number}`} disabled={Boolean(t.check) || pending} onClick={() => run(() => deleteTabAction(rid, t.id), `Comanda ${t.number} excluída.`)} className="inline-flex size-6 items-center justify-center rounded-full text-ink-muted hover-fine:bg-surface-muted disabled:opacity-40"><Trash2 size={12} /></button>
          </li>)}
        </ul>}
      </section>

      <section className="flex flex-col gap-1.5">
        <h3 className="text-subheading">Mesas e garçons</h3>
        <p className="text-caption text-ink-muted">As mesas e seus QR Codes ficam em <Link className="font-bold text-brand" href="/painel/qrcodes">QR Codes</Link>. Garçons entram com o papel Atendente em <Link className="font-bold text-brand" href="/painel/equipe">Equipe</Link> e usam esta tela no celular.</p>
      </section>
    </div>
  </ResponsiveSheet>;
}
