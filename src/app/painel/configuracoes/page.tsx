import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MANAGEMENT_ROLES } from "@/lib/roles";
import { AddressForm } from "@/components/settings/address-form";
import { DangerZone } from "@/components/settings/danger-zone";
import { HoursForm } from "@/components/settings/hours-form";
import { OperationForm } from "@/components/settings/operation-form";
import { PaymentsForm } from "@/components/settings/payments-form";
import { ProfileForm } from "@/components/settings/profile-form";
import { PageHeader } from "@/components/ui";
import type { PaymentMethodValue } from "@/lib/schemas/settings";
import { customerAppUrl } from "@/server/app-url";
import { requireMember } from "@/server/auth";
import { checkoutPaymentMode } from "@/server/queries/checkout-payment-mode";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { SettingsSaveProvider } from "@/components/settings/save-all";
import { getOpeningHours, getRestaurantSettings } from "@/server/queries/settings";

export const metadata: Metadata = { title: "Configurações" };

/** Configurações da loja (reference P5): perfil, endereço, operação, pagamentos, horários, zona de perigo. */
export default async function ConfiguracoesPage() {
  const { restaurantId, role } = await requireMember(MANAGEMENT_ROLES);
  const supabase = await createSupabaseServerClient();
  const [restaurant, hours, url, payMode, ent] = await Promise.all([
    getRestaurantSettings(restaurantId),
    getOpeningHours(restaurantId),
    customerAppUrl(),
    checkoutPaymentMode(restaurantId),
    supabase.rpc("restaurant_entitlements", { p_restaurant_id: restaurantId }),
  ]);
  const features = (ent.data as { features?: Record<string, { enabled?: boolean }> } | null)?.features ?? {};
  if (!restaurant) notFound();

  const addressLine = [
    [restaurant.address_street, restaurant.address_number].filter(Boolean).join(", "),
    [restaurant.address_neighborhood, [restaurant.address_city, restaurant.address_state].filter(Boolean).join("/")]
      .filter(Boolean)
      .join(" · "),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="flex flex-col gap-5.5">
      <PageHeader title="Configurações" description="Perfil, operação, pagamentos e horários da sua loja." />
      <SettingsSaveProvider>
        <nav aria-label="Seções" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {[["perfil", "Perfil"], ["operacao", "Pedidos"], ["pagamentos", "Pagamentos"], ["horarios", "Horários"], ["endereco", "Endereço"]].map(([id, label]) => (
            <a key={id} href={`#${id}-title`} className="mz-press shrink-0 rounded-full border border-line bg-surface px-3.5 py-1.5 text-body-sm font-bold text-ink-secondary hover-fine:bg-surface-muted">{label}</a>
          ))}
          <a href="/painel/configuracoes/impressao" className="mz-press shrink-0 rounded-full border border-brand-soft-border bg-brand-soft px-3.5 py-1.5 text-body-sm font-bold text-brand">Impressão →</a>
        </nav>
        <div className="grid items-start gap-4.5 xl:grid-cols-2">
          <ProfileForm restaurant={restaurant} menuHost={url.replace(/^https?:\/\//, "")} addressLine={addressLine} />
          <OperationForm restaurant={restaurant} automation={{ autoAccept: Boolean(features["orders.auto_accept"]?.enabled), autoPrint: Boolean(features["print.auto"]?.enabled) }} />
          <div className="flex min-w-0 flex-col gap-4.5">
            <PaymentsForm methods={restaurant.payment_methods as PaymentMethodValue[]} onlineReady={payMode.onlineAvailable} />
            <AddressForm restaurant={restaurant} />
          </div>
          <HoursForm hours={hours} />
          {role === "OWNER" && <DangerZone slug={restaurant.slug} name={restaurant.name} />}
        </div>
      </SettingsSaveProvider>
    </div>
  );
}
