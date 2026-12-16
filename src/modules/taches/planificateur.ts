import { db } from "@/lib/db";
import { actualiserScores, envoyerRappels } from "@/modules/notifications/rappels";

const PERIODE = 30 * 60_000;
const global_ = globalThis as unknown as { taches?: boolean };

/** Exécute les tâches régulières. Un verrou évite que deux serveurs les lancent ensemble. */
export async function executerTaches() {
  await db.$transaction(async (tx) => {
    const [v] = await tx.$queryRaw<{ ok: boolean }[]>`SELECT pg_try_advisory_xact_lock(7212) AS ok`;
    if (!v?.ok) return;
    const n = await envoyerRappels();
    await actualiserScores();
    if (n) console.log(`Rappels d'échéance créés : ${n}`);
  }, { timeout: 300_000, maxWait: 10_000 });
}

/** Lancé avec le serveur : une première fois après le démarrage, puis toutes les 30 minutes. */
export function planifier() {
  if (global_.taches) return;
  global_.taches = true;
  const passer = () => executerTaches().catch((e) => console.error("Tâches régulières en échec :", e instanceof Error ? e.message : e));
  setTimeout(passer, 5_000);
  setInterval(passer, PERIODE);
}
