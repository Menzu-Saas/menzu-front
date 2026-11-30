"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { Bike, Clock, DollarSign, Printer, ShoppingBag, Utensils, Zap } from "lucide-react";
import { FormField, Input, notify, SegmentedControl, Switch } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatMoney, parseMoneyToCents } from "@/lib/money";
import { onlyDigits } from "@/lib/phone";
import type { RestaurantStatus } from "@/lib/types";
import { setStatusAction, updateOperationAction } from "@/server/actions/settings";
import type { RestaurantSettings } from "@/server/queries/settings";
import { centsToInput, SettingsSection, SwitchRow } from "./shared";
import { useSectionSave } from "./save-all";
import { useRestaurantId } from "@/components/admin/current-restaurant";
import { safely } from "@/components/admin/safely";

const STATUS_OPTIONS: { value: RestaurantStatus; label: string }[] = [
  { value: "OPEN", label: "Aberta" },
  { value: "PAUSED", label: "Pausada" },
  { value: "CLOSED", label: "Fechada" },
];

const STATUS_HINT: Record<RestaurantStatus, string> = {
  OPEN: "Recebendo pedidos dentro dos horários de funcionamento.",
  PAUSED: "Cardápio visível, mas sem novos pedidos por enquanto.",
  CLOSED: "Loja fechada: o cardápio não aceita pedidos.",
};

const TYPES = [
  { key: "accepts_delivery", label: "Entrega", hint: "Taxa por bairro em Entrega", icon: Bike },
  { key: "accepts_pickup", label: "Retirada", hint: "O cliente busca no balcão", icon: ShoppingBag },
  { key: "accepts_dine_in", label: "Na mesa", hint: "Pedido pelo QR Code da mesa", icon: Utensils },
  { key: "accepts_scheduling", label: "Agendar", hint: "Pedido para mais tarde", icon: Clock },
] as const;

const PREP_PRESETS = [15, 20, 30, 45, 60];

