import "server-only";
import { db } from "@/lib/db";
import { INCLURE_PRET, situation } from "./calcul";

export const TYPES_OPERATION = { DECAISSEMENT: "Prêt reçu", REMBOURSEMENT: "Remboursement", PENALITE: "Pénalité", REMISE: "Réduction", GARANTIE: "Garantie", CORRECTION: "Correction" } as const;
export type TypeOperation = keyof typeof TYPES_OPERATION;
export type LigneOperation = { id: string; type: TypeOperation; date: Date; libelle: string; reference: string; montant: string | null; entrant: boolean | null; recu?: string };

/** Historique d'un client, reconstitué à partir des opérations enregistrées. */
export async function operationsDe(borrowerId: string, f: { type?: string; du?: Date; au?: Date }): Promise<LigneOperation[]> {
  const loan = { borrowerId };
  const [tx, prets, remises, garanties] = await Promise.all([
    db.financialTransaction.findMany({ where: { loan, type: { in: ["DECAISSEMENT", "REMBOURSEMENT", "CORRECTION"] } }, include: { disbursement: true, repayment: true, reverses: true, receipts: true } }),
    db.loan.findMany({ where: { borrowerId, status: { in: ["ACTIF", "SOLDE"] } }, include: INCLURE_PRET }),
    db.discount.findMany({ where: { loan: { borrowerId, status: { in: ["ACTIF", "SOLDE"] } } }, include: { loan: true } }),
    db.guarantee.findMany({ where: { borrowerId }, include: { receipts: true } }),
  ]);
  const lignes: LigneOperation[] = [
    ...tx.map((t) => {
      const recuParClient = (t.reverses?.type ?? t.type) === "DECAISSEMENT";
      const correction = t.type === "CORRECTION";
      return { id: t.id, type: t.type as TypeOperation, date: t.occurredAt, libelle: t.label, reference: t.reference, montant: (t.disbursement ?? t.repayment)?.amount.toString() ?? null, entrant: correction ? !recuParClient : recuParClient, recu: t.receipts[0]?.id };
    }),
    ...prets.map((p) => situation(p)).flatMap((p) => p.echeances.flatMap((e) => e.historiquePenalites.map((h) => ({ id: `${e.id}-${h.numero}`, type: "PENALITE" as const, date: h.date, libelle: `Pénalité de retard, échéance ${e.numero}, période ${h.numero}`, reference: p.reference, montant: h.montant.toString(), entrant: null })))),
    ...remises.map((r) => ({ id: r.id, type: "REMISE" as const, date: r.createdAt, libelle: r.reason, reference: r.loan.reference, montant: r.amount.toString(), entrant: null })),
    ...garanties.flatMap((g) => [
      ...(g.depositedAt ? [{ id: `${g.id}-d`, type: "GARANTIE" as const, date: g.depositedAt, libelle: `Dépôt de garantie : ${g.description}`, reference: g.reference, montant: null, entrant: null, recu: g.receipts.find((r) => r.type === "DEPOT_GARANTIE")?.id }] : []),
      ...(g.returnedAt ? [{ id: `${g.id}-r`, type: "GARANTIE" as const, date: g.returnedAt, libelle: `Restitution : ${g.description}`, reference: g.reference, montant: null, entrant: null, recu: g.receipts.find((r) => r.type === "RESTITUTION_GARANTIE")?.id }] : []),
    ]),
  ];
  return lignes
    .filter((l) => (!f.type || l.type === f.type) && (!f.du || l.date >= f.du) && (!f.au || l.date < new Date(f.au.getTime() + 86_400_000)))
    .sort((a, b) => b.date.getTime() - a.date.getTime());
}
