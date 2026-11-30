import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Download, TrendingDown, TrendingUp } from "lucide-react";
import { ActivatePixButton } from "@/components/wallet/activate-pix-button";
import { AsaasAccountForm } from "@/components/wallet/asaas-account-form";
import { WithdrawDialog } from "@/components/wallet/withdraw-dialog";
import { PageHeader } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/money";
import { periodRange, summarizeMovements, type Movement } from "@/lib/wallet";
import { pixKeyState, type PixKeyState } from "@/server/payments/asaas-pix-key";
import { requireMember } from "@/server/auth";
import { restaurantAsaasClient } from "@/server/payments/asaas-store";
import { asaasEnvironment } from "@/server/payments/asaas-security";
import { movementsBetween, movementsPage, payoutAccount } from "@/server/queries/wallet";

export const metadata = { title: "Carteira" };
export const dynamic = "force-dynamic";

const PERIODS = [7, 30, 90];
const day = (iso: string) => { const [y, m, d] = iso.slice(0, 10).split("-"); return `${d}/${m}/${y.slice(2)}`; };

/** Wallet: balance, money in and out, result vs the previous period, paginated statement, CSV and withdrawals. OWNER only. */
export default async function WalletPage({ searchParams }: { searchParams: Promise<{ pagina?: string; periodo?: string }> }) {
  const [{ restaurantId }, query] = await Promise.all([requireMember(["OWNER"]), searchParams]);
  const days = PERIODS.includes(Number(query.periodo)) ? Number(query.periodo) : 30;
  const page = Math.max(1, Math.min(200, Number.parseInt(query.pagina ?? "1", 10) || 1));
  const range = periodRange(days);

  let sandbox = true;
  let hasAccount = false;
  let pix: PixKeyState | null = null;
  let balance: number | null = null;
  let summary: ReturnType<typeof summarizeMovements> | null = null;
  let rows: Movement[] = [];
  let hasMore = false;
  let failed = false;
  try {
    sandbox = asaasEnvironment() === "sandbox";
    const client = await restaurantAsaasClient(restaurantId);
    if (client) {
      hasAccount = true;
      const [p, b, current, previous, list] = await Promise.all([
        pixKeyState(client),
        client.getBalanceCents(),
        movementsBetween(client, range.start, range.end),
        movementsBetween(client, range.prevStart, range.prevEnd),
        movementsPage(client, page, range.start, range.end),
      ]);
      pix = p; balance = b; summary = summarizeMovements(current, previous); rows = list.rows; hasMore = list.hasMore;
    }
  } catch {
    failed = true;
  }
  const account = hasAccount ? await payoutAccount(restaurantId) : null;
  const href = (next: { pagina?: number; periodo?: number }) => `/painel/carteira?periodo=${next.periodo ?? days}&pagina=${next.pagina ?? 1}`;
  const up = summary && summary.changePct !== null && summary.changePct >= 0;

  return <div className="flex flex-col gap-5.5">
    <PageHeader title="Carteira" description="Saldo, entradas, saídas e saques do seu restaurante." />
    {sandbox && <p role="status" className="rounded-xl border border-line bg-surface-muted p-3.5 text-body-sm">Ambiente de testes do Asaas: valores sem movimentação real.</p>}
    {!hasAccount && !failed && <section className="rounded-3xl border border-line bg-surface p-6">
      <h2 className="mb-1 text-subheading">Conta de pagamentos</h2>
      <p className="mb-4 text-body-sm text-ink-muted">Crie a conta para receber Pix e cartão e ver sua carteira aqui.</p>
      <AsaasAccountForm />
    </section>}
    {failed && <p role="alert" className="mz-shake rounded-xl bg-danger-soft p-4 text-body-sm text-danger">Não foi possível consultar sua carteira agora. Tente novamente em instantes.</p>}
    {pix !== null && pix !== "ACTIVE" && <section className="rounded-3xl border border-line bg-surface p-6">
      <h2 className="mb-2 text-subheading">Pix ainda não está ativo</h2>
      <p role="status" className="mb-4 text-body-sm text-ink-muted">{pix === "PENDING"
        ? "A chave Pix está em ativação no Asaas. Enquanto isso, os clientes não conseguem pagar por Pix."
        : "Sem uma chave Pix, os clientes não conseguem pagar por Pix. Ative para criar uma chave aleatória."}</p>
      <ActivatePixButton />
    </section>}

    {hasAccount && <>
      <section className="mz-enter grid gap-4 lg:grid-cols-[1.3fr_2fr]">
        <div className="flex flex-col justify-between gap-5 rounded-3xl bg-inverse p-6 text-white">
          <div>
            <p className="text-body-sm text-white/70">Saldo disponível</p>
            <p className="mt-1 text-4xl font-extrabold tracking-tight tabular-nums">{balance === null ? "—" : formatMoney(balance)}</p>
            <p className="mt-1 text-caption text-white/60">Recebíveis ainda não liquidados não entram no disponível.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <WithdrawDialog balanceCents={balance} account={account} />
            {account && <span className="text-caption text-white/70">Recebe em {account.hint}</span>}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { label: "Entradas", value: summary?.incomeCents ?? 0, icon: ArrowDownLeft, tone: "text-success" },
            { label: "Saídas", value: -(summary?.expensesCents ?? 0), icon: ArrowUpRight, tone: "text-danger" },
            { label: (summary?.netCents ?? 0) >= 0 ? "Lucro no período" : "Perda no período", value: summary?.netCents ?? 0, icon: up ? TrendingUp : TrendingDown, tone: (summary?.netCents ?? 0) >= 0 ? "text-success" : "text-danger" },
          ].map(({ label, value, icon: Icon, tone }, i) => <div key={label} className="mz-enter flex flex-col gap-2 rounded-3xl border border-line bg-surface p-5" style={{ ["--i" as string]: i + 1 }}>
            <span className={cn("inline-flex size-9 items-center justify-center rounded-xl bg-surface-muted", tone)}><Icon size={18} aria-hidden /></span>
            <span className="text-body-sm text-ink-muted">{label}</span>
            <span className={cn("text-2xl font-extrabold tabular-nums", tone)}>{formatMoney(value)}</span>
            {i === 2 && summary?.changePct !== null && summary && <span className={cn("text-caption font-bold", up ? "text-success" : "text-danger")}>{up ? "▲ Alta" : "▼ Baixa"} de {Math.abs(summary.changePct)}% sobre os {days} dias anteriores</span>}
          </div>)}
        </div>
      </section>

      <section className="rounded-3xl border border-line bg-surface p-5 sm:p-6" aria-labelledby="mov">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 id="mov" className="text-subheading">Movimentações</h2>
          <div className="flex flex-wrap items-center gap-2">
            <nav aria-label="Período" className="flex rounded-full bg-surface-muted p-1">
              {PERIODS.map((d) => <Link key={d} href={href({ periodo: d })} aria-current={d === days ? "page" : undefined}
                className={cn("rounded-full px-3 py-1.5 text-body-sm font-bold transition-colors", d === days ? "bg-surface text-ink shadow-sm" : "text-ink-muted hover-fine:text-ink")}>{d} dias</Link>)}
            </nav>
            <a href={`/painel/carteira/extrato?periodo=${days}`} className="mz-press inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line px-3.5 text-body-sm font-bold hover-fine:bg-surface-muted" download>
              <Download size={16} aria-hidden /> Baixar extrato
            </a>
          </div>
        </div>
        {rows.length ? <ul className="flex flex-col divide-y divide-line">
          {rows.map((item, i) => <li key={item.id} className="mz-enter flex items-center justify-between gap-3 py-3" style={{ ["--i" as string]: i }}>
            <span className="flex min-w-0 items-center gap-3">
              <span className={cn("inline-flex size-9 shrink-0 items-center justify-center rounded-xl", item.value >= 0 ? "bg-success-soft text-success" : "bg-danger-soft text-danger")}>
                {item.value >= 0 ? <ArrowDownLeft size={16} aria-hidden /> : <ArrowUpRight size={16} aria-hidden />}
              </span>
              <span className="min-w-0"><span className="block truncate text-body-sm font-semibold">{item.description || item.type}</span><span className="text-caption text-ink-muted">{day(item.date)}</span></span>
            </span>
            <span className={cn("shrink-0 font-bold tabular-nums", item.value >= 0 ? "text-success" : "text-ink")}>{item.value >= 0 ? "+" : "−"} {formatMoney(Math.abs(Math.round(item.value * 100)))}</span>
          </li>)}
        </ul> : <p className="py-6 text-center text-body-sm text-ink-muted">Nenhuma movimentação nos últimos {days} dias.</p>}
        {(page > 1 || hasMore) && <nav aria-label="Páginas" className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-4 text-body-sm">
          {page > 1 ? <Link className="mz-press rounded-full border border-line px-4 py-2 font-bold hover-fine:bg-surface-muted" href={href({ pagina: page - 1 })}>← Anterior</Link> : <span />}
          <span className="text-ink-muted">Página {page}</span>
          {hasMore ? <Link className="mz-press rounded-full border border-line px-4 py-2 font-bold hover-fine:bg-surface-muted" href={href({ pagina: page + 1 })}>Próxima →</Link> : <span />}
        </nav>}
      </section>
    </>}
  </div>;
}
