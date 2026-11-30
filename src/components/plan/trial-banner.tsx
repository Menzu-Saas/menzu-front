import Link from "next/link";
import { Clock } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const DAY = 24 * 60 * 60 * 1000;

/** Days left of the free trial, rounded up; null when not in trial. Pure, for tests. */
export function trialDaysLeft(status: string | undefined, endsAt: string | null | undefined, now: number): number | null {
  if (status !== "trialing" || !endsAt) return null;
  const left = new Date(endsAt).getTime() - now;
  return left <= 0 ? 0 : Math.ceil(left / DAY);
}

/**
 * Warns the owner before the free trial ends (last 5 days). Nothing is charged when it ends: the paid plan only
 * starts if the owner subscribes.
 */
export async function TrialBanner({ restaurantId, now }: { restaurantId: string; now: number }) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("restaurant_entitlements", { p_restaurant_id: restaurantId });
  const e = (data ?? {}) as { effective_status?: string; trial_ends_at?: string | null };
  const days = trialDaysLeft(e.effective_status, e.trial_ends_at, now);
  if (days === null || days > 5) return null;
  return <div role="status" className="mz-enter mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-soft-border bg-brand-soft px-4 py-3">
    <p className="flex items-center gap-2 text-body-sm">
      <Clock size={16} className="shrink-0 text-brand" aria-hidden />
      <span><strong>{days === 0 ? "Seu teste grátis termina hoje." : `Seu teste grátis termina em ${days} ${days === 1 ? "dia" : "dias"}.`}</strong> Nada é cobrado automaticamente: escolha um plano para continuar vendendo.</span>
    </p>
    <Link href="/painel/plano" className="mz-press rounded-xl bg-ink px-3.5 py-2 text-body-sm font-bold text-white">Ver planos</Link>
  </div>;
}
