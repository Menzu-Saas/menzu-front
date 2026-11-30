import type { Metadata } from "next";
import Link from "next/link";
import { AccountDataPanel } from "@/components/account/account-data-panel";
import { CompanyLine } from "@/components/legal/legal-page";
import { requireUser } from "@/server/auth";
import { ownedRestaurants } from "@/server/account-data";

export const metadata: Metadata = { title: "Meus dados", robots: { index: false } };
export const dynamic = "force-dynamic";

/** LGPD self-service: what Menzu keeps about the person and the controls over it. */
export default async function MyDataPage() {
  const user = await requireUser("/conta/dados");
  const owned = await ownedRestaurants(user.id);
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  return <main className="min-h-dvh bg-surface-muted px-4 py-8 sm:px-6">
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <nav className="flex gap-4 text-body-sm font-bold text-brand"><Link href="/">Menzu</Link><Link href="/privacidade">Privacidade</Link><Link href="/termos">Termos</Link></nav>
      <header>
        <h1 className="text-title-xl">Meus dados</h1>
        <p className="text-body-sm text-ink-muted">Conta {user.email}. Seus direitos pela LGPD (art. 18), sem precisar pedir para ninguém.</p>
      </header>
      <AccountDataPanel receivesNews={meta.marketing_opt_out !== true} owned={owned} />
      <CompanyLine />
    </div>
  </main>;
}
