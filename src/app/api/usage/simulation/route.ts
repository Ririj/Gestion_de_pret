import { db } from "@/lib/db";
import { memeOrigine } from "@/lib/origine";
import { jour } from "@/finance";

/** Compteur quotidien et anonyme : ni compte, ni montant, ni adresse ne sont conservés. */
export async function POST(r: Request) {
  if (!memeOrigine(r)) return new Response(null, { status: 403 });
  const id = { day: jour(new Date()), kind: "simulation" };
  await db.usageCounter.upsert({ where: { day_kind: id }, create: { ...id, count: 1 }, update: { count: { increment: 1 } } });
  return new Response(null, { status: 204 });
}
