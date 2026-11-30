"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { Button, ResponsiveSheet, Textarea } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/money";
import type { PdvAddon, PdvLine } from "@/lib/pdv";
import type { PublicProduct } from "@/server/queries/public-menu";

/** Size and add-ons of one product before it goes to the counter cart (respects min/max of each group). */
export function ProductOptionsSheet({ product, onClose, onAdd }: {
  product: PublicProduct; onClose: () => void; onAdd: (line: Omit<PdvLine, "key">) => void;
}) {
  const variants = product.variants.filter((v) => v.available);
  const [variantId, setVariantId] = useState<string | null>(variants[0]?.id ?? null);
  const [picked, setPicked] = useState<Record<string, number>>({});
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState("");

  const base = variants.find((v) => v.id === variantId)?.priceCents ?? product.promoPriceCents ?? product.priceCents;
  const addons: PdvAddon[] = product.addonGroups.flatMap((g) => g.options.filter((o) => picked[o.id]).map((o) => ({ optionId: o.id, name: o.name, priceCents: o.priceCents, quantity: picked[o.id]! })));
  const unmet = product.addonGroups.find((g) => {
    const count = g.options.reduce((s, o) => s + (picked[o.id] ?? 0), 0);
    return count < Math.max(g.minSelect, g.required ? 1 : 0);
  });
  const total = (base + addons.reduce((s, a) => s + a.priceCents * a.quantity, 0)) * quantity;

  function toggle(groupId: string, optionId: string, max: number, delta: number) {
    const group = product.addonGroups.find((g) => g.id === groupId)!;
    setPicked((p) => {
      const count = group.options.reduce((s, o) => s + (p[o.id] ?? 0), 0);
      const current = p[optionId] ?? 0;
      const next = Math.max(0, Math.min(max, current + delta));
      if (delta > 0 && count >= group.maxSelect && group.maxSelect > 0) {
        if (group.maxSelect === 1) return { ...Object.fromEntries(Object.entries(p).filter(([k]) => !group.options.some((o) => o.id === k))), [optionId]: 1 };
        return p;
      }
      return { ...p, [optionId]: next };
    });
  }

  return <ResponsiveSheet open onOpenChange={(open) => { if (!open) onClose(); }} title={product.name} description={product.description ?? undefined} size="md">
    <div className="flex max-h-[60vh] flex-col gap-5 overflow-y-auto pr-1">
      {variants.length > 0 && <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-body-sm font-bold">Tamanho / opção</legend>
        <div className="grid grid-cols-2 gap-2">{variants.map((v) => (
          <button key={v.id} type="button" onClick={() => setVariantId(v.id)} aria-pressed={variantId === v.id}
            className={cn("mz-press flex items-center justify-between rounded-xl border px-3 py-2.5 text-body-sm", variantId === v.id ? "border-brand bg-brand-soft font-bold" : "border-line")}>
            {v.name}<span className="tabular-nums">{formatMoney(v.priceCents)}</span>
          </button>))}
        </div>
      </fieldset>}
      {product.addonGroups.map((g) => {
        const count = g.options.reduce((s, o) => s + (picked[o.id] ?? 0), 0);
        return <fieldset key={g.id} className="flex flex-col gap-2">
          <legend className="mb-1 flex w-full items-center justify-between text-body-sm font-bold">{g.name}
            <span className="text-caption font-normal text-ink-muted">{g.minSelect > 0 ? `mín. ${g.minSelect} · ` : ""}máx. {g.maxSelect} ({count})</span></legend>
          {g.options.filter((o) => o.available).map((o) => {
            const q = picked[o.id] ?? 0;
            return <div key={o.id} className={cn("flex items-center justify-between gap-3 rounded-xl border px-3 py-2", q ? "border-brand bg-brand-soft" : "border-line")}>
              <span className="text-body-sm">{o.name}{o.priceCents > 0 && <span className="text-ink-muted"> · +{formatMoney(o.priceCents)}</span>}</span>
              <span className="flex items-center gap-1.5">
                {q > 0 && <button type="button" aria-label={`Tirar ${o.name}`} onClick={() => toggle(g.id, o.id, o.maxQuantity, -1)} className="mz-press inline-flex size-8 items-center justify-center rounded-lg border border-line bg-surface"><Minus size={14} /></button>}
                {q > 0 && <span className="w-5 text-center font-bold tabular-nums">{q}</span>}
                <button type="button" aria-label={`Adicionar ${o.name}`} onClick={() => toggle(g.id, o.id, o.maxQuantity, 1)} className="mz-press inline-flex size-8 items-center justify-center rounded-lg bg-ink text-white"><Plus size={14} /></button>
              </span>
            </div>;
          })}
        </fieldset>;
      })}
      <label className="flex flex-col gap-1.5 text-body-sm font-bold">Observação do item
        <Textarea rows={2} maxLength={140} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ex.: sem cebola, ponto da carne" />
      </label>
    </div>
    <div className="mt-4 flex items-center gap-3 border-t border-line pt-4">
      <span className="flex items-center gap-1.5 rounded-xl border border-line p-1">
        <button type="button" aria-label="Diminuir" onClick={() => setQuantity((q) => Math.max(1, q - 1))} className="mz-press inline-flex size-8 items-center justify-center rounded-lg"><Minus size={16} /></button>
        <span className="w-6 text-center font-bold tabular-nums">{quantity}</span>
        <button type="button" aria-label="Aumentar" onClick={() => setQuantity((q) => Math.min(99, q + 1))} className="mz-press inline-flex size-8 items-center justify-center rounded-lg"><Plus size={16} /></button>
      </span>
      <Button className="flex-1" disabled={Boolean(unmet)} onClick={() => {
        onAdd({ productId: product.id, name: product.name, variantId, variantName: variants.find((v) => v.id === variantId)?.name ?? null, unitCents: base, quantity, addons, notes: notes.trim() });
        onClose();
      }}>{unmet ? `Escolha em ${unmet.name}` : `Adicionar · ${formatMoney(total)}`}</Button>
    </div>
  </ResponsiveSheet>;
}
