import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** État du service pour une surveillance extérieure. Ne donne aucun détail : la cause est dans le journal du serveur. */
export async function GET() {
  const entetes = { "Cache-Control": "no-store" };
  try {
    await db.$queryRaw`SELECT 1`;
    return Response.json({ etat: "ok" }, { headers: entetes });
  } catch (e) {
    console.error("Base de données injoignable :", e instanceof Error ? e.message : e);
    return Response.json({ etat: "indisponible" }, { status: 503, headers: entetes });
  }
}
