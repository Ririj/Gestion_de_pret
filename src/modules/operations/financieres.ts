import "server-only";
import { z } from "zod";
import { m } from "@/finance";
import type { Prisma } from "@/generated/prisma/client";
import { francs, identifiant, Refus } from "@/lib/action";
import { db, type Tx } from "@/lib/db";
import { enDate, fcfa } from "@/lib/format";
import { enregistrerOperation, soldeDe, verrouTresorerie } from "@/modules/comptabilite/grand-livre";
import { refuserSonDossier, verrouillerDemande } from "@/modules/demandes/statuts";
import { enregistrerScore } from "@/modules/fidelite/fidelite";
import { notifier } from "@/modules/notifications/notifier";
import { situation } from "@/modules/prets/calcul";
import { corrigerPaiement, verrouillerPret } from "@/modules/tresorerie/paiement";
import { corrigerRemise } from "@/modules/tresorerie/remise";
import { definir } from "./definition";

const QUI = { borrower: { include: { user: true } } } as const;
const nom = (b: { user: { firstName: string; lastName: string } }) => `${b.user.firstName} ${b.user.lastName}`;
const COMPTES = { CAISSE: "caisse", ORANGE_MONEY: "compte Orange Money" } as const;
const compte = z.enum(["CAISSE", "ORANGE_MONEY"], "Choisissez un compte.");

const duPret = async (tx: Tx, where: Prisma.LoanWhereInput) => (await tx.loan.findFirst({ where, include: { borrower: true } }))?.borrower.userId;

async function sortieCouverte(tx: Tx, code: "CAISSE" | "ORANGE_MONEY", montant: number) {
  await verrouTresorerie(tx);
  const solde = await soldeDe(tx, code);
  if (solde.lt(montant)) throw new Refus(`Solde insuffisant : ${fcfa(solde)} disponibles (${COMPTES[code]}).`);
}

