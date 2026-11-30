import Link from "next/link";
import { ArrowUpRight, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { CancelPlanButton } from "@/components/plan/cancel-plan-button";
import { PlanCard } from "@/components/plan/plan-card";
import { formatMoney } from "@/lib/money";
import { buildPlanCatalog, upgradeGains, usageRows, type PlanFeatureRow, type PlanRow } from "@/lib/plan-catalog";
import { cn } from "@/lib/cn";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireMember } from "@/server/auth";
import { menzuAsaasClient, openInvoiceUrl } from "@/server/payments/asaas-subscription";
import { asaasStore } from "@/server/payments/asaas-store";

export const metadata = { title: "Plano" };
export const dynamic = "force-dynamic";

type Entitlements = {
  effective_status?: string;
  plan?: { slug: string; name: string } | null;
  trial_ends_at?: string | null;
  current_period_end?: string | null;
  features?: Record<string, { enabled?: boolean; limit?: number | null }>;
  usage?: Record<string, number>;
};

const date = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : null;

function statusLine(e: Entitlements): string {
  switch (e.effective_status) {
    case "trialing": return `Período de teste${date(e.trial_ends_at) ? " até " + date(e.trial_ends_at) : ""}. Nada é cobrado sem você assinar.`;
    case "active": return date(e.current_period_end) ? `Ativo, renova em ${date(e.current_period_end)}.` : "Ativo.";
    case "past_due": return "Pagamento pendente. Os recursos continuam liberados durante a carência.";
    case "suspended": return "Suspenso por falta de pagamento. Assine um plano para reativar.";
    case "cancelled": return `Cancelado. Os recursos seguem até ${date(e.current_period_end) ?? "o fim do período pago"}.`;
    case "expired": return "Expirado. Escolha um plano para voltar a vender.";
    default: return "Sem plano.";
  }
}

/**
 * First approved plan payment, only to pick the text of the cancel dialog (the database decides the refund again).
 * Never breaks the page: without the server key (local) or on a failure, it is simply unknown.
 */
async function firstPaidAt(restaurantId: string): Promise<string | null> {
  try {
    const { data } = await asaasStore().from("subscription_payments").select("paid_at").eq("restaurant_id", restaurantId)
      .eq("provider", "asaas").eq("status", "approved").order("paid_at", { ascending: true }).limit(1).maybeSingle();
    return data?.paid_at ?? null;
  } catch {
    return null;
  }
}

