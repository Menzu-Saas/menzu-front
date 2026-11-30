import Link from "next/link";
import { ArrowUpRight, CalendarClock } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { CancelPlanButton } from "@/components/plan/cancel-plan-button";
import { PlanOffer } from "@/components/plan/plan-offer";
import { trialDaysLeft } from "@/components/plan/trial-banner";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/money";
import type { BillingCycle } from "@/lib/plan-offer";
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
  billing_cycle?: string | null;
};

const date = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : null;

const STATUS_LABEL: Record<string, string> = {
  trialing: "Teste grátis", active: "Ativo", past_due: "Pagamento pendente", suspended: "Suspenso", cancelled: "Cancelado", expired: "Expirado",
};
const STATUS_TONE: Record<string, string> = {
  trialing: "bg-brand-soft text-brand", active: "bg-success-soft text-success", past_due: "bg-warning-soft text-warning",
  suspended: "bg-danger-soft text-danger", cancelled: "bg-surface-muted text-ink-secondary", expired: "bg-danger-soft text-danger",
};
const TRIAL_DAYS = 14;

function statusLine(e: Entitlements): string {
  const cycle = e.billing_cycle === "yearly" ? "anual" : "mensal";
  switch (e.effective_status) {
    case "active": return date(e.current_period_end) ? `Cobrança ${cycle}, renova em ${date(e.current_period_end)}.` : `Cobrança ${cycle}.`;
    case "past_due": return "Pagamento pendente. Os recursos continuam liberados durante a carência.";
    case "suspended": return "Suspenso por falta de pagamento. Assine para reativar.";
    case "cancelled": return `Cancelado. Os recursos seguem até ${date(e.current_period_end) ?? "o fim do período pago"}.`;
    case "expired": return "Expirado. Assine para voltar a vender.";
    default: return "Sem plano ativo.";
  }
}

/** First approved plan payment (only to word the cancel dialog). Never breaks the page. */
async function firstPaidAt(restaurantId: string): Promise<string | null> {
  try {
    const { data } = await asaasStore().from("subscription_payments").select("paid_at").eq("restaurant_id", restaurantId)
      .eq("provider", "asaas").eq("status", "approved").order("paid_at", { ascending: true }).limit(1).maybeSingle();
    return data?.paid_at ?? null;
  } catch {
    return null;
  }
}

