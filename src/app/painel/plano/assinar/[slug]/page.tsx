import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Check, LockKeyhole } from "lucide-react";
import { SubscribeForm } from "@/components/plan/subscribe-form";
import { CompanyLine } from "@/components/legal/legal-page";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/money";
import { cycleFromParam, cycleParam, PLAN_INCLUDES, yearlyDeal } from "@/lib/plan-offer";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireMember } from "@/server/auth";

export const metadata = { title: "Assinar plano" };
export const dynamic = "force-dynamic";

/** Checkout of the plan, monthly or yearly (?ciclo=anual): what is included on the left, billing details on the right. */
export default async function SubscribePlanPage({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ ciclo?: string | string[] }>;
}) {
  const [{ slug }, query, { restaurantId }] = await Promise.all([params, searchParams, requireMember(["OWNER"])]);
  const supabase = await createSupabaseServerClient();
  const [planRes, sub] = await Promise.all([
    supabase.from("plans").select("id,slug,name,price_monthly_cents,price_yearly_cents").eq("slug", slug).eq("is_active", true).eq("is_public", true).maybeSingle(),
    supabase.from("restaurant_subscriptions").select("plan_id,provider,status,billing_cycle,pending_plan_id").eq("restaurant_id", restaurantId).maybeSingle(),
  ]);
  const plan = planRes.data;
  if (!plan || plan.price_monthly_cents <= 0) notFound();
  const deal = yearlyDeal(plan.price_monthly_cents, plan.price_yearly_cents);
  const cycle = deal ? cycleFromParam(query.ciclo) : "monthly";
  const yearly = cycle === "yearly";
  const totalCents = yearly ? plan.price_yearly_cents! : plan.price_monthly_cents;
  const isCurrent = sub.data?.provider === "asaas" && sub.data.plan_id === plan.id && sub.data.status === "active" && sub.data.billing_cycle === cycle;

  return <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
    <Link href="/painel/plano" className="inline-flex w-fit items-center gap-1.5 text-body-sm font-bold text-ink-muted hover-fine:text-ink">
      <ArrowLeft size={16} aria-hidden /> Voltar ao plano
    </Link>
    <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
      <section className="mz-enter mz-gradient-hero flex flex-col gap-5 rounded-[2rem] p-6 text-white sm:p-8" aria-labelledby="resumo">
        <div>
          <p className="text-body-sm text-white/80">Você está assinando</p>
          <h1 id="resumo" className="text-4xl font-extrabold tracking-tight">{plan.name}.</h1>
        </div>
        {deal && <nav aria-label="Forma de cobrança" className="flex w-fit rounded-full bg-black/15 p-1">
          {(["monthly", "yearly"] as const).map((c) => <Link key={c} href={`?ciclo=${cycleParam(c)}`} aria-current={c === cycle ? "page" : undefined}
            className={cn("rounded-full px-4 py-1.5 text-body-sm font-bold", c === cycle ? "bg-white text-brand" : "text-white/85")}>
            {c === "monthly" ? "Mensal" : `Anual · ${deal.freeMonths} meses grátis`}
          </Link>)}
        </nav>}
        <ul className="grid gap-2 text-body-sm sm:grid-cols-2">
          {PLAN_INCLUDES.map((line) => <li key={line} className="flex items-start gap-2.5">
            <span className="mt-0.5 inline-flex size-4.5 shrink-0 items-center justify-center rounded-full bg-white text-brand"><Check size={11} strokeWidth={3} aria-hidden /></span>
            {line}
          </li>)}
        </ul>
        <div className="mt-auto border-t border-white/25 pt-4">
          <p className="flex items-baseline justify-between gap-3"><span className="text-white/85">{yearly ? "Total por ano" : "Total por mês"}</span><span className="text-5xl font-extrabold tracking-tight tabular-nums">{formatMoney(totalCents)}</span></p>
          {yearly && deal && <p className="mt-1 text-body-sm text-white/90">Equivale a {formatMoney(deal.perMonthCents)}/mês. Economia de {formatMoney(deal.savingCents)}.</p>}
          <p className="mt-1 text-caption text-white/80">Cancele quando quiser; reembolso integral em até 7 dias do primeiro pagamento.</p>
        </div>
      </section>

      <section className="mz-enter flex flex-col gap-4 rounded-[2rem] border border-line bg-surface p-6 sm:p-8" style={{ ["--i" as string]: 1 }} aria-labelledby="cobranca">
        <div>
          <h2 id="cobranca" className="text-subheading">Dados da cobrança</h2>
          <p className="text-body-sm text-ink-muted">Usados só para emitir a cobrança no Asaas.</p>
        </div>
        {isCurrent ? <p className="rounded-xl bg-surface-muted p-4 font-bold">Esta já é a sua assinatura.</p>
          : sub.data?.pending_plan_id ? <p className="rounded-xl bg-brand-soft p-4 text-body-sm">Já existe uma assinatura aguardando o primeiro pagamento. <Link className="font-bold text-brand underline" href="/painel/plano">Veja na página do plano</Link>.</p>
          : <SubscribeForm key={cycle} planSlug={String(plan.slug)} planName={plan.name} priceLabel={formatMoney(totalCents)} cycle={cycle} />}
        <p className="mt-auto inline-flex items-center gap-2 text-caption text-ink-muted"><LockKeyhole size={14} aria-hidden /> Pagamento por Pix, boleto ou cartão na página segura do Asaas. O Menzu não guarda dados de cartão.</p>
        <CompanyLine />
      </section>
    </div>
  </div>;
}
