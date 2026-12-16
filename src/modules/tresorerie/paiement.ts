import { affecterPaiement, jour, m, soldeAnticipe, somme, ZERO } from "@/finance";
import type { LedgerAccountCode } from "@/generated/prisma/client";
import { Refus } from "@/lib/action";
import { auditer } from "@/lib/audit";
import type { Tx } from "@/lib/db";
import { fcfa } from "@/lib/format";
import { contrePasser, enregistrerOperation, nouvelleReference, verrouTresorerie } from "@/modules/comptabilite/grand-livre";
import { refuserSonDossier } from "@/modules/demandes/statuts";
import { enregistrerScore } from "@/modules/fidelite/fidelite";
import { notifier } from "@/modules/notifications/notifier";
import { dues, INCLURE_PRET, situation, type PretBrut } from "@/modules/prets/calcul";

/**
 * Ce qu'un paiement reçu à une date donnée va régler. Aucune écriture : sert à l'aperçu et à la confirmation.
 * Un paiement égal au solde anticipé clôture le prêt et annule les intérêts des mois non entamés.
 */
export function ventiler(p: PretBrut, montant: number, date: Date) {
  const s = situation(p, date), d = dues(s), solde = soldeAnticipe(d, jour(date));
  if (m(montant).gt(solde.total)) return { ok: false as const, solde };
  const cloture = m(montant).eq(solde.total);
  const annules = new Map(cloture ? d.filter((e) => e.debutPeriode >= jour(date)).map((e) => [e.id, e.interetDu] as const) : []);
  const { affectations } = affecterPaiement(montant, d.map((e) => (annules.has(e.id) ? { ...e, interetDu: 0 } : e)));
  return { ok: true as const, solde, cloture, annules, affectations, capital: somme(affectations.map((a) => a.capital)), interets: somme(affectations.map((a) => a.interet)), penalites: somme(affectations.map((a) => a.penalite)) };
}

export async function verrouillerPret(tx: Tx, loanId: string) {
  await tx.$queryRaw`SELECT 1 FROM "Loan" WHERE "id" = ${loanId}::uuid FOR UPDATE`;
  const p = await tx.loan.findUnique({ where: { id: loanId }, include: { ...INCLURE_PRET, borrower: true } });
  if (!p) throw new Refus("Ce prêt n'existe pas.");
  return p;
}

type Compte = { code: Extract<LedgerAccountCode, "CAISSE" | "ORANGE_MONEY" | "CAISSE_AGENT">; agentId?: string };
type Confirmation = { montant: number; date: Date; compte: Compte; externalRef?: string };

/**
 * Confirme un paiement déjà déclaré, après vérification humaine : soldes, échéancier, grand livre, reçu et notification
 * sont enregistrés ensemble. `date` est la date réelle du paiement, pas celle de la vérification.
 */
export async function confirmerPaiement(tx: Tx, id: string, v: Confirmation, acteurId: string | null) {
  const { loanId } = await tx.repayment.findUniqueOrThrow({ where: { id }, select: { loanId: true } });
  const p = await verrouillerPret(tx, loanId);
  if (acteurId) refuserSonDossier(p.borrower.userId, acteurId);
  const r = await tx.repayment.findUniqueOrThrow({ where: { id } });
  if (!["EN_ATTENTE", "EN_VERIFICATION", "DOUBLON", "INTROUVABLE"].includes(r.status)) throw new Refus("Ce paiement a déjà été traité.");
  if (p.status !== "ACTIF" || !p.disbursedAt) throw new Refus("Ce prêt n'attend pas de paiement.");
  if (jour(v.date) < jour(p.disbursedAt) || jour(v.date) > jour(new Date())) throw new Refus("La date du paiement doit être comprise entre la remise du prêt et aujourd'hui.", "date");
  if (r.channel === "ORANGE_MONEY") {
    if (!v.externalRef) throw new Refus("Indiquez la référence vérifiée.", "reference");
    // L'index unique de la base empêche aussi deux confirmations simultanées.
    if (await tx.repayment.count({ where: { id: { not: id }, status: "CONFIRME", channel: "ORANGE_MONEY", externalRef: { equals: v.externalRef, mode: "insensitive" } } })) throw new Refus("Cette référence a déjà servi à confirmer un autre paiement.", "reference");
  }
  const x = ventiler(p, v.montant, v.date);
  if (!x.ok) throw new Refus(`Ce montant dépasse ce qui restait dû à cette date (${fcfa(x.solde.total)}). Enregistrez ce montant au maximum et rendez la différence au client.`, "montant");

  await tx.repayment.update({ where: { id }, data: { status: "CONFIRME", amount: v.montant, declaredAmount: r.declaredAmount ?? r.amount, externalRef: v.externalRef, paidAt: v.date, confirmedAt: new Date() } });
  for (const e of p.schedule) {
    const a = x.affectations.find((y) => y.echeanceId === e.id), annule = x.annules.get(e.id);
    if (!a && !annule) continue;
    const capital = m(e.principalPaid).plus(a?.capital ?? ZERO), interet = m(e.interestPaid).plus(a?.interet ?? ZERO), annuleTotal = m(e.interestWaived).plus(annule ?? ZERO);
    if (a) await tx.repaymentAllocation.create({ data: { repaymentId: id, scheduleId: e.id, interest: a.interet.toString(), principal: a.capital.toString(), penalty: a.penalite.toString() } });
    const reglee = capital.eq(m(e.principalDue)) && interet.plus(annuleTotal).eq(m(e.interestDue));
    await tx.repaymentSchedule.update({ where: { id: e.id }, data: { principalPaid: capital.toString(), interestPaid: interet.toString(), interestWaived: annuleTotal.toString(), penaltyPaid: m(e.penaltyPaid).plus(a?.penalite ?? ZERO).toString(), status: reglee ? "PAYEE" : "PARTIELLE" } });
  }
  const annules = somme([...x.annules.values()]);
  if (annules.gt(0)) await tx.discount.create({ data: { loanId, amount: annules.toString(), reason: "Intérêts annulés par remboursement anticipé" } });
  if (x.cloture) await tx.loan.update({ where: { id: loanId }, data: { status: "SOLDE", settledAt: v.date } });
  const op = await enregistrerOperation(tx, {
    type: "REMBOURSEMENT", libelle: `Remboursement du prêt ${p.reference}`, date: v.date, loanId, repaymentId: id, auteurId: acteurId ?? undefined,
    lignes: [{ compte: v.compte.code, sens: "DEBIT", montant: v.montant, agentId: v.compte.agentId }, { compte: "CREANCES_CAPITAL", sens: "CREDIT", montant: x.capital }, { compte: "PRODUITS_INTERETS", sens: "CREDIT", montant: x.interets }, { compte: "PRODUITS_PENALITES", sens: "CREDIT", montant: x.penalites }],
  });
  const recu = await tx.receipt.create({ data: { reference: await nouvelleReference(tx, "RE"), type: "REMBOURSEMENT", transactionId: op.id } });
  await auditer({ auteur: acteurId, action: "paiement.confirme", type: "Repayment", id, details: { recu: recu.reference, cloture: x.cloture } }, tx);
  await enregistrerScore(tx, p.borrowerId);
  await notifier(tx, p.borrower.userId, x.cloture ? "Votre prêt est entièrement remboursé" : "Votre paiement est confirmé", x.cloture ? "Merci. Votre reçu est disponible. Si vous avez déposé une garantie, nous organiserons sa restitution." : "Votre reçu est disponible et votre échéancier est à jour.", `/client/prets/${loanId}`);
  return { recu, cloture: x.cloture };
}

