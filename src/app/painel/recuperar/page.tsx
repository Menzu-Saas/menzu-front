import type { Metadata } from "next";
import { MessageCircle } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { formatMoney } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { recoveryMessage, recoveryReason, type RecoveryOrder } from "@/lib/recovery";
import { MANAGEMENT_ROLES } from "@/lib/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { customerAppUrl } from "@/server/app-url";
import { requireMember } from "@/server/auth";

export const metadata: Metadata = { title: "Recuperador de vendas" };
export const dynamic = "force-dynamic";

const REASON = { unpaid: "Não pagou", cancelled: "Cancelado" } as const;

/** Orders that did not become sales in the last 7 days, with a ready WhatsApp message to bring the customer back. */
export default async function RecoveryPage() {
  const { restaurantId, restaurant } = await requireMember([...MANAGEMENT_ROLES, "ATTENDANT"]);
  const supabase = await createSupabaseServerClient();
  const since = new Date(Date.now() - 7 * 24 * 3600_000).toISOString(); // eslint-disable-line react-hooks/purity
  const [{ data }, base] = await Promise.all([
    supabase.from("orders").select("id,number,customer_name,customer_phone,total_cents,created_at,status,cancel_reason,payments(status,method)")
      .eq("restaurant_id", restaurantId).gte("created_at", since).in("status", ["PENDING", "CANCELLED"]).order("created_at", { ascending: false }).limit(200),
    customerAppUrl(),
  ]);
  const now = Date.now(); // eslint-disable-line react-hooks/purity
  const menuUrl = `${base.replace(/\/+$/, "")}/cardapio/${restaurant.slug}`;
  const rows = ((data ?? []) as unknown as RecoveryOrder[]).map((o) => ({ o, reason: recoveryReason(o, now) })).filter((r) => r.reason !== null);
  const total = rows.reduce((s, r) => s + r.o.total_cents, 0);

  return <div className="flex flex-col gap-5">
    <PageHeader title="Recuperador de vendas" description="Pedidos dos últimos 7 dias que não viraram venda. Chame o cliente no WhatsApp com uma mensagem pronta." />
    <section className="mz-enter grid gap-3 sm:grid-cols-2">
      <div className="rounded-3xl bg-inverse p-5 text-white"><p className="text-body-sm text-white/70">Valor para recuperar</p><p className="text-4xl font-extrabold tabular-nums">{formatMoney(total)}</p></div>
      <div className="rounded-3xl border border-line bg-surface p-5"><p className="text-body-sm text-ink-muted">Pedidos</p><p className="text-4xl font-extrabold tabular-nums">{rows.length}</p></div>
    </section>
    {rows.length === 0 ? <p className="rounded-3xl border border-dashed border-line p-10 text-center text-body-sm text-ink-muted">Nada para recuperar agora. Ótimo sinal!</p>
      : <ul className="flex flex-col gap-2">{rows.map(({ o, reason }, i) => (
        <li key={o.id} className="mz-enter flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4" style={{ ["--i" as string]: Math.min(i, 12) }}>
          <span className="min-w-0">
            <span className="block font-bold">{o.customer_name} <span className="font-normal text-ink-muted">· pedido #{o.number}</span></span>
            <span className="text-caption text-ink-muted">{formatPhone(o.customer_phone)} · {new Date(o.created_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })}</span>
          </span>
          <span className="flex items-center gap-3">
            <span className="rounded-full bg-warning-soft px-2.5 py-1 text-caption font-bold text-warning">{REASON[reason!]}</span>
            <span className="font-bold tabular-nums">{formatMoney(o.total_cents)}</span>
            <a href={`https://wa.me/55${o.customer_phone}?text=${encodeURIComponent(recoveryMessage(restaurant.name, o.customer_name, reason!, menuUrl))}`} target="_blank" rel="noreferrer"
              className="mz-press inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-success px-3.5 text-body-sm font-bold text-white"><MessageCircle size={16} aria-hidden /> Chamar</a>
          </span>
        </li>
      ))}</ul>}
  </div>;
}
