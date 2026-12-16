import "server-only";
import { soldeAnticipe } from "@/finance";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { debutDuJour, dues, INCLURE_PRET, situation, type Situation } from "./calcul";

export { debutDuJour, type Situation };

export const statutAffiche = (s: Pick<Situation, "statut" | "joursRetard">) => (s.statut === "ACTIF" && s.joursRetard > 0 ? "EN_RETARD" : s.statut);
/** Somme à payer aujourd'hui pour tout solder. */
export const pourSolder = (s: Situation) => soldeAnticipe(dues(s), debutDuJour());

export async function pretsDe(borrowerId: string) {
  return (await db.loan.findMany({ where: { borrowerId, status: { in: ["ACTIF", "SOLDE"] } }, include: INCLURE_PRET, orderBy: { createdAt: "desc" } })).map((p) => situation(p));
}

/** Le propriétaire fait partie de la requête : un identifiant deviné ne donne accès à rien. */
export async function pretDe(borrowerId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const p = await db.loan.findFirst({ where: { id, borrowerId, status: { in: ["ACTIF", "SOLDE"] } }, include: INCLURE_PRET });
  return p && situation(p);
}

export async function situations(where: Prisma.LoanWhereInput) {
  const prets = await db.loan.findMany({ where, include: { ...INCLURE_PRET, borrower: { include: { user: true } } }, orderBy: { createdAt: "desc" } });
  return prets.map((p) => ({ ...situation(p), emprunteur: p.borrower }));
}
