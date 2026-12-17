import { calculerEcheancier, m, somme, type Valeur } from "@/finance";
import type { LoanTier } from "@/generated/prisma/client";
import { db, type Tx } from "@/lib/db";
import { fcfa } from "@/lib/format";
import { soldeDe } from "@/modules/comptabilite/grand-livre";
import { fideliteDe } from "@/modules/fidelite/fidelite";
import { INCLURE_PRET, situation } from "@/modules/prets/calcul";
import { DOCUMENTS, garantieNecessaire, type CodeDocument } from "./libelles";

/** La tranche dépend de la dette totale : elle inclut le capital des prêts en cours. */
export const trancheDe = (total: Valeur, tranches: LoanTier[]) =>
  [...tranches].sort((a, b) => a.position - b.position).find((t) => t.maxAmount === null || m(total).lte(m(t.maxAmount)));

export const PIECES_OBLIGATOIRES: CodeDocument[] = ["CNI_RECTO", "CNI_VERSO", "PHOTO_PROFIL"];
export const PIECES_FACULTATIVES: CodeDocument[] = ["JUSTIFICATIF_DOMICILE", "DOCUMENT_PROFESSIONNEL"];

/** Dernier envoi de chaque type de document. */
export async function derniersDocuments(tx: Tx | typeof db, borrowerId: string) {
  const docs = await tx.identityDocument.findMany({ where: { borrowerId }, orderBy: { createdAt: "desc" }, include: { file: { select: { mimeType: true } } } });
  return new Map((Object.keys(DOCUMENTS) as CodeDocument[]).flatMap((t) => { const d = docs.find((x) => x.type === t); return d ? [[t, d] as const] : []; }));
}

/** Capital déjà prêté ou promis, hors de la demande étudiée. */
export async function detteDe(tx: Tx | typeof db, borrowerId: string, saufDemande?: string) {
  const prets = await tx.loan.findMany({ where: { borrowerId, status: { in: ["ACTIF", "EN_PREPARATION"] }, ...(saufDemande && { applicationId: { not: saufDemande } }) }, include: INCLURE_PRET });
  return somme(prets.map((p) => (p.status === "ACTIF" ? situation(p).capitalRestant : m(p.principal))));
}

export type Condition = { code: "identite" | "email" | "recommandation" | "garantie"; libelle: string; ok: boolean; detail: string };

/**
 * Prépare l'étude d'une demande : conditions de la tranche et repères chiffrés.
 * La note de fiabilité éclaire l'étude sans jamais décider : la personne qui étudie le dossier conclut elle-même.
 */
export async function etudier(tx: Tx | typeof db, id: string, montantAccorde?: number, moisAccordes?: number) {
  const d = await tx.loanApplication.findUniqueOrThrow({ where: { id }, include: { guarantees: true, borrower: { include: { user: true } } } });
  const montant = m(montantAccorde ?? d.approvedAmount ?? d.requestedAmount ?? 0);
  const mois = moisAccordes ?? d.approvedMonths ?? d.durationMonths ?? 1;
  const fidelite = await fideliteDe(tx, d.borrowerId);
  const [tranches, regle, documents, detteActuelle, parrainage, prets, caisse, orange] = await Promise.all([
    tx.loanTier.findMany({ where: { active: true } }), tx.interestRule.findFirst({ where: { active: true } }), derniersDocuments(tx, d.borrowerId), detteDe(tx, d.borrowerId, id),
    tx.referralOtp.findFirst({ where: { usedByBorrowerId: d.borrowerId }, include: { referrer: { include: { user: true } } } }), tx.loan.findMany({ where: { borrowerId: d.borrowerId, status: { in: ["ACTIF", "SOLDE"] } }, include: INCLURE_PRET }),
    soldeDe(tx, "CAISSE"), soldeDe(tx, "ORANGE_MONEY"),
  ]);
  const tranche = trancheDe(montant.plus(detteActuelle), tranches);
  const promis = somme((await tx.loan.findMany({ where: { status: "EN_PREPARATION", applicationId: { not: id } } })).map((x) => m(x.principal)));
  const retenues = d.guarantees.filter((g) => g.status === "ACCEPTEE" || g.status === "CONSERVEE");
  const valeur = somme(retenues.map((g) => m(g.estimatedValue ?? 0)));
  const manque = PIECES_OBLIGATOIRES.filter((t) => documents.get(t)?.status !== "VALIDE");
  const recommande = Boolean(parrainage || d.referralWaiverNote), garantieRequise = garantieNecessaire(tranche, recommande);
  const parQui = parrainage ? `Par ${parrainage.referrer.user.firstName} ${parrainage.referrer.user.lastName}` : `Dérogation : ${d.referralWaiverNote}`, bien = `Garantie acceptée, valeur estimée : ${fcfa(valeur)}`;
  const conditions: Condition[] = [
    { code: "identite", libelle: "Identité vérifiée", ok: manque.length === 0, detail: manque.length ? `À valider : ${manque.map((t) => DOCUMENTS[t].toLowerCase()).join(" ; ")}` : "Carte et photo du visage validées" },
    { code: "email", libelle: "Adresse e-mail confirmée", ok: Boolean(d.borrower.user.emailVerifiedAt), detail: d.borrower.user.emailVerifiedAt ? "Confirmée par code" : "Le client n'a pas confirmé son adresse" },
    ...(tranche?.requiresGuarantee ? [{ code: "garantie" as const, libelle: "Garantie acceptée et évaluée", ok: retenues.length > 0, detail: retenues.length ? `Valeur estimée : ${fcfa(valeur)}` : "Aucune garantie acceptée. Pour ce montant, elle est demandée même avec une recommandation" }]
      : tranche?.requiresReferral ? [{ code: "recommandation" as const, libelle: "Recommandation, ou garantie acceptée", ok: recommande || retenues.length > 0, detail: recommande ? parQui : retenues.length ? bien : "Ni recommandation ni garantie acceptée. Seul un super administrateur peut accorder une dérogation" }] : []),
  ];
  const e = regle && montant.gt(0) && d.repaymentMode ? calculerEcheancier({ capital: montant, taux: regle.rate, modeInteret: regle.mode, modeRemboursement: d.repaymentMode, dureeMois: mois, dateDepart: new Date(), tauxRemise: fidelite.tauxRemise }) : null;
  const situations = prets.map((p) => situation(p));
  const retards = situations.flatMap((s) => s.echeances.filter((x) => x.joursRetard > 0 || s.remboursements.some((r) => r.paidAt && r.allocations.some((a) => a.scheduleId === x.id && Number(a.principal) + Number(a.interest) > 0) && r.paidAt.getTime() >= x.date.getTime() + 86_400_000))).length;
  return {
    demande: d, fidelite, montant, mois, tranche, conditions, garantieRequise, complet: conditions.every((c) => c.ok), dette: detteActuelle, parrainage, documents, valeurGaranties: valeur, echeancier: e,
    disponible: caisse.plus(orange).minus(promis), soldes: situations.filter((s) => s.statut === "SOLDE").length, actifs: situations.filter((s) => s.statut === "ACTIF").length, retards,
  };
}
export type Etude = Awaited<ReturnType<typeof etudier>>;