/** Annule un paiement confirmé par erreur : opération inverse, échéances rétablies, trace conservée. Du plus récent au plus ancien. */
export async function corrigerPaiement(tx: Tx, id: string, motif: string, acteurId: string) {
  const { loanId } = await tx.repayment.findUniqueOrThrow({ where: { id }, select: { loanId: true } });
  const p = await verrouillerPret(tx, loanId);
  refuserSonDossier(p.borrower.userId, acteurId);
  await verrouTresorerie(tx);
  const r = await tx.repayment.findUniqueOrThrow({ where: { id }, include: { allocations: true, transactions: { where: { type: "REMBOURSEMENT", reversedBy: null } } } });
  if (r.status !== "CONFIRME" || r.transactions.length !== 1) throw new Refus("Ce paiement n'est pas confirmé ou a déjà été corrigé.");
  if (await tx.repayment.count({ where: { loanId, status: "CONFIRME", confirmedAt: { gt: r.confirmedAt! } } })) throw new Refus("Un paiement a été confirmé après celui-ci. Corrigez d'abord le plus récent.");
  await contrePasser(tx, r.transactions[0]!.id, `Correction du paiement ${r.reference}`, acteurId);
  await tx.repayment.update({ where: { id }, data: { status: "CORRIGE", reviewNote: motif } });
  for (const e of p.schedule) {
    const a = r.allocations.find((y) => y.scheduleId === e.id);
    const capital = m(e.principalPaid).minus(a ? m(a.principal) : ZERO), interet = m(e.interestPaid).minus(a ? m(a.interest) : ZERO);
    if (!a && m(e.interestWaived).isZero()) continue;
    // Des intérêts annulés le sont toujours par le dernier paiement, celui qui a soldé le prêt.
    await tx.repaymentSchedule.update({ where: { id: e.id }, data: { principalPaid: capital.toString(), interestPaid: interet.toString(), interestWaived: 0, penaltyPaid: m(e.penaltyPaid).minus(a ? m(a.penalty) : ZERO).toString(), status: capital.eq(m(e.principalDue)) && interet.eq(m(e.interestDue)) ? "PAYEE" : capital.plus(interet).gt(0) ? "PARTIELLE" : "A_VENIR" } });
  }
  const annules = somme(p.schedule.map((e) => m(e.interestWaived)));
  if (annules.gt(0)) await tx.discount.create({ data: { loanId, amount: annules.neg().toString(), reason: "Correction : intérêts de nouveau dus" } });
  if (p.status === "SOLDE") await tx.loan.update({ where: { id: loanId }, data: { status: "ACTIF", settledAt: null } });
  await enregistrerScore(tx, p.borrowerId);
  await notifier(tx, p.borrower.userId, "Un paiement a été corrigé", "Consultez votre prêt pour voir la situation à jour. Contactez-nous pour toute question.", `/client/prets/${loanId}`);
}
