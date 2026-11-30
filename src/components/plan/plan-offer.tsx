"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, Check, Crown } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/money";
import { cycleParam, PLAN_INCLUDES, yearlyDeal, type BillingCycle } from "@/lib/plan-offer";

/** The single plan: Mensal/Anual switch, a big price, everything included and the subscribe button. */
export function PlanOffer({ slug, name, monthlyCents, yearlyCents, current }: {
  slug: string; name: string; monthlyCents: number; yearlyCents: number | null; current: BillingCycle | null;
}) {
  const deal = yearlyDeal(monthlyCents, yearlyCents);
  const [cycle, setCycle] = useState<BillingCycle>(current ?? "monthly");
  const yearly = cycle === "yearly" && deal;
  const shownCents = yearly ? deal.perMonthCents : monthlyCents;
  const [reais, cents] = formatMoney(shownCents).replace("R$", "").trim().split(",");
  const isCurrent = current === cycle;

  return (
    <article className="mz-plan-card group relative isolate grid overflow-hidden rounded-[2rem] text-white mz-gradient-hero shadow-cta lg:grid-cols-[1fr_1.15fr]">
      <span aria-hidden className="pointer-events-none absolute -top-28 -left-28 -z-10 size-80 rounded-full bg-white/15 blur-3xl transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-110" />

      <div className="flex flex-col gap-6 p-6 sm:p-8">
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-white/20"><Crown size={22} aria-hidden /></span>
          {deal && <div role="radiogroup" aria-label="Forma de cobrança" className="flex rounded-full bg-black/15 p-1">
            {(["monthly", "yearly"] as const).map((c) => (
              <button key={c} type="button" role="radio" aria-checked={cycle === c} onClick={() => setCycle(c)}
                className={cn("mz-press relative rounded-full px-4 py-1.5 text-body-sm font-bold transition-colors duration-200",
                  cycle === c ? "bg-white text-brand" : "text-white/85 hover-fine:text-white")}>
                {c === "monthly" ? "Mensal" : "Anual"}
                {c === "yearly" && deal.freeMonths > 0 && <span className={cn("ml-1.5 rounded-full px-1.5 py-0.5 text-micro", cycle === c ? "bg-brand-soft text-brand" : "bg-white/20 text-white")}>{deal.freeMonths} meses grátis</span>}
              </button>
            ))}
          </div>}
        </div>

        <div>
          <h2 className="text-4xl font-extrabold tracking-tight">{name}<span className="text-white/60">.</span></h2>
          <p className="mt-1 text-white/85">Tudo liberado, sem limite de produtos, pedidos ou equipe.</p>
        </div>

        <div>
          <p className="flex items-start leading-none" aria-live="polite" aria-label={`${formatMoney(shownCents)} por mês`}>
            <span className="mt-2 mr-1 text-xl font-bold text-white/80" aria-hidden>R$</span>
            <span key={cycle} className="mz-enter text-8xl font-extrabold tracking-tighter tabular-nums" aria-hidden>{reais}</span>
            <span className="mt-2 ml-1 flex flex-col" aria-hidden>
              <span className="text-2xl font-extrabold tabular-nums">,{cents}</span>
              <span className="text-body-sm font-semibold text-white/80">/mês</span>
            </span>
          </p>
          <p className="mt-3 text-body-sm text-white/85">
            {yearly ? <>Cobrado {formatMoney(yearlyCents!)} por ano. Você economiza <strong className="text-white">{formatMoney(deal.savingCents)}</strong>.</> : "Cobrado todo mês. Cancele quando quiser."}
          </p>
        </div>

        <div className="mt-auto flex flex-col gap-2">
          {isCurrent ? <p className="flex min-h-13 items-center justify-center rounded-2xl border border-white/30 font-bold">Este é o seu plano</p>
            : <Link href={`/painel/plano/assinar/${slug}?ciclo=${cycleParam(cycle)}`}
                className="mz-press flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-white px-5 text-body font-extrabold text-brand transition-colors hover-fine:bg-brand-tint">
                {current ? `Mudar para o ${cycle === "yearly" ? "anual" : "mensal"}` : `Assinar ${cycle === "yearly" ? "o anual" : "o mensal"}`}
                <ArrowUpRight size={18} aria-hidden className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </Link>}
          <p className="text-center text-caption text-white/75">Reembolso integral em até 7 dias do primeiro pagamento.</p>
        </div>
      </div>

      <div className="flex flex-col gap-4 border-t border-white/20 bg-black/10 p-6 sm:p-8 lg:border-t-0 lg:border-l">
        <p className="text-caption font-bold uppercase tracking-wider text-white/75">Tudo incluído</p>
        <ul className="grid gap-3 sm:grid-cols-2">
          {PLAN_INCLUDES.map((item, i) => (
            <li key={item} className="mz-enter flex items-start gap-2.5 text-body-sm" style={{ ["--i" as string]: i }}>
              <span className="mt-px inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-white text-brand"><Check size={12} strokeWidth={3} aria-hidden /></span>
              <span className="text-white/95">{item}</span>
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}
