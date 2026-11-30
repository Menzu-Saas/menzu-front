"use client";

import { useState, useTransition } from "react";
import { Bike, Car, Footprints, Pencil, Plus, Trash2 } from "lucide-react";
import { useRestaurantId } from "@/components/admin/current-restaurant";
import { Button, Input, notify, ResponsiveSheet, SegmentedControl, Switch } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatMoney, parseMoneyToCents } from "@/lib/money";
import { formatPhone, maskPhone } from "@/lib/phone";
import { removeCourierAction, saveCourierAction } from "@/server/actions/growth";

export type Courier = { id: string; name: string; phone: string; vehicle: "moto" | "bicicleta" | "carro" | "a_pe"; plate: string | null; fee_cents: number; is_active: boolean };
const VEHICLE = { moto: { label: "Moto", icon: Bike }, bicicleta: { label: "Bicicleta", icon: Bike }, carro: { label: "Carro", icon: Car }, a_pe: { label: "A pé", icon: Footprints } } as const;
const empty = { name: "", phone: "", vehicle: "moto" as Courier["vehicle"], plate: "", fee: "", isActive: true };

/** The restaurant's own couriers: name, phone, vehicle, fee per delivery, active or not. */
export function CouriersManager({ couriers, canEdit }: { couriers: Courier[]; canEdit: boolean }) {
  const rid = useRestaurantId();
  const [editing, setEditing] = useState<Courier | "new" | null>(null);
  const [form, setForm] = useState(empty);
  const [pending, startTransition] = useTransition();

  function open(c: Courier | "new") {
    setEditing(c);
    setForm(c === "new" ? empty : { name: c.name, phone: maskPhone(c.phone), vehicle: c.vehicle, plate: c.plate ?? "", fee: c.fee_cents ? (c.fee_cents / 100).toFixed(2).replace(".", ",") : "", isActive: c.is_active });
  }

  return <div className="flex flex-col gap-4">
    {canEdit && <Button className="self-start" onClick={() => open("new")}><Plus size={16} aria-hidden /> Entregador</Button>}
    {couriers.length === 0 ? <p className="rounded-3xl border border-dashed border-line p-10 text-center text-body-sm text-ink-muted">Nenhum entregador cadastrado.</p>
      : <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{couriers.map((c, i) => {
        const V = VEHICLE[c.vehicle];
        return <li key={c.id} className={cn("mz-enter flex items-center gap-3 rounded-2xl border border-line bg-surface p-4", !c.is_active && "opacity-60")} style={{ ["--i" as string]: i }}>
          <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand"><V.icon size={20} aria-hidden /></span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-bold">{c.name}{!c.is_active && <span className="ml-1.5 text-caption font-normal text-ink-muted">(inativo)</span>}</span>
            <span className="block text-caption text-ink-muted">{formatPhone(c.phone)} · {V.label}{c.plate ? ` ${c.plate}` : ""}{c.fee_cents ? ` · ${formatMoney(c.fee_cents)}/entrega` : ""}</span>
          </span>
          <a href={`https://wa.me/55${c.phone}`} target="_blank" rel="noreferrer" className="text-caption font-bold text-brand">WhatsApp</a>
          {canEdit && <button type="button" aria-label={`Editar ${c.name}`} onClick={() => open(c)} className="mz-press inline-flex size-9 items-center justify-center rounded-xl border border-line"><Pencil size={15} /></button>}
        </li>;
      })}</ul>}

    <ResponsiveSheet open={editing !== null} onOpenChange={(o) => { if (!o) setEditing(null); }} title={editing === "new" ? "Novo entregador" : "Editar entregador"} size="sm">
      <div className="flex flex-col gap-3">
        <Input placeholder="Nome" aria-label="Nome" value={form.name} maxLength={80} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <Input placeholder="(DDD) telefone" aria-label="Telefone" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: maskPhone(e.target.value) })} />
        <SegmentedControl aria-label="Veículo" block options={Object.entries(VEHICLE).map(([value, v]) => ({ value, label: v.label }))} value={form.vehicle} onChange={(v) => setForm({ ...form, vehicle: v as Courier["vehicle"] })} />
        <div className="grid grid-cols-2 gap-2">
          <Input placeholder="Placa (opcional)" aria-label="Placa" maxLength={10} value={form.plate} onChange={(e) => setForm({ ...form, plate: e.target.value.toUpperCase() })} />
          <Input placeholder="Taxa por entrega" aria-label="Taxa por entrega" inputMode="decimal" value={form.fee} onChange={(e) => setForm({ ...form, fee: e.target.value.replace(/[^\d.,]/g, "") })} />
        </div>
        <label className="flex items-center justify-between text-body-sm font-bold">Ativo<Switch checked={form.isActive} onCheckedChange={(v) => setForm({ ...form, isActive: v })} /></label>
        <div className="flex gap-2">
          {editing && editing !== "new" && <Button variant="outline" className="text-danger" disabled={pending} onClick={() => startTransition(async () => {
            const res = await removeCourierAction(rid, editing.id);
            if (!res.ok) notify.error(res.error); else { notify.success("Entregador removido."); setEditing(null); }
          })}><Trash2 size={15} aria-hidden /> Remover</Button>}
          <Button className="flex-1" loading={pending} onClick={() => startTransition(async () => {
            const res = await saveCourierAction(rid, editing && editing !== "new" ? editing.id : null, { name: form.name, phone: form.phone, vehicle: form.vehicle, plate: form.plate, feeCents: form.fee ? parseMoneyToCents(form.fee) : 0, isActive: form.isActive });
            if (!res.ok) notify.error(res.error); else { notify.success("Entregador salvo."); setEditing(null); }
          })}>Salvar</Button>
        </div>
      </div>
    </ResponsiveSheet>
  </div>;
}
