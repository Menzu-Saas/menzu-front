"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRestaurantId } from "@/components/admin/current-restaurant";
import { safely } from "@/components/admin/safely";
import { SuccessCheck } from "@/components/ui/success-check";
import { Button, FormField, Input, Textarea } from "@/components/ui";
import type { FieldErrors } from "@/lib/schemas/auth";
import { maskPhone } from "@/lib/phone";
import { requestCustomPlanAction } from "@/server/actions/custom-plan";

/** Details for a custom plan; the Menzu team calls back. */
export function CustomPlanForm() {
  const rid = useRestaurantId();
  const [form, setForm] = useState({ units: "1", ordersPerMonth: "", phone: "", message: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [sent, setSent] = useState(false);
  const [pending, startTransition] = useTransition();
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  function submit(event: FormEvent) {
    event.preventDefault();
    setErrors({});
    startTransition(safely(async () => {
      const res = await requestCustomPlanAction(rid, form);
      if (res.ok) { setSent(true); return; }
      setErrors({ ...(res.fieldErrors ?? {}), ...(res.error ? { _form: res.error } : {}) });
    }));
  }

  if (sent) {
    return <div role="status" className="flex flex-col items-center gap-3 py-10 text-center">
      <SuccessCheck />
      <h2 className="text-subheading">Pedido enviado</h2>
      <p className="max-w-sm text-body-sm text-ink-muted">Nossa equipe vai entrar em contato pelo telefone informado em até 2 dias úteis.</p>
    </div>;
  }

  return <form noValidate onSubmit={submit} className="grid gap-4" aria-label="Pedir plano sob medida">
    <div>
      <h2 className="text-subheading">Conte sobre a operação</h2>
      <p className="text-body-sm text-ink-muted">Leva um minuto. Não é uma assinatura: é só para conversarmos.</p>
    </div>
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField label="Unidades" htmlFor="cp-units" error={errors.units} required>
        <Input type="number" inputMode="numeric" min={1} max={500} value={form.units} disabled={pending} onChange={(e) => set("units")(e.target.value)} />
      </FormField>
      <FormField label="Pedidos por mês (média)" htmlFor="cp-orders" error={errors.ordersPerMonth} required>
        <Input type="number" inputMode="numeric" min={0} placeholder="Ex.: 3000" value={form.ordersPerMonth} disabled={pending} onChange={(e) => set("ordersPerMonth")(e.target.value)} />
      </FormField>
    </div>
    <FormField label="Telefone ou WhatsApp" htmlFor="cp-phone" error={errors.phone} required>
      <Input inputMode="tel" autoComplete="tel" placeholder="(81) 99999-9999" value={form.phone} disabled={pending} onChange={(e) => set("phone")(maskPhone(e.target.value))} />
    </FormField>
    <FormField label="O que você precisa?" htmlFor="cp-message" error={errors.message}>
      <Textarea rows={4} maxLength={1000} placeholder="Ex.: 3 lojas, 600 produtos, 20 pessoas na equipe." value={form.message} disabled={pending} onChange={(e) => set("message")(e.target.value)} />
    </FormField>
    {errors._form && <p role="alert" className="mz-shake text-caption font-semibold text-danger">{errors._form}</p>}
    <Button type="submit" size="lg" loading={pending}>Pedir contato</Button>
  </form>;
}
