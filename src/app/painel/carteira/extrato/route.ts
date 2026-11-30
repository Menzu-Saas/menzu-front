import { periodRange, walletCsv } from "@/lib/wallet";
import { requireMember } from "@/server/auth";
import { restaurantAsaasClient } from "@/server/payments/asaas-store";
import { movementsBetween } from "@/server/queries/wallet";

const PERIODS = [7, 30, 90];

/** Statement download (CSV for Excel). OWNER only; reads straight from Asaas. */
export async function GET(request: Request) {
  const { restaurantId } = await requireMember(["OWNER"]);
  const asked = Number(new URL(request.url).searchParams.get("periodo"));
  const days = PERIODS.includes(asked) ? asked : 30;
  const client = await restaurantAsaasClient(restaurantId).catch(() => null);
  if (!client) return new Response("Conta de pagamentos indisponível.", { status: 409 });
  const { start, end } = periodRange(days);
  try {
    const rows = await movementsBetween(client, start, end);
    return new Response(walletCsv(rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="extrato-menzu-${start}-a-${end}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return new Response("Não foi possível gerar o extrato agora.", { status: 502 });
  }
}
