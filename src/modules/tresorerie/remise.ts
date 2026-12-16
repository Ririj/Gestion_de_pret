import { calculerEcheancier, jour, m } from "@/finance";
import { Refus } from "@/lib/action";
import { auditer } from "@/lib/audit";
import type { Tx } from "@/lib/db";
import { fcfa } from "@/lib/format";
import { contrePasser, enregistrerOperation, nouvelleReference, soldeDe, verrouTresorerie } from "@/modules/comptabilite/grand-livre";
import { changerStatut, refuserSonDossier, verrouillerDemande } from "@/modules/demandes/statuts";
import { notifier } from "@/modules/notifications/notifier";

/** Documents signés et garantie déposée. À vérifier avant de déranger le client, puis de nouveau à la confirmation. */
export function verifierDossier(loan: { contracts: { status: string; signedAt: Date | null }[]; debtAcks: { status: string }[]; guarantees: { status: string }[] }, conditions: unknown): Date {
  const signature = loan.contracts.find((c) => c.status === "SIGNE")?.signedAt;
  if (!signature || loan.debtAcks.some((c) => c.status !== "SIGNE")) throw new Refus("Les documents du prêt ne sont pas tous signés.");
  if ((conditions as { garantie?: boolean } | null)?.garantie && !loan.guarantees.some((g) => g.status === "CONSERVEE")) throw new Refus("La garantie n'a pas encore été déposée. L'administration doit enregistrer son dépôt avant la remise.");
  return signature;
}

/**
 * Enregistre une remise qui a réellement eu lieu : opération comptable, reçu, activation du prêt et départ de l'échéancier.
 * Tout réussit ou rien n'est enregistré.
 */
export async function confirmerRemise(tx: Tx, id: string, v: { date: Date; externalRef?: string; proofFileId?: string }, acteurId: string) {
  const { loan: lien } = await tx.disbursement.findUniqueOrThrow({ where: { id }, select: { loan: { select: { applicationId: true } } } });
  const demande = await verrouillerDemande(tx, lien.applicationId);
  refuserSonDossier(demande.borrower.userId, acteurId);
  await verrouTresorerie(tx);
  const d = await tx.disbursement.findUniqueOrThrow({ where: { id }, include: { loan: { include: { terms: true, contracts: true, debtAcks: true, guarantees: true } } } });
  const especes = d.channel === "ESPECES";
  if (!["EN_ATTENTE", "EN_PREPARATION", "AGENT_AFFECTE", "PROGRAMMEE", "EFFECTUEE"].includes(d.status) || demande.status !== "EN_ATTENTE_DECAISSEMENT" || d.loan.status !== "EN_PREPARATION") throw new Refus("Cette remise a déjà été traitée ou annulée.");
  const signature = verifierDossier(d.loan, demande.conditions);
  if (!d.loan.terms) throw new Error("Prêt sans conditions.");
  if (jour(v.date) < jour(signature)) throw new Refus("La remise ne peut pas précéder la signature du contrat.", "date");
  if (especes && !d.agentId) throw new Refus("Affectez d'abord un agent.");
  if (!especes && !v.externalRef) throw new Refus("Indiquez la référence de la transaction.", "reference");

  const compte = especes ? "CAISSE_AGENT" as const : "ORANGE_MONEY" as const, agentId = especes ? d.agentId! : undefined;
  const solde = await soldeDe(tx, compte, agentId);
  if (solde.lt(m(d.amount))) throw new Refus(`Solde insuffisant : ${fcfa(solde)} ${especes ? "détenus par l'agent" : "sur le compte Orange Money"}. Enregistrez d'abord le mouvement de fonds.`);
  if (v.externalRef && (await tx.disbursement.count({ where: { status: "CONFIRMEE", externalRef: { equals: v.externalRef, mode: "insensitive" } } }))) throw new Refus("Cette référence est déjà utilisée pour une autre remise.", "reference");

  const t = d.loan.terms;
  const e = calculerEcheancier({ capital: d.loan.principal, taux: t.interestRate, modeInteret: t.interestMode, modeRemboursement: t.repaymentMode, dureeMois: t.durationMonths, dateDepart: v.date, tauxRemise: t.discountRate });
  if (!e.interets.eq(m(t.totalInterest))) throw new Error("L'échéancier ne correspond pas au contrat signé.");
  await tx.repaymentSchedule.createMany({ data: e.echeances.map((x) => ({ loanId: d.loanId, number: x.numero, dueDate: x.date, principalDue: x.capital.toString(), interestDue: x.interet.toString() })) });
  await tx.disbursement.update({ where: { id }, data: { status: "CONFIRMEE", completedAt: v.date, externalRef: v.externalRef, ...(v.proofFileId && { proofFileId: v.proofFileId }) } });
  await tx.loan.update({ where: { id: d.loanId }, data: { status: "ACTIF", disbursedAt: v.date } });
  const op = await enregistrerOperation(tx, {
    type: "DECAISSEMENT", libelle: `Remise du prêt ${d.loan.reference}`, date: v.date, loanId: d.loanId, disbursementId: id, auteurId: acteurId,
    lignes: [{ compte: "CREANCES_CAPITAL", sens: "DEBIT", montant: d.amount }, { compte, sens: "CREDIT", montant: d.amount, agentId }],
  });
  const recu = await tx.receipt.create({ data: { reference: await nouvelleReference(tx, "RE"), type: "DECAISSEMENT", transactionId: op.id } });
  await changerStatut(tx, demande, "DECAISSE", acteurId);
  await auditer({ auteur: acteurId, action: "remise.confirmee", type: "Disbursement", id, details: { canal: d.channel, recu: recu.reference } }, tx);
  await notifier(tx, demande.borrower.userId, "Votre argent vous a été remis", "Votre reçu et vos dates de remboursement sont disponibles.", `/client/prets/${d.loanId}`);
  return recu;
}

