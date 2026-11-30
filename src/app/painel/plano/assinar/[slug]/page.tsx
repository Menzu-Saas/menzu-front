import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Check, LockKeyhole } from "lucide-react";
import { SubscribeForm } from "@/components/plan/subscribe-form";
import { formatMoney } from "@/lib/money";
import { buildPlanCatalog, type PlanFeatureRow, type PlanRow } from "@/lib/plan-catalog";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireMember } from "@/server/auth";

export const metadata = { title: "Assinar plano" };
export const dynamic = "force-dynamic";

/** Checkout of one plan: what is included on the left, billing details on the right. OWNER only. */
export default async function SubscribePlanPage({ params }: { params: Promise<{ slug: string }> }) {
  const [{ slug }, { restaurantId }] = await Promise.all([params, requireMember(["OWNER"])]);
  const supabase = await createSupabaseServerClient();
  const [plans, features, sub] = await Promise.all([
    supabase.from("plans").select("id,slug,name,description,price_monthly_cents,sort_order").eq("is_active", true).eq("is_public", true).order("sort_order"),
    supabase.from("plan_features").select("plan_id,feature_key,enabled,limit_value").eq("enabled", true),
    supabase.from("restaurant_subscriptions").select("plan_id,provider,status,pending_plan_id").eq("restaurant_id", restaurantId).maybeSingle(),
  ]);
  const plan = buildPlanCatalog((plans.data ?? []) as PlanRow[], (features.data ?? []) as PlanFeatureRow[]).find((p) => p.slug === slug);
  if (!plan || plan.priceCents <= 0) notFound();
  const isCurrent = sub.data?.provider === "asaas" && sub.data.plan_id === plan.id && sub.data.status === "active";
  const price = formatMoney(plan.priceCents);

  return <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
    <Link href="/painel/plano" className="inline-flex w-fit items-center gap-1.5 text-body-sm font-bold text-ink-muted hover-fine:text-ink">
      <ArrowLeft size={16} aria-hidden /> Voltar aos planos
    </Link>
    <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
      <section className="mz-enter mz-gradient-hero flex flex-col gap-5 rounded-3xl p-6 text-white sm:p-8" aria-labelledby="resumo">
        <div>
          <p className="text-body-sm text-white/80">Você está assinando</p>
          <h1 id="resumo" className="text-4xl font-extrabold tracking-tight">{plan.name}.</h1>
          {plan.description && <p className="mt-1 text-white/85">{plan.description}</p>}
        </div>
        <ul className="flex flex-col gap-2 text-body-sm">
          {plan.inherits && <li className="font-bold">Tudo do {plan.inherits}, e mais:</li>}
          {plan.lines.map((line) => <li key={line} className="flex items-start gap-2.5">
            <span className="mt-0.5 inline-flex size-4.5 shrink-0 items-center justify-center rounded-full bg-white text-brand"><Check size={11} strokeWidth={3} aria-hidden /></span>
            {line}
          </li>)}
        </ul>
        <div className="mt-auto border-t border-white/25 pt-4">
          <p className="flex items-baseline justify-between gap-3"><span className="text-white/85">Total por mês</span><span className="text-5xl font-extrabold tracking-tight tabular-nums">{price}</span></p>
          <p className="mt-1 text-caption text-white/80">Cobrança mensal. Cancele quando quiser; reembolso integral em até 7 dias do primeiro pagamento.</p>
        </div>
      </section>

      <section className="mz-enter flex flex-col gap-4 rounded-3xl border border-line bg-surface p-6 sm:p-8" style={{ ["--i" as string]: 1 }} aria-labelledby="cobranca">
        <div>
          <h2 id="cobranca" className="text-subheading">Dados da cobrança</h2>
          <p className="text-body-sm text-ink-muted">Usados só para emitir a cobrança no Asaas.</p>
        </div>
        {isCurrent ? <p className="rounded-xl bg-surface-muted p-4 font-bold">Este já é o seu plano atual.</p>
          : sub.data?.pending_plan_id ? <p className="rounded-xl bg-brand-soft p-4 text-body-sm">Já existe uma assinatura aguardando o primeiro pagamento. <Link className="font-bold text-brand underline" href="/painel/plano">Veja na página do plano</Link>.</p>
          : <SubscribeForm planSlug={plan.slug} planName={plan.name} priceLabel={price} />}
        <p className="mt-auto inline-flex items-center gap-2 text-caption text-ink-muted"><LockKeyhole size={14} aria-hidden /> Pagamento por Pix, boleto ou cartão na página segura do Asaas. O Menzu não guarda dados de cartão.</p>
      </section>
    </div>
  </div>;
}
