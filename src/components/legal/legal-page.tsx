import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Company details used by the legal pages. Replace the bracketed values before publishing: until then the
 * pages show a draft notice.
 */
const env = (name: string, fallback: string) => process.env[name]?.trim() || fallback;

export const LEGAL = {
  company: env("MENZU_LEGAL_COMPANY", "[RAZÃO SOCIAL DO MENZU]"),
  cnpj: env("MENZU_LEGAL_CNPJ", "[CNPJ]"),
  address: env("MENZU_LEGAL_ADDRESS", "[ENDEREÇO COMPLETO]"),
  email: env("MENZU_LEGAL_EMAIL", "[E-MAIL DE CONTATO]"),
  dpo: env("MENZU_LEGAL_DPO", "[NOME DO ENCARREGADO DE DADOS]"),
  dpoEmail: env("MENZU_LEGAL_DPO_EMAIL", "[E-MAIL DO ENCARREGADO]"),
  forum: env("MENZU_LEGAL_FORUM", "[CIDADE/UF]"),
  updatedAt: "30 de novembro de 2026",
};

/** Company line shown wherever the customer may need it (legal pages, checkout of a plan). */
export function CompanyLine({ className }: { className?: string }) {
  return <p className={className ?? "text-caption text-ink-muted"}>{LEGAL.company} · CNPJ {LEGAL.cnpj} · {LEGAL.email}</p>;
}

export const LEGAL_IS_DRAFT = Object.values(LEGAL).some((value) => value.startsWith("["));

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return <main className="min-h-dvh bg-surface px-4 py-8 sm:px-6">
    <article className="mx-auto max-w-3xl space-y-5 text-body text-ink-secondary [&_h2]:mt-8 [&_h2]:text-subheading [&_h2]:text-ink [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-ink">
      <nav className="flex gap-4 text-body-sm font-bold text-brand">
        <Link href="/">Menzu</Link><Link href="/termos">Termos de uso</Link><Link href="/privacidade">Privacidade</Link>
      </nav>
      <h1 className="text-title-xl text-ink">{title}</h1>
      <p className="text-caption text-ink-muted">Última atualização: {LEGAL.updatedAt}</p>
      {LEGAL_IS_DRAFT && <p role="note" className="rounded-xl border border-dashed border-line bg-surface-muted p-4 text-body-sm">
        Versão preliminar. Os dados da empresa entre colchetes ainda serão preenchidos, e o texto passará por revisão jurídica.
      </p>}
      {children}
      <footer className="mt-10 border-t border-line pt-5">
        <CompanyLine />
        <p className="mt-1 text-caption text-ink-muted"><Link className="font-bold text-brand" href="/conta/dados">Ver, baixar ou excluir meus dados</Link></p>
      </footer>
    </article>
  </main>;
}
