import Link from "next/link";
import { Clock } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { trialDaysLeft } from "./trial-banner";

/** Sidebar card while the free trial runs: days left, a bar, and "Quero assinar". */
export async function TrialCard({ restaurantId, now }: { restaurantId: string; now: number }) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("restaurant_entitlements", { p_restaurant_id: restaurantId });
  const e = (data ?? {}) as { effective_status?: string; trial_ends_at?: string | null };
  const days = trialDaysLeft(e.effective_status, e.trial_ends_at, now);
  if (days === null) return null;
  const ratio = Math.max(0.04, Math.min(1, days / 14));
  return <div className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-3">
    <p className="flex items-center gap-1.5 text-body-sm font-bold"><Clock size={15} className="text-brand" aria-hidden /> Seu teste grátis</p>
    <p className="text-caption text-ink-muted">{days === 0 ? "Termina hoje" : `${days} ${days === 1 ? "dia restante" : "dias restantes"}`}</p>
    <div className="h-1.5 overflow-hidden rounded-full bg-surface-muted" aria-hidden><div className="h-full origin-left rounded-full mz-gradient-hero" style={{ transform: `scaleX(${ratio})` }} /></div>
    <Link href="/painel/plano" className="mz-press mt-1 flex min-h-9 items-center justify-center rounded-xl border border-brand text-body-sm font-bold text-brand">Quero assinar</Link>
  </div>;
}
