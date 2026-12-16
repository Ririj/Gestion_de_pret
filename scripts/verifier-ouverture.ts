/** Contrôle avant l'ouverture au public : `npm run verifier:ouverture`. Lecture seule. */
import "dotenv/config";
import { db } from "@/lib/db";
import { controlerOuverture } from "@/modules/ouverture/controles";

const SIGNES = { ok: "[ OK ]", attention: "[ !! ]", bloquant: "[ NON ]" };
try {
  const r = await controlerOuverture(process.env);
  for (const c of r) console.log(`${SIGNES[c.etat].padEnd(8)}${c.sujet} : ${c.detail}`);
  const n = r.filter((c) => c.etat === "bloquant").length;
  console.log(n ? `\n${n} point(s) à régler avant d'ouvrir au public.` : "\nAucun point technique bloquant.");
  console.log("À vérifier vous-même : autorisation d'exercer le crédit, relecture des contrats et des conditions par un juriste, déclaration des données personnelles.");
  process.exitCode = n ? 1 : 0;
} catch (e) {
  console.error("Contrôle impossible :", e instanceof Error ? e.message : e);
  process.exitCode = 2;
} finally {
  await db.$disconnect();
}