/** Monthly plan: current plan with usage, what the next plan adds, the plans and a custom plan. OWNER only. */
export default async function PlanPage() {
  const { restaurantId } = await requireMember(["OWNER"]);
  const supabase = await createSupabaseServerClient();
  const [ent, plans, features, sub, firstPaid] = await Promise.all([
    supabase.rpc("restaurant_entitlements", { p_restaurant_id: restaurantId }),
    supabase.from("plans").select("id,slug,name,description,price_monthly_cents,sort_order").eq("is_active", true).eq("is_public", true).order("sort_order"),
    supabase.from("plan_features").select("plan_id,feature_key,enabled,limit_value").eq("enabled", true),
    supabase.from("restaurant_subscriptions").select("pending_plan_id,pending_provider_subscription_id,provider,status,cancel_at_period_end,current_period_end").eq("restaurant_id", restaurantId).maybeSingle(),
    firstPaidAt(restaurantId),
  ]);
  const e = (ent.data ?? {}) as Entitlements;
  const catalog = buildPlanCatalog((plans.data ?? []) as PlanRow[], (features.data ?? []) as PlanFeatureRow[]);
  const pendingPlan = catalog.find((p) => p.id === sub.data?.pending_plan_id);
  const client = menzuAsaasClient();
  const pendingInvoice = client && sub.data?.pending_provider_subscription_id
    ? await openInvoiceUrl(client, sub.data.pending_provider_subscription_id).catch(() => null) : null;

  const paidPlan = sub.data?.provider === "asaas" && (sub.data.status === "active" || sub.data.status === "past_due");
  const paidAt = firstPaid ? new Date(firstPaid).getTime() : null;
  // eslint-disable-next-line react-hooks/purity -- server component, rendered per request
  const refundable = paidAt !== null && Date.now() - paidAt < 7 * 24 * 60 * 60 * 1000;

  const currentIndex = catalog.findIndex((p) => p.slug === e.plan?.slug);
  const current = currentIndex >= 0 ? catalog[currentIndex]! : null;
  const subscribed = paidPlan || e.effective_status === "cancelled";
  const next = current ? catalog[currentIndex + 1] ?? null : null;
  const gains = current && next ? upgradeGains(current, next).slice(0, 4) : [];
  const usage = usageRows(e.features, e.usage);

  return <div className="flex flex-col gap-8">
    <PageHeader title="Plano" description="Sua mensalidade, o que você usa e o que cada plano libera." />

    <section aria-labelledby="plano-atual" className="mz-enter grid gap-4 rounded-3xl border border-line bg-surface p-6 lg:grid-cols-[1.2fr_1fr] lg:gap-8">
      <div className="flex flex-col gap-4">
        <div>
          <p className="text-body-sm text-ink-muted">Plano atual</p>
          <h2 id="plano-atual" className="mt-1 text-3xl font-extrabold tracking-tight">{e.plan?.name ?? "Sem plano"}{subscribed ? "" : e.effective_status === "trialing" ? " · teste grátis" : ""}</h2>
          <p role="status" className="mt-1 text-body-sm text-ink-muted">{statusLine(e)}</p>
        </div>
        {usage.length > 0 && <ul className="grid gap-3 sm:grid-cols-2" aria-label="Uso do plano">
          {usage.map((u) => <li key={u.key} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-2 text-body-sm">
              <span className="text-ink-secondary">{u.label}</span>
              <span className={cn("font-bold tabular-nums", u.near ? "text-brand" : "text-ink")}>{u.used}{u.limit === null ? "" : ` / ${u.limit}`}{u.limit === null && <span className="font-normal text-ink-muted"> · ilimitado</span>}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-muted" aria-hidden>
              <div className={cn("h-full origin-left rounded-full transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)]", u.near ? "bg-brand" : "bg-ink")} style={{ transform: `scaleX(${u.limit === null ? 0.06 : Math.max(0.03, u.ratio)})` }} />
            </div>
          </li>)}
        </ul>}
        {pendingPlan && <div className="rounded-2xl border border-brand-soft-border bg-brand-soft p-4">
          <p className="font-bold">Aguardando o pagamento do plano {pendingPlan.name}.</p>
          <p className="text-body-sm text-ink-secondary">O plano é liberado assim que o pagamento for confirmado.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {pendingInvoice && <a href={pendingInvoice} rel="noreferrer noopener" className="mz-press inline-flex min-h-11 items-center rounded-xl bg-brand px-4 font-bold text-white">Pagar {formatMoney(pendingPlan.priceCents)} no Asaas</a>}
            {!paidPlan && <CancelPlanButton planName={pendingPlan.name} refundable={false} periodEnd={null} pendingOnly />}
          </div>
        </div>}
        {paidPlan && <div className="flex flex-col gap-2 border-t border-line pt-4">
          <CancelPlanButton planName={e.plan?.name ?? "atual"} refundable={refundable} periodEnd={sub.data?.current_period_end ?? null} />
          <p className="text-caption text-ink-muted">Reembolso integral se cancelar em até 7 dias do primeiro pagamento. Depois disso, o plano segue até o fim do período pago, sem novas cobranças.</p>
        </div>}
      </div>

      {next && gains.length > 0 ? <aside className="flex flex-col gap-3 rounded-2xl bg-surface-muted p-5" aria-label={`O que melhora no ${next.name}`}>
        <p className="inline-flex items-center gap-2 text-body-sm font-bold text-brand"><Sparkles size={16} aria-hidden /> Dá para ir além com o {next.name}</p>
        <ul className="flex flex-col gap-1.5 text-body-sm text-ink-secondary">{gains.map((g) => <li key={g}>• {g}</li>)}</ul>
        <Link href={`/painel/plano/assinar/${next.slug}`} className="mz-press mt-auto inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-ink px-4 font-bold text-white hover-fine:bg-inverse-hover">
          Mudar para o {next.name} por {formatMoney(next.priceCents)}/mês <ArrowUpRight size={16} aria-hidden />
        </Link>
      </aside> : <aside className="flex flex-col justify-center gap-2 rounded-2xl bg-surface-muted p-5">
        <p className="font-bold">Operação grande ou com várias unidades?</p>
        <p className="text-body-sm text-ink-secondary">Montamos um plano sob medida, com limites e condições do seu tamanho.</p>
        <Link href="/painel/plano/sob-medida" className="mt-1 inline-flex items-center gap-1 font-bold text-brand">Falar sobre um plano sob medida <ArrowUpRight size={16} aria-hidden /></Link>
      </aside>}
    </section>

    <section aria-labelledby="planos" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="planos" className="text-3xl font-extrabold tracking-tight sm:text-4xl">Planos simples.<br className="sm:hidden" /> <span className="text-ink-muted">Sem taxa escondida.</span></h2>
          <p className="mt-1 text-body-sm text-ink-muted">Pague por mês, cancele quando quiser. Reembolso integral em até 7 dias.</p>
        </div>
        <Link href="/painel/plano/sob-medida" className="mz-press inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-body-sm font-bold hover-fine:bg-surface-muted">
          Plano sob medida <ArrowUpRight size={16} aria-hidden />
        </Link>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {catalog.map((plan, i) => <div key={plan.id} className="mz-enter" style={{ ["--i" as string]: i + 1 }}>
          <PlanCard plan={plan} featured={plan.slug === "pro"}
            current={subscribed && plan.slug === e.plan?.slug}
            disabled={Boolean(pendingPlan)} />
        </div>)}
      </div>
      <p className="text-caption text-ink-muted">
        Precisa de mais produtos, mais equipe ou várias unidades? <Link className="font-bold text-brand underline" href="/painel/plano/sob-medida">Peça um plano sob medida</Link>.
        A mensalidade é cobrada pelo Asaas; você paga por Pix, boleto ou cartão na página segura deles.
      </p>
    </section>
  </div>;
}
