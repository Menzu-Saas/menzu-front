import Link from "next/link";
import { ArrowUpRight, Check, Crown, Rocket, Sprout, Star } from "lucide-react";
import { formatMoney } from "@/lib/money";
import type { PlanCard as Plan } from "@/lib/plan-catalog";
import { cn } from "@/lib/cn";

type Tone = "light" | "brand" | "dark";

const TONES: Record<Tone, {
  card: string; muted: string; check: string; divider: string; cta: string; glow: string; chip: string;
}> = {
  light: {
    card: "border-line bg-surface text-ink",
    muted: "text-ink-muted",
    check: "bg-brand-soft text-brand",
    divider: "border-line",
    cta: "bg-ink text-white hover-fine:bg-inverse-hover",
    glow: "bg-brand/10",
    chip: "bg-brand-soft text-brand",
  },
  brand: {
    card: "mz-gradient-hero border-transparent text-white shadow-cta",
    muted: "text-white/80",
    check: "bg-white text-brand",
    divider: "border-white/25",
    cta: "bg-white text-brand hover-fine:bg-brand-tint",
    glow: "bg-white/20",
    chip: "bg-white/20 text-white",
  },
  dark: {
    card: "border-transparent bg-inverse text-white",
    muted: "text-white/65",
    check: "bg-brand text-white",
    divider: "border-white/15",
    cta: "bg-brand text-white hover-fine:brightness-110",
    glow: "bg-brand/30",
    chip: "bg-white/10 text-white",
  },
};

const ICON = { basico: Sprout, pro: Rocket, premium: Crown } as Record<string, typeof Star>;

/**
 * One plan. Name and a large price on top, what is included below, and a full-width subscribe button.
 * Básico is light, Pro (the highlighted one) uses the brand gradient, Premium is dark.
 */
export function PlanCard({ plan, featured = false, current = false, disabled = false }: {
  plan: Plan; featured?: boolean; current?: boolean; disabled?: boolean;
}) {
  const tone: Tone = featured ? "brand" : plan.slug === "premium" ? "dark" : "light";
  const t = TONES[tone];
  const Icon = ICON[plan.slug] ?? Star;
  const [reais, cents] = formatMoney(plan.priceCents).replace("R$", "").trim().split(",");

  return (
    <article className={cn("mz-plan-card group relative isolate flex h-full min-h-[34rem] flex-col overflow-hidden rounded-[2rem] border p-6 sm:p-7", t.card)}>
      {/* Soft light in the corner; moves a little on hover (transform only). */}
      <span aria-hidden className={cn("pointer-events-none absolute -top-24 -right-24 -z-10 size-64 rounded-full blur-3xl transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-110", t.glow)} />

      <header className="flex items-start justify-between gap-3">
        <span className={cn("inline-flex size-11 items-center justify-center rounded-2xl", t.chip)}><Icon size={20} aria-hidden /></span>
        {current ? <span className={cn("rounded-full px-3 py-1 text-caption font-bold", t.chip)}>Seu plano</span>
          : featured ? <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-caption font-extrabold text-brand"><Star size={12} fill="currentColor" aria-hidden /> Mais escolhido</span>
          : null}
      </header>

      <div className="mt-5">
        <h2 className="text-3xl font-extrabold tracking-tight">{plan.name}<span className={tone === "light" ? "text-brand" : "text-white/60"}>.</span></h2>
        {plan.description && <p className={cn("mt-1 text-body-sm", t.muted)}>{plan.description}</p>}
      </div>

      <p className="mt-6 flex items-start leading-none" aria-label={`${formatMoney(plan.priceCents)} por mês`}>
        <span className={cn("mt-2 mr-1 text-xl font-bold", t.muted)} aria-hidden>R$</span>
        <span className="text-7xl font-extrabold tracking-tighter tabular-nums 2xl:text-8xl" aria-hidden>{reais}</span>
        <span className="mt-2 ml-1 flex flex-col" aria-hidden>
          <span className="text-2xl font-extrabold tabular-nums">,{cents}</span>
          <span className={cn("text-body-sm font-semibold", t.muted)}>/mês</span>
        </span>
      </p>

      <ul className={cn("mt-6 flex flex-col gap-3 border-t pt-6 text-body-sm", t.divider)}>
        {plan.inherits && <li className="font-bold">Tudo do {plan.inherits}, e mais:</li>}
        {plan.lines.map((line) => (
          <li key={line} className="flex items-start gap-3">
            <span className={cn("mt-px inline-flex size-5 shrink-0 items-center justify-center rounded-full", t.check)}>
              <Check size={12} strokeWidth={3} aria-hidden />
            </span>
            <span className={tone === "light" ? "text-ink-secondary" : "text-white/90"}>{line}</span>
          </li>
        ))}
      </ul>

      <footer className="mt-auto pt-7">
        {current ? (
          <p className={cn("flex min-h-13 items-center justify-center rounded-2xl border text-body font-bold", t.divider)}>Este é o seu plano</p>
        ) : disabled ? (
          <p className={cn("text-center text-caption", t.muted)}>Há uma assinatura aguardando pagamento.</p>
        ) : (
          <Link href={`/painel/plano/assinar/${plan.slug}`}
            className={cn("mz-press flex min-h-13 items-center justify-center gap-2 rounded-2xl px-5 text-body font-extrabold transition-[background-color,filter,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]", t.cta)}>
            Assinar o {plan.name}
            <ArrowUpRight size={18} aria-hidden className="transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>
        )}
      </footer>
    </article>
  );
}
