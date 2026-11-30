import Link from "next/link";
import { ArrowUpRight, Building2, Check, Crown, LayoutGrid, MapPin, Package, Receipt, Rocket, Sparkles, Sprout, Tag, Users } from "lucide-react";
import { trialDaysLeft } from "@/components/plan/trial-banner";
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

const STATUS_LABEL: Record<string, string> = {
  trialing: "Teste grátis", active: "Ativo", past_due: "Pagamento pendente", suspended: "Suspenso", cancelled: "Cancelado", expired: "Expirado",
};
const STATUS_TONE: Record<string, string> = {
  trialing: "bg-brand-soft text-brand", active: "bg-success-soft text-success", past_due: "bg-warning-soft text-warning",
  suspended: "bg-danger-soft text-danger", cancelled: "bg-surface-muted text-ink-secondary", expired: "bg-danger-soft text-danger",
};
const PLAN_ICON: Record<string, typeof Sprout> = { basico: Sprout, pro: Rocket, premium: Crown };
const USAGE_ICON: Record<string, typeof Package> = {
  "limit.products": Package, "limit.categories": LayoutGrid, "limit.users": Users,
  "limit.coupons_active": Tag, "limit.delivery_zones": MapPin, "limit.orders_month": Receipt,
};
const TRIAL_DAYS = 14;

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
  const CurrentIcon = PLAN_ICON[e.plan?.slug ?? ""] ?? Sprout;
  // eslint-disable-next-line react-hooks/purity -- server component, rendered per request
  const trialLeft = trialDaysLeft(e.effective_status, e.trial_ends_at, Date.now());
  const trialRatio = trialLeft === null ? 0 : Math.min(1, Math.max(0.04, trialLeft / Math.max(TRIAL_DAYS, trialLeft)));

  return <div className="flex flex-col gap-8">
    <PageHeader title="Plano" description="Sua mensalidade, o que você usa e o que cada plano libera." />

    <section aria-labelledby="plano-atual" className="mz-enter grid overflow-hidden rounded-[2rem] border border-line bg-surface lg:grid-cols-[1.35fr_1fr]">
      <div className="flex flex-col gap-6 p-6 sm:p-7">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand"><CurrentIcon size={22} aria-hidden /></span>
            <div>
              <p className="text-caption font-bold uppercase tracking-wider text-ink-muted">Plano atual</p>
              <h2 id="plano-atual" className="text-3xl font-extrabold tracking-tight">{e.plan?.name ?? "Sem plano"}<span className="text-brand">.</span></h2>
            </div>
          </div>
          <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-caption font-bold", STATUS_TONE[e.effective_status ?? ""] ?? "bg-surface-muted text-ink-secondary")}>
            <span aria-hidden className="size-1.5 rounded-full bg-current" />{STATUS_LABEL[e.effective_status ?? ""] ?? "Sem plano"}
          </span>
        </header>

        {trialLeft !== null ? <div className="flex flex-col gap-2 rounded-2xl bg-surface-muted p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-body-sm"><span className="text-2xl font-extrabold tabular-nums">{trialLeft}</span> <span className="font-bold">{trialLeft === 1 ? "dia" : "dias"} de teste grátis</span></p>
            <p className="text-caption text-ink-muted">até {date(e.trial_ends_at)}</p>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-surface" aria-hidden>
            <div className="h-full origin-left rounded-full mz-gradient-hero" style={{ transform: `scaleX(${trialRatio})` }} />
          </div>
          <p className="text-caption text-ink-muted">Nada é cobrado sem você assinar. Quando o teste acabar, escolha um plano para continuar vendendo.</p>
        </div> : <p role="status" className="text-body-sm text-ink-muted">{statusLine(e)}</p>}

        {usage.length > 0 && <div className="flex flex-col gap-3">
          <p className="text-caption font-bold uppercase tracking-wider text-ink-muted">Uso do plano</p>
          <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3" aria-label="Uso do plano">
            {usage.map((u, i) => {
              const Icon = USAGE_ICON[u.key] ?? Package;
              return <li key={u.key} className={cn("mz-enter flex flex-col gap-2.5 rounded-2xl border p-3.5", u.near ? "border-brand-soft-border bg-brand-soft" : "border-line")} style={{ ["--i" as string]: i }}>
                <span className="flex items-center justify-between gap-2">
                  <span className={cn("inline-flex size-8 items-center justify-center rounded-xl", u.near ? "bg-brand text-white" : "bg-surface-muted text-ink-secondary")}><Icon size={15} aria-hidden /></span>
                  {u.limit === null && <span className="rounded-full bg-success-soft px-2 py-0.5 text-micro text-success">Ilimitado</span>}
                </span>
                <span className="text-caption text-ink-muted">{u.label}</span>
                <span className="flex items-baseline gap-1 leading-none">
                  <span className="text-2xl font-extrabold tabular-nums">{u.used}</span>
                  {u.limit !== null && <span className="text-body-sm font-bold text-ink-muted tabular-nums">de {u.limit}</span>}
                </span>
                {u.limit !== null && <span className="h-1.5 overflow-hidden rounded-full bg-surface-muted" aria-hidden>
                  {u.used > 0 && <span className={cn("block h-full origin-left rounded-full transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)]", u.near ? "bg-brand" : "bg-ink")} style={{ transform: `scaleX(${u.ratio})` }} />}
                </span>}
              </li>;
            })}
          </ul>
        </div>}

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

      {next && gains.length > 0 ? <aside className="relative isolate flex flex-col gap-5 overflow-hidden p-6 text-white mz-gradient-hero sm:p-7" aria-label={`O que melhora no ${next.name}`}>
        <span aria-hidden className="pointer-events-none absolute -right-20 -bottom-24 -z-10 size-72 rounded-full bg-white/15 blur-3xl" />
        <p className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-caption font-bold"><Sparkles size={14} aria-hidden /> Próximo nível</p>
        <div>
          <h3 className="text-3xl font-extrabold tracking-tight">{next.name}<span className="text-white/60">.</span></h3>
          <p className="mt-1 text-body-sm text-white/85">O que você ganha ao mudar:</p>
        </div>
        <ul className="flex flex-col gap-2.5 text-body-sm">
          {gains.map((g) => <li key={g} className="flex items-start gap-2.5">
            <span className="mt-px inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-white text-brand"><Check size={12} strokeWidth={3} aria-hidden /></span>
            <span className="text-white/95">{g}</span>
          </li>)}
        </ul>
        <div className="mt-auto flex flex-col gap-3">
          <p className="flex items-baseline gap-1 leading-none"><span className="text-4xl font-extrabold tabular-nums">{formatMoney(next.priceCents)}</span><span className="text-body-sm text-white/80">/mês</span></p>
          <Link href={`/painel/plano/assinar/${next.slug}`} className="mz-press flex min-h-13 items-center justify-center gap-2 rounded-2xl bg-white px-5 font-extrabold text-brand hover-fine:bg-brand-tint">
            Mudar para o {next.name} <ArrowUpRight size={18} aria-hidden />
          </Link>
        </div>
      </aside> : <aside className="flex flex-col justify-center gap-3 bg-inverse p-6 text-white sm:p-7">
        <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-white/10"><Building2 size={20} aria-hidden /></span>
        <p className="text-2xl font-extrabold tracking-tight">Operação grande ou com várias unidades?</p>
        <p className="text-body-sm text-white/75">Montamos um plano sob medida, com limites e condições do seu tamanho.</p>
        <Link href="/painel/plano/sob-medida" className="mz-press mt-2 flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-white px-5 font-extrabold text-ink">Falar sobre um plano sob medida <ArrowUpRight size={18} aria-hidden /></Link>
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