/** Annule une remise enregistrée par erreur, tant qu'aucun remboursement n'a été confirmé. */
export async function corrigerRemise(tx: Tx, loanId: string, motif: string, acteurId: string) {
  const { applicationId } = await tx.loan.findUniqueOrThrow({ where: { id: loanId }, select: { applicationId: true } });
  const demande = await verrouillerDemande(tx, applicationId);
  refuserSonDossier(demande.borrower.userId, acteurId);
  await verrouTresorerie(tx);
  const d = await tx.disbursement.findFirst({ where: { loanId, status: "CONFIRMEE" }, include: { transactions: { where: { type: "DECAISSEMENT", reversedBy: null } }, loan: true } });
  if (!d || d.transactions.length !== 1 || d.loan.status !== "ACTIF") throw new Refus("Ce prêt n'a pas de remise à corriger.");
  if (await tx.repayment.count({ where: { loanId, status: "CONFIRME" } })) throw new Refus("Corrigez d'abord les remboursements de ce prêt.");
  if (await tx.repaymentAllocation.count({ where: { schedule: { loanId } } })) throw new Refus("Ce prêt a déjà reçu des paiements : sa remise ne peut plus être annulée.");
  await contrePasser(tx, d.transactions[0]!.id, `Correction de la remise du prêt ${d.loan.reference}`, acteurId);
  await tx.disbursement.update({ where: { id: d.id }, data: { status: "ANNULEE" } });
  await tx.repaymentSchedule.deleteMany({ where: { loanId } });
  await tx.loan.update({ where: { id: loanId }, data: { status: "EN_PREPARATION", disbursedAt: null } });
  await changerStatut(tx, demande, "EN_ATTENTE_DECAISSEMENT", acteurId, motif);
  await notifier(tx, demande.borrower.userId, "Votre dossier a été corrigé", "La remise de votre prêt a été annulée. Choisissez de nouveau comment recevoir votre argent.", `/client/demandes/${demande.id}`);
}