export const OPERATIONS_FINANCIERES = {
  correction_paiement: definir({
    titre: "Annuler un paiement confirmé par erreur", permission: "corrections.demander", delegation: "corrections.valider", schema: z.object({ paiement: identifiant }), cible: (v) => v.paiement, beneficiaire: (tx, v) => duPret(tx, { repayments: { some: { id: v.paiement } } }),
    async resume(v) {
      const r = await db.repayment.findUnique({ where: { id: v.paiement }, include: { loan: { include: QUI } } });
      return r ? [`Paiement ${r.reference} de ${fcfa(r.amount)}, du ${enDate(r.paidAt)}`, `${nom(r.loan.borrower)}, prêt ${r.loan.reference}`, "Une opération inverse est ajoutée. L'opération d'origine reste visible."] : ["Paiement introuvable"];
    },
    executer: (tx, v, auteur, motif) => corrigerPaiement(tx, v.paiement, motif, auteur),
  }),
  correction_remise: definir({
    titre: "Annuler une remise enregistrée par erreur", permission: "corrections.demander", delegation: "corrections.valider", schema: z.object({ pret: identifiant }), cible: (v) => v.pret, beneficiaire: (tx, v) => duPret(tx, { id: v.pret }),
    async resume(v) {
      const p = await db.loan.findUnique({ where: { id: v.pret }, include: QUI });
      return p ? [`Remise de ${fcfa(p.principal)}, prêt ${p.reference}`, nom(p.borrower), "Le prêt redevient en attente de remise. Possible seulement sans aucun remboursement."] : ["Prêt introuvable"];
    },
    executer: (tx, v, auteur, motif) => corrigerRemise(tx, v.pret, motif, auteur),
  }),
  exoneration: definir({
    titre: "Annuler les pénalités d'une échéance", permission: "corrections.demander", delegation: "corrections.valider", schema: z.object({ echeance: identifiant }), cible: (v) => v.echeance, beneficiaire: (tx, v) => duPret(tx, { schedule: { some: { id: v.echeance } } }),
    async resume(v) {
      const e = await db.repaymentSchedule.findUnique({ where: { id: v.echeance }, include: { loan: { include: QUI } } });
      return e ? [`Échéance ${e.number} du prêt ${e.loan.reference}, prévue le ${enDate(e.dueDate)}`, nom(e.loan.borrower), "Annule les pénalités dues le jour de l'application. D'autres peuvent s'ajouter si le retard continue."] : ["Échéance introuvable"];
    },
    async executer(tx, v, auteur, motif) {
      const { loanId } = await tx.repaymentSchedule.findUniqueOrThrow({ where: { id: v.echeance }, select: { loanId: true } });
      const p = await verrouillerPret(tx, loanId);
      refuserSonDossier(p.borrower.userId, auteur);
      const s = situation(p), e = s.echeances.find((x) => x.id === v.echeance)!;
      if (e.penalite.isZero()) throw new Refus("Cette échéance n'a pas de pénalité à annuler.");
      await tx.penaltyWaiver.create({ data: { scheduleId: e.id, amount: e.penalite.toString(), reason: motif, grantedById: auteur } });
      // Il ne restait que ces pénalités : le prêt est terminé.
      if (p.status === "ACTIF" && s.totalRestant.eq(e.penalite)) await tx.loan.update({ where: { id: loanId }, data: { status: "SOLDE", settledAt: new Date() } });
      await enregistrerScore(tx, p.borrowerId);
      await notifier(tx, p.borrower.userId, "Pénalité annulée", "Consultez votre prêt pour voir la situation à jour.", `/client/prets/${loanId}`);
    },
  }),
  derogation_parrainage: definir({
    titre: "Accepter un dossier sans recommandation", delegation: "prets.approuver_superieur", schema: z.object({ demande: identifiant }), cible: (v) => v.demande, beneficiaire: async (tx, v) => (await tx.loanApplication.findUnique({ where: { id: v.demande }, include: { borrower: true } }))?.borrower.userId,
    async resume(v) {
      const d = await db.loanApplication.findUnique({ where: { id: v.demande }, include: QUI });
      return d ? [`Demande ${d.reference} de ${nom(d.borrower)}`, "Les autres conditions restent obligatoires."] : ["Demande introuvable"];
    },
    async executer(tx, v, auteur, motif) {
      const d = await verrouillerDemande(tx, v.demande);
      refuserSonDossier(d.borrower.userId, auteur);
      if (!["EN_EXAMEN", "EN_ATTENTE_VALIDATION"].includes(d.status)) throw new Refus("Cette demande n'est pas à l'étude.");
      await tx.loanApplication.update({ where: { id: d.id }, data: { referralWaiverNote: motif } });
    },
  }),
  capital: definir({
    titre: "Apporter ou retirer du capital", delegation: "capital.gerer", schema: z.object({ sens: z.enum(["apport", "retrait"], "Choisissez une opération."), compte, montant: francs() }),
    resume: (v) => [`${v.sens === "apport" ? "Apport" : "Retrait"} de ${fcfa(v.montant)}`, `Compte : ${COMPTES[v.compte]}`],
    async executer(tx, v, auteur, motif) {
      const apport = v.sens === "apport";
      if (!apport) {
        await sortieCouverte(tx, v.compte, v.montant);
        if (m(v.montant).gt(await soldeDe(tx, "CAPITAL"))) throw new Refus("Le retrait dépasse le capital apporté. Le retrait des bénéfices n'est pas encore géré.");
      }
      await enregistrerOperation(tx, {
        type: apport ? "APPORT_CAPITAL" : "RETRAIT_CAPITAL", libelle: `${apport ? "Apport" : "Retrait"} de capital : ${motif}`, date: new Date(), auteurId: auteur,
        lignes: [{ compte: v.compte, sens: apport ? "DEBIT" : "CREDIT", montant: v.montant }, { compte: "CAPITAL", sens: apport ? "CREDIT" : "DEBIT", montant: v.montant }],
      });
    },
  }),
  transfert: definir({
    titre: "Transférer entre la caisse et Orange Money", delegation: "capital.gerer", schema: z.object({ depuis: compte, montant: francs() }),
    resume: (v) => [`${fcfa(v.montant)}, depuis : ${COMPTES[v.depuis]}`, `Vers : ${COMPTES[v.depuis === "CAISSE" ? "ORANGE_MONEY" : "CAISSE"]}`],
    async executer(tx, v, auteur, motif) {
      await sortieCouverte(tx, v.depuis, v.montant);
      await enregistrerOperation(tx, {
        type: "TRANSFERT", libelle: `Transfert : ${motif}`, date: new Date(), auteurId: auteur,
        lignes: [{ compte: v.depuis === "CAISSE" ? "ORANGE_MONEY" : "CAISSE", sens: "DEBIT", montant: v.montant }, { compte: v.depuis, sens: "CREDIT", montant: v.montant }],
      });
    },
  }),
};