export function OperationForm({ restaurant, automation }: {
  restaurant: RestaurantSettings;
  /** Plan allows the Premium automations. */
  automation: { autoAccept: boolean; autoPrint: boolean };
}) {
  const rid = useRestaurantId();
  const router = useRouter();
  const initial = {
    min_order: centsToInput(restaurant.min_order_cents),
    avg_prep: String(restaurant.avg_prep_minutes),
    delivery_fee: centsToInput(restaurant.default_delivery_fee_cents),
    accepts_delivery: restaurant.accepts_delivery,
    accepts_pickup: restaurant.accepts_pickup,
    accepts_dine_in: restaurant.accepts_dine_in,
    accepts_scheduling: restaurant.accepts_scheduling,
    auto_accept_orders: restaurant.auto_accept_orders,
    auto_print_orders: restaurant.auto_print_orders,
  };
  const [form, setForm] = useState(initial);
  const [status, setOptimisticStatus] = useOptimistic(restaurant.status);
  const [statusPending, startStatus] = useTransition();
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const { errors, clear, submit } = useSectionSave("operacao", "Pedidos", {
    dirty,
    run: () => updateOperationAction(rid, {
      min_order_cents: parseMoneyToCents(form.min_order),
      avg_prep_minutes: form.avg_prep.trim() === "" ? Number.NaN : Number(form.avg_prep),
      default_delivery_fee_cents: parseMoneyToCents(form.delivery_fee),
      accepts_delivery: form.accepts_delivery,
      accepts_pickup: form.accepts_pickup,
      accepts_dine_in: form.accepts_dine_in,
      accepts_scheduling: form.accepts_scheduling,
      auto_accept_orders: form.auto_accept_orders,
      auto_print_orders: form.auto_print_orders,
    }),
  });

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K], errorKey: string = key) {
    setForm((f) => ({ ...f, [key]: value }));
    clear(errorKey);
  }

  function changeStatus(next: RestaurantStatus) {
    startStatus(safely(async () => {
      setOptimisticStatus(next);
      const result = await setStatusAction(rid, next);
      if (result.ok) {
        notify.success(`Loja ${STATUS_OPTIONS.find((o) => o.value === next)?.label.toLowerCase()}.`);
        router.refresh();
      } else notify.error(result.error ?? "Não foi possível mudar o status.");
    }));
  }

  const prep = Number(form.avg_prep) || 0;
  const customPrep = !PREP_PRESETS.includes(prep);

  return (
    <SettingsSection id="operacao" title="Pedidos" description="Como a loja recebe pedidos, quanto tempo leva e quanto cobra.">
      <div className={cn("flex flex-col gap-2", statusPending && "opacity-80")}>
        <p className="text-body-sm font-bold text-ink">Status da loja</p>
        <SegmentedControl aria-label="Status da loja" block options={STATUS_OPTIONS} value={status} onChange={changeStatus} />
        <p className="text-caption text-ink-muted">{STATUS_HINT[status]}</p>
      </div>

      <form noValidate onSubmit={submit} className="flex flex-col gap-6 border-t border-line pt-5">
        <fieldset className="flex flex-col gap-2.5">
          <legend className="mb-2 text-body-sm font-bold text-ink">Tipos de pedido</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {TYPES.map(({ key, label, hint, icon: Icon }) => {
              const on = form[key];
              return (
                <button key={key} type="button" role="switch" aria-checked={on} title={hint}
                  onClick={() => set(key, !on, key === "accepts_scheduling" ? key : "accepts_delivery")}
                  className={cn(
                    "mz-press flex flex-col items-start gap-2 rounded-2xl border p-3 text-left transition-[background-color,border-color,color] duration-150",
                    on ? "border-brand bg-brand-soft text-ink" : "border-line bg-surface text-ink-muted hover-fine:bg-surface-muted",
                  )}>
                  <span className={cn("inline-flex size-8 items-center justify-center rounded-xl", on ? "bg-brand text-white" : "bg-surface-muted")}><Icon size={16} aria-hidden /></span>
                  <span className="text-body-sm font-bold">{label}</span>
                  <span className="text-caption leading-snug">{hint}</span>
                </button>
              );
            })}
          </div>
          {errors.accepts_delivery && <p role="alert" className="mz-shake text-caption font-semibold text-danger">{errors.accepts_delivery}</p>}
        </fieldset>

        <fieldset className="flex flex-col gap-2.5">
          <legend className="mb-1 text-body-sm font-bold text-ink">Tempo médio de preparo</legend>
          <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Tempo médio de preparo">
            {PREP_PRESETS.map((m) => (
              <button key={m} type="button" role="radio" aria-checked={prep === m} onClick={() => set("avg_prep", String(m), "avg_prep_minutes")}
                className={cn("mz-press min-h-10 rounded-full border px-4 text-body-sm font-bold transition-colors duration-150",
                  prep === m ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink-secondary hover-fine:bg-surface-muted")}>
                {m} min
              </button>
            ))}
            <label className={cn("flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-body-sm", customPrep ? "border-ink" : "border-line")}>
              <span className="sr-only">Outro tempo em minutos</span>
              <input inputMode="numeric" placeholder="Outro" value={customPrep ? form.avg_prep : ""} aria-invalid={Boolean(errors.avg_prep_minutes) || undefined}
                onChange={(e) => set("avg_prep", onlyDigits(e.target.value).slice(0, 3), "avg_prep_minutes")}
                className="w-14 bg-transparent font-bold outline-none placeholder:font-normal" />
              <span className="text-ink-muted">min</span>
            </label>
          </div>
          <p className="text-caption text-ink-muted">{prep >= 5 ? `O cliente vê “pronto em cerca de ${prep} min”.` : "Escolha quanto tempo um pedido costuma levar."}</p>
          {errors.avg_prep_minutes && <p role="alert" className="mz-shake text-caption font-semibold text-danger">{errors.avg_prep_minutes}</p>}
        </fieldset>

        <div className="grid gap-4.5 sm:grid-cols-2">
          <FormField label="Pedido mínimo" htmlFor="op-min" error={errors.min_order_cents}
            hint={parseMoneyToCents(form.min_order) > 0 ? `Pedidos abaixo de ${formatMoney(parseMoneyToCents(form.min_order))} não são aceitos.` : "Sem valor mínimo."}>
            <Input inputMode="decimal" placeholder="0,00" leftIcon={DollarSign} value={form.min_order}
              onChange={(e) => set("min_order", e.target.value.replace(/[^\d.,]/g, ""), "min_order_cents")}
              onBlur={() => set("min_order", centsToInput(parseMoneyToCents(form.min_order)), "min_order_cents")} />
          </FormField>
          {form.accepts_delivery && <FormField label="Taxa de entrega padrão" htmlFor="op-fee" error={errors.default_delivery_fee_cents}
            hint={<>Usada quando o endereço não está em nenhuma <Link className="font-bold text-brand underline" href="/painel/entrega">área de entrega</Link>.</>}>
            <Input inputMode="decimal" placeholder="0,00" leftIcon={DollarSign} value={form.delivery_fee}
              onChange={(e) => set("delivery_fee", e.target.value.replace(/[^\d.,]/g, ""), "default_delivery_fee_cents")}
              onBlur={() => set("delivery_fee", centsToInput(parseMoneyToCents(form.delivery_fee)), "default_delivery_fee_cents")} />
          </FormField>}
        </div>

        <fieldset className="flex flex-col gap-3 rounded-2xl bg-surface-muted p-4">
          <legend className="sr-only">Automação</legend>
          <p className="flex items-center justify-between gap-2 text-body-sm font-bold text-ink">
            Automação
            {!(automation.autoAccept && automation.autoPrint) && <Link href="/painel/plano" className="rounded-full bg-brand-soft px-2.5 py-0.5 text-caption font-bold text-brand">Premium</Link>}
          </p>
          <SwitchRow id="op-auto-accept" label="Aceite automático" hint="Pedidos novos entram direto em preparo; os online, depois do pagamento."
            icon={<span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-surface text-ink-secondary"><Zap size={18} aria-hidden /></span>}
            control={<Switch id="op-auto-accept" disabled={!automation.autoAccept} checked={form.auto_accept_orders && automation.autoAccept} onCheckedChange={(v) => set("auto_accept_orders", v)} />} />
          {errors.auto_accept_orders && <p role="alert" className="text-caption font-semibold text-danger">{errors.auto_accept_orders}</p>}
          <SwitchRow id="op-auto-print" label="Impressão automática" hint="Abre a comanda para imprimir assim que o pedido é aceito (com a tela de pedidos aberta)."
            icon={<span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-surface text-ink-secondary"><Printer size={18} aria-hidden /></span>}
            control={<Switch id="op-auto-print" disabled={!automation.autoPrint} checked={form.auto_print_orders && automation.autoPrint} onCheckedChange={(v) => set("auto_print_orders", v)} />} />
          {errors.auto_print_orders && <p role="alert" className="text-caption font-semibold text-danger">{errors.auto_print_orders}</p>}
        </fieldset>
      </form>
    </SettingsSection>
  );
}
