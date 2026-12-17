import { calculerEcheancier } from "@/finance";
import { Refus } from "@/lib/action";
import { db, type Tx } from "@/lib/db";
import { contrat, figer, reconnaissance } from "@/modules/contrats/contenu";
import { nouvelleReference } from "@/modules/comptabilite/grand-livre";
import { notifier } from "@/modules/notifications/notifier";
import type { Permission } from "@/modules/auth/permissions";
import { lireParametres } from "@/modules/parametres/parametres";
import { etudier } from "./etude";
import { reponses } from "./etapes";
import { changerStatut, refuserSonDossier, verrouillerDemande } from "./statuts";

export type Acteur = { id: string; permissions: Set<string> };
const peut = (a: Acteur, p: Permission) => a.permissions.has(p);

/**
 * Accord d'un prêt. Vérifie de nouveau toutes les conditions de la tranche, puis fige les règles du jour dans le contrat.
 * Renvoie « transmis » si la tranche demande l'accord du super administrateur.
 */
export async function approuver(tx: Tx, id: string, v: { montant: number; mois: number; note: string }, acteur: Acteur): Promise<"approuve" | "transmis"> {
  const d = await verrouillerDemande(tx, id);
  refuserSonDossier(d.borrower.userId, acteur.id);
  if (d.status !== "EN_EXAMEN" && d.status !== "EN_ATTENTE_VALIDATION") throw new Refus("Cette demande n'est pas à l'étude.");
  const regle = await tx.interestRule.findFirst({ where: { active: true } });
  const penalite = await tx.penaltyRule.findFirst({ where: { active: true } });
  if (!regle || !penalite || !d.repaymentMode) throw new Refus("Les règles d'intérêt ou de pénalité ne sont pas configurées.");
  if (v.montant > Number(d.requestedAmount)) throw new Refus("Le montant accordé ne peut pas dépasser le montant demandé.", "montant");
  if (v.montant < Number(regle.minAmount) || v.montant > Number(regle.maxAmount)) throw new Refus("Ce montant est hors des limites autorisées.", "montant");
  if (v.mois < regle.minMonths || v.mois > regle.maxMonths) throw new Refus(`Choisissez entre ${regle.minMonths} et ${regle.maxMonths} mois.`, "mois");
  if (!regle.repaymentModes.includes(d.repaymentMode)) throw new Refus("Ce mode de remboursement n'est plus proposé. Demandez au client de refaire sa demande.");

  const etude = await etudier(tx, id, v.montant, v.mois);
  if (!etude.tranche) throw new Refus("Aucune tranche de prêt ne correspond à ce montant.");
  const manque = etude.conditions.filter((c) => !c.ok);
  if (manque.length) throw new Refus(`Condition non remplie : ${manque.map((c) => c.libelle.toLowerCase()).join(", ")}.`);
  if (etude.tranche.requiresSuperAdmin && !peut(acteur, "prets.approuver_superieur")) {
    if (d.status === "EN_ATTENTE_VALIDATION") throw new Refus("Ce dossier attend déjà l'accord du super administrateur.");
    await changerStatut(tx, d, "EN_ATTENTE_VALIDATION", acteur.id, v.note, { approvedAmount: v.montant, approvedMonths: v.mois });
    return "transmis";
  }
  if (!peut(acteur, "prets.approuver")) throw new Refus("Vous n'avez pas le droit d'approuver un prêt.");

  const e = calculerEcheancier({ capital: v.montant, taux: regle.rate, modeInteret: regle.mode, modeRemboursement: d.repaymentMode, dureeMois: v.mois, dateDepart: new Date(), tauxRemise: etude.fidelite.tauxRemise });
  const p = await lireParametres();
  const u = d.borrower.user, e1 = reponses(d.answers).e1 ?? {};
  const loan = await tx.loan.create({
    data: {
      reference: await nouvelleReference(tx, "PR"), borrowerId: d.borrowerId, applicationId: d.id, principal: v.montant,
      terms: { create: { interestRuleId: regle.id, penaltyRuleId: penalite.id, interestMode: regle.mode, interestRate: regle.rate, durationMonths: v.mois, repaymentMode: d.repaymentMode, totalInterest: e.interets.toString(), discountRate: etude.fidelite.tauxRemise.toString(), discountAmount: e.remise.toString(), annualRate: e.tauxAnnuel.toString(), penaltyRate: penalite.rate, penaltyPeriodDays: penalite.periodDays, penaltyGraceDays: penalite.graceDays, penaltyCapRate: penalite.capRate } },
    },
  });
  if (e.remise.gt(0)) await tx.discount.create({ data: { loanId: loan.id, ruleId: etude.fidelite.motifRemise === "client fidèle" ? etude.fidelite.regle!.id : null, amount: e.remise.toString(), reason: `Réduction ${etude.fidelite.motifRemise} sur les intérêts` } });
  await tx.guarantee.updateMany({ where: { applicationId: d.id, status: { in: ["ACCEPTEE", "CONSERVEE"] } }, data: { loanId: loan.id } });
  const garanties = await tx.guarantee.findMany({ where: { loanId: loan.id } });
  const base = {
    preteur: { nom: p["entreprise.nom"], adresse: p["contact.adresse"], telephone: p["contact.telephone"] },
    emprunteur: { nom: `${u.firstName} ${u.lastName}`, naissance: e1.naissance ?? "", adresse: [d.borrower.address, u.district, u.city].filter(Boolean).join(", "), telephone: u.phone },
    e, motifRemise: etude.fidelite.motifRemise, mois: v.mois, modeInteret: regle.mode, taux: regle.rate, penalite, garanties: garanties.map((g) => ({ reference: g.reference, description: g.description, proprietaire: g.ownerName })),
  };
  const reference = await nouvelleReference(tx, "CT");
  await tx.contract.create({ data: { reference, loanId: loan.id, status: "A_SIGNER", ...figer(contrat({ ...base, reference })) } });
  if (etude.tranche.requiresDebtAcknowledgment) {
    const r = await nouvelleReference(tx, "RD");
    await tx.debtAcknowledgment.create({ data: { reference: r, loanId: loan.id, status: "A_SIGNER", ...figer(reconnaissance({ ...base, reference: r })) } });
  }
  const t = etude.tranche;
  await changerStatut(tx, d, "APPROUVE", acteur.id, v.note, { approvedAmount: v.montant, approvedMonths: v.mois, decidedAt: new Date(), decisionNote: v.note, conditions: { tranche: t.label, recommandation: t.requiresReferral, garantie: etude.garantieRequise, dette: t.requiresDebtAcknowledgment, super: t.requiresSuperAdmin } });
  await notifier(tx, d.borrower.userId, "Votre demande est acceptée", "Consultez l'offre et dites-nous comment vous souhaitez recevoir votre argent.", `/client/demandes/${d.id}`);
  return "approuve";
}

