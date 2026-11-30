import Link from "next/link";
import { ArrowUpRight, Check } from "lucide-react";
import { formatMoney } from "@/lib/money";
import type { PlanCard as Plan } from "@/lib/plan-catalog";
import { cn } from "@/lib/cn";

/**
 * One plan: checklist on top, big price bottom-left and the subscribe link bottom-right.
 * `featured` paints it with the brand gradient.
 */
export function PlanCard({ plan, featured = false, current = false, disabled = false }: {
  plan: Plan; featured?: boolean; current?: boolean; disabled?: boolean;
}) {
  const [reais, cents] = formatMoney(plan.priceCents).replace("R$", "").trim().split(",");
  return (
    <article
      className={cn(
        "mz-plan-card group relative flex min-h-[26rem] flex-col gap-6 overflow-hidden rounded-3xl border p-6 sm:p-7",
        featured ? "mz-gradient-hero border-transparent text-white shadow-cta" : "border-line bg-surface text-ink",
      )}
    >
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight">{plan.name}<span className={featured ? "text-white/70" : "text-brand"}>.</span></h2>
          {plan.description && <p className={cn("mt-1 text-body-sm", featured ? "text-white/80" : "text-ink-muted")}>{plan.description}</p>}
        </div>
        {current && <span className={cn("rounded-full px-3 py-1 text-caption font-bold", featured ? "bg-white/20" : "bg-brand-soft text-brand")}>Seu plano</span>}
      </header>

      <ul className="flex flex-col gap-2.5 text-body-sm">
        {plan.inherits && <li className="font-bold">Tudo do {plan.inherits}, e mais:</li>}
        {plan.lines.map((line) => (
          <li key={line} className="flex items-start gap-2.5">
            <span className={cn("mt-0.5 inline-flex size-4.5 shrink-0 items-center justify-center rounded-full", featured ? "bg-white text-brand" : "bg-ink text-white")}>
              <Check size={11} strokeWidth={3} aria-hidden />
            </span>
            <span className={featured ? "text-white/95" : "text-ink-secondary"}>{line}</span>
          </li>
        ))}
      </ul>

      <footer className="mt-auto flex flex-wrap items-end justify-between gap-4 pt-2">
        <p className="flex items-baseline gap-1 leading-none">
          <span className={cn("text-body-sm font-bold", featured ? "text-white/80" : "text-ink-muted")}>R$</span>
          <span className="text-5xl font-extrabold tracking-tight tabular-nums">{reais}</span>
          <span className="text-lg font-bold">,{cents}</span>
          <span className={cn("ml-1 text-body-sm", featured ? "text-white/80" : "text-ink-muted")}>/mês</span>
        </p>
        {current ? (
          <span className={cn("text-body-sm font-bold", featured ? "text-white/90" : "text-ink-muted")}>Plano atual</span>
        ) : disabled ? null : (
          <Link
            href={`/painel/plano/assinar/${plan.slug}`}
            className={cn(
              "mz-press inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-body-sm font-bold transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]",
              featured ? "bg-white text-brand hover-fine:bg-brand-tint" : "bg-ink text-white hover-fine:bg-inverse-hover",
            )}
          >
            Assinar {plan.name}
            <ArrowUpRight size={16} aria-hidden className="transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>
        )}
      </footer>
    </article>
  );
}