/** The single Menzu plan: current state (trial, renewal, pending payment), cancel, and the offer (monthly or yearly). */
export default async function PlanPage() {
  const { restaurantId } = await requireMember(["OWNER"]);
  const supabase = await createSupabaseServerClient();
  const [ent, plans, sub, firstPaid] = await Promise.all([
    supabase.rpc("restaurant_entitlements", { p_restaurant_id: restaurantId }),
    supabase.from("plans").select("id,slug,name,price_monthly_cents,price_yearly_cents").eq("is_active", true).eq("is_public", true).order("sort_order").limit(1),
    supabase.from("restaurant_subscriptions").select("pending_plan_id,pending_provider_subscription_id,pending_billing_cycle,pending_price_cents,provider,status,current_period_end").eq("restaurant_id", restaurantId).maybeSingle(),
    firstPaidAt(restaurantId),
  ]);
  const e = (ent.data ?? {}) as Entitlements;
  const plan = plans.data?.[0] ?? null;
  const client = menzuAsaasClient();
  const pending = sub.data?.pending_provider_subscription_id ? sub.data : null;
  const pendingInvoice = client && pending ? await openInvoiceUrl(client, pending.pending_provider_subscription_id!).catch(() => null) : null;

  const paidPlan = sub.data?.provider === "asaas" && (sub.data.status === "active" || sub.data.status === "past_due");
  // eslint-disable-next-line react-hooks/purity -- server component, rendered per request
  const now = Date.now();
  const refundable = firstPaid !== null && now - new Date(firstPaid).getTime() < 7 * 24 * 60 * 60 * 1000;
  const trialLeft = trialDaysLeft(e.effective_status, e.trial_ends_at, now);
  const trialRatio = trialLeft === null ? 0 : Math.min(1, Math.max(0.04, trialLeft / Math.max(TRIAL_DAYS, trialLeft)));
  const currentCycle: BillingCycle | null = paidPlan ? (e.billing_cycle === "yearly" ? "yearly" : "monthly") : null;

  return <div className="flex flex-col gap-6">
    <PageHeader title="Plano" description="Um plano só, com tudo liberado. Pague por mês ou por ano." />

    <section aria-labelledby="plano-atual" className="mz-enter flex flex-col gap-5 rounded-[2rem] border border-line bg-surface p-6 sm:p-7">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-caption font-bold uppercase tracking-wider text-ink-muted">Sua assinatura</p>
          <h2 id="plano-atual" className="text-2xl font-extrabold tracking-tight">{e.plan?.name ?? "Sem plano"}</h2>
        </div>
        <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-caption font-bold", STATUS_TONE[e.effective_status ?? ""] ?? "bg-surface-muted text-ink-secondary")}>
          <span aria-hidden className="size-1.5 rounded-full bg-current" />{STATUS_LABEL[e.effective_status ?? ""] ?? "Sem plano"}
        </span>
      </header>

      {trialLeft !== null ? <div className="flex flex-col gap-2 rounded-2xl bg-surface-muted p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="flex items-baseline gap-2"><span className="text-4xl font-extrabold tabular-nums">{trialLeft}</span><span className="font-bold">{trialLeft === 1 ? "dia" : "dias"} de teste grátis</span></p>
          <p className="inline-flex items-center gap-1.5 text-caption text-ink-muted"><CalendarClock size={14} aria-hidden /> até {date(e.trial_ends_at)}</p>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-surface" aria-hidden>
          <div className="h-full origin-left rounded-full mz-gradient-hero" style={{ transform: `scaleX(${trialRatio})` }} />
        </div>
        <p className="text-caption text-ink-muted">Nada é cobrado sem você assinar. Quando o teste acabar, assine para continuar vendendo.</p>
      </div> : <p role="status" className="text-body-sm text-ink-secondary">{statusLine(e)}</p>}

      {pending && <div className="rounded-2xl border border-brand-soft-border bg-brand-soft p-4">
        <p className="font-bold">Aguardando o pagamento da assinatura {pending.pending_billing_cycle === "yearly" ? "anual" : "mensal"}.</p>
        <p className="text-body-sm text-ink-secondary">O plano é liberado assim que o pagamento for confirmado.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {pendingInvoice && <a href={pendingInvoice} rel="noreferrer noopener" className="mz-press inline-flex min-h-11 items-center rounded-xl bg-brand px-4 font-bold text-white">Pagar {pending.pending_price_cents ? formatMoney(pending.pending_price_cents) : ""} no Asaas</a>}
          {!paidPlan && <CancelPlanButton planName={plan?.name ?? "Menzu"} refundable={false} periodEnd={null} pendingOnly />}
        </div>
      </div>}

      {paidPlan && <div className="flex flex-col gap-2 border-t border-line pt-4">
        <CancelPlanButton planName={e.plan?.name ?? "atual"} refundable={refundable} periodEnd={sub.data?.current_period_end ?? null} />
        <p className="text-caption text-ink-muted">Reembolso integral se cancelar em até 7 dias do primeiro pagamento. Depois disso, o plano segue até o fim do período pago, sem novas cobranças.</p>
      </div>}
    </section>

    {plan && !pending && <PlanOffer slug={String(plan.slug)} name={plan.name} monthlyCents={plan.price_monthly_cents}
      yearlyCents={plan.price_yearly_cents} current={currentCycle} />}

    <p className="text-caption text-ink-muted">
      Rede com várias unidades? <Link className="inline-flex items-center gap-0.5 font-bold text-brand" href="/painel/plano/sob-medida">Fale com a gente <ArrowUpRight size={12} aria-hidden /></Link>
      {" "}A cobrança é feita pelo Asaas: Pix, boleto ou cartão na página segura deles.
    </p>
  </div>;
}
