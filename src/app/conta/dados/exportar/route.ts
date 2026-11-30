import { getSessionUser } from "@/server/auth";
import { collectAccountData } from "@/server/account-data";

/** Download of everything Menzu keeps about the signed-in person (JSON). */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return new Response("Faça login para baixar seus dados.", { status: 401 });
  const data = await collectAccountData(user);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="meus-dados-menzu-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
