import "server-only";
import { db } from "@/lib/db";
import { lireParametres } from "@/modules/parametres/parametres";
import { origineRequete } from "./session";

/**
 * Compte un essai AVANT de le vérifier : il est d'abord noté comme un échec, sous verrou.
 * Des essais envoyés en même temps ne dépassent donc jamais la limite. Mot de passe et second facteur partagent le même compteur.
 */
export async function reserverEssai(phone: string, reason: string, userId?: string): Promise<{ bloque: string } | { id: string }> {
  const p = await lireParametres(), origine = await origineRequete();
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(7213, hashtext(${phone}))`;
    const n = await tx.loginHistory.count({ where: { phone, success: false, createdAt: { gt: new Date(Date.now() - p["connexion.blocage_minutes"] * 60_000) } } });
    if (n >= p["connexion.essais_max"]) return { bloque: `Trop d'essais. Pour protéger le compte, réessayez dans ${p["connexion.blocage_minutes"]} minutes.` };
    return tx.loginHistory.create({ data: { userId, phone, success: false, reason, ...origine }, select: { id: true } });
  });
}

/** L'essai était bon : il ne compte plus comme un échec. */
export const oublierEssai = (id: string) => db.loginHistory.delete({ where: { id } });