/** Abandon avant la remise de l'argent. Les garanties déjà déposées restent à restituer. */
export async function annuler(tx: Tx, id: string, acteurId: string, note: string) {
  const d = await verrouillerDemande(tx, id);
  if (d.loan && (await tx.disbursement.count({ where: { loanId: d.loan.id, status: { in: ["EFFECTUEE", "CONFIRMEE"] } } }))) throw new Refus("L'argent a déjà été remis : ce dossier ne peut plus être annulé.");
  await changerStatut(tx, d, "ANNULE", acteurId, note);
  if (d.loan) {
    await tx.loan.update({ where: { id: d.loan.id }, data: { status: "ANNULE" } });
    await tx.disbursement.updateMany({ where: { loanId: d.loan.id, status: { notIn: ["ANNULEE", "CONFIRMEE"] } }, data: { status: "ANNULEE" } });
    const nonSigne = { where: { loanId: d.loan.id, status: { not: "SIGNE" as const } }, data: { status: "ANNULE" as const } };
    await tx.contract.updateMany(nonSigne);
    await tx.debtAcknowledgment.updateMany(nonSigne);
  }
  return d;
}

export const demandeEnCours = (borrowerId: string) => db.loanApplication.findFirst({ where: { borrowerId, status: { notIn: ["REFUSE", "DECAISSE", "ANNULE"] } }, include: { guarantees: { include: { documents: true } } } });
