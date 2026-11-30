"use client";

import { useState, useTransition } from "react";
import { Printer } from "lucide-react";
import { useRestaurantId } from "@/components/admin/current-restaurant";
import { Receipt, receiptPrintCss } from "@/components/orders/receipt";
import { Button, Input, notify, SegmentedControl, Switch } from "@/components/ui";
import { cn } from "@/lib/cn";
import { HIGHLIGHT_TEXT, type PrintSettings } from "@/lib/print-settings";
import type { OrderDetail, RestaurantPrintInfo } from "@/server/orders/queries";
import { savePrintSettingsAction } from "@/server/actions/print";

const STEPS = [{ id: "printer", label: "1. Impressora" }, { id: "message", label: "2. Mensagem" }, { id: "receipt", label: "3. Comanda" }] as const;

function Row({ id, label, hint, checked, onChange }: { id: string; label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <label htmlFor={id} className="flex items-center justify-between gap-4 py-2.5">
    <span><span className="block text-body-sm font-bold">{label}</span>{hint && <span className="text-caption text-ink-muted">{hint}</span>}</span>
    <Switch id={id} checked={checked} onCheckedChange={onChange} />
  </label>;
}

/** Receipt settings in three steps, with a live receipt preview and a test print. */
export function PrintSettingsForm({ initial, sample, restaurant }: { initial: PrintSettings; sample: OrderDetail; restaurant: RestaurantPrintInfo }) {
  const rid = useRestaurantId();
  const [step, setStep] = useState<(typeof STEPS)[number]["id"]>("printer");
  const [s, setS] = useState(initial);
  const [saved, setSaved] = useState(JSON.stringify(initial));
  const [pending, startTransition] = useTransition();
  const dirty = JSON.stringify(s) !== saved;
  const set = <K extends keyof PrintSettings>(k: K, v: PrintSettings[K]) => setS((x) => ({ ...x, [k]: v }));

  return <div className="grid gap-5 lg:grid-cols-[220px_1fr_auto]">
    <style>{receiptPrintCss(s.paper)}</style>
    <nav aria-label="Etapas" className="flex gap-1 overflow-x-auto lg:flex-col">
      {STEPS.map((st) => <button key={st.id} type="button" onClick={() => setStep(st.id)} aria-current={step === st.id ? "step" : undefined}
        className={cn("mz-press shrink-0 rounded-2xl border px-4 py-3 text-left text-body-sm font-bold", step === st.id ? "border-brand bg-brand-soft text-brand" : "border-line bg-surface text-ink-secondary")}>{st.label}</button>)}
    </nav>

    <section className="flex min-w-0 flex-col gap-4 rounded-3xl border border-line bg-surface p-5 sm:p-6">
      {step === "printer" && <>
        <div><h2 className="text-subheading">Impressora</h2><p className="text-body-sm text-ink-muted">A impressão sai pelo navegador: escolha a impressora térmica na janela de impressão e marque-a como padrão.</p></div>
        <div className="flex flex-col gap-1.5"><span className="text-body-sm font-bold">Largura do papel</span>
          <SegmentedControl aria-label="Largura do papel" options={[{ value: "80", label: "80 mm (48 caracteres)" }, { value: "58", label: "58 mm (32 caracteres)" }]} value={s.paper} onChange={(v) => set("paper", v as "80" | "58")} />
        </div>
        <div className="flex items-center justify-between gap-3"><span className="text-body-sm font-bold">Número de vias</span>
          <span className="flex items-center gap-2">
            <button type="button" aria-label="Menos vias" onClick={() => set("copies", Math.max(1, s.copies - 1))} className="mz-press size-9 rounded-xl border border-line font-bold">−</button>
            <span className="w-6 text-center text-subheading tabular-nums">{s.copies}</span>
            <button type="button" aria-label="Mais vias" onClick={() => set("copies", Math.min(5, s.copies + 1))} className="mz-press size-9 rounded-xl border border-line font-bold">+</button>
          </span>
        </div>
        <Row id="pr-accents" label="Remover acentos" hint="Use se a impressora imprime acentos com símbolos estranhos." checked={s.removeAccents} onChange={(v) => set("removeAccents", v)} />
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface-muted p-4">
          <span><span className="block text-body-sm font-bold">Teste sua impressora</span><span className="text-caption text-ink-muted">Imprime a comanda de exemplo ao lado.</span></span>
          <Button variant="outline" onClick={() => window.print()}><Printer size={16} aria-hidden /> Testar</Button>
        </div>
      </>}
      {step === "message" && <>
        <div><h2 className="text-subheading">Mensagem da impressão</h2><p className="text-body-sm text-ink-muted">Texto no topo e no fim de toda comanda.</p></div>
        <label className="flex flex-col gap-1.5 text-body-sm font-bold">Cabeçalho
          <Input maxLength={40} value={s.header} placeholder="Ex.: Para entrega" onChange={(e) => set("header", e.target.value)} />
          <span className="self-end text-caption font-normal text-ink-muted">{s.header.length}/40</span>
        </label>
        <label className="flex flex-col gap-1.5 text-body-sm font-bold">Rodapé
          <Input maxLength={40} value={s.footer} placeholder="Ex.: Agradecemos o seu pedido" onChange={(e) => set("footer", e.target.value)} />
          <span className="self-end text-caption font-normal text-ink-muted">{s.footer.length}/40</span>
        </label>
      </>}
      {step === "receipt" && <>
        <div><h2 className="text-subheading">Comanda</h2><p className="text-body-sm text-ink-muted">O que aparece em cada comanda.</p></div>
        <div className="divide-y divide-line">
          <Row id="pr-table" label="Incluir mesa ou comanda nos pedidos de consumo no local" checked={s.showTable} onChange={(v) => set("showTable", v)} />
          <Row id="pr-group" label="Agrupar itens iguais e economizar papel" checked={s.groupItems} onChange={(v) => set("groupItems", v)} />
          <Row id="pr-addon" label="Mostrar o nome dos grupos de adicionais" checked={s.addonGroupNames} onChange={(v) => set("addonGroupNames", v)} />
        </div>
        <p className="pt-2 text-caption font-bold uppercase tracking-wider text-ink-muted">Aviso em destaque na comanda quando for</p>
        <div className="divide-y divide-line">
          {(["DELIVERY", "PICKUP", "DINE_IN"] as const).map((k) => <Row key={k} id={`pr-hl-${k}`} label={HIGHLIGHT_TEXT[k].charAt(0) + HIGHLIGHT_TEXT[k].slice(1).toLowerCase()} checked={s.highlight[k]} onChange={(v) => set("highlight", { ...s.highlight, [k]: v })} />)}
        </div>
      </>}
      <div className="mt-auto flex justify-end border-t border-line pt-4">
        <Button loading={pending} disabled={!dirty} onClick={() => startTransition(async () => {
          const res = await savePrintSettingsAction(rid, s);
          if (!res.ok) { notify.error(res.error); return; }
          setSaved(JSON.stringify(s)); notify.success("Impressão salva.");
        })}>Salvar alterações</Button>
      </div>
    </section>

    <aside aria-label="Prévia da comanda" className="flex flex-col items-center gap-2">
      <p className="text-caption font-bold uppercase tracking-wider text-ink-muted">Prévia</p>
      <div className="rounded-sm border border-line shadow-card"><Receipt order={sample} restaurant={restaurant} settings={s} /></div>
    </aside>
  </div>;
}
