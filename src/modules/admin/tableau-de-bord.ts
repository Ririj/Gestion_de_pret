import "server-only";
import { m, somme } from "@/finance";
import { db } from "@/lib/db";
import { soldes } from "@/modules/comptabilite/grand-livre";
import { debutDuJour, situations } from "@/modules/prets/lecture";

export const filtreRetard = () => ({ status: "ACTIF" as const, schedule: { some: { dueDate: { lt: debutDuJour() }, status: { in: ["A_VENIR" as const, "PARTIELLE" as const] } } } });

export async function tableauDeBord() {
  const [s, actifs, decaisse, rembourse, emprunteurs, soldesN, retards, demandes, paiements, garanties, reclamations, contractuels, remises, rendezVous] = await Promise.all([
    soldes(), situations({ status: "ACTIF" }),
    db.ledgerEntry.aggregate({ where: { accountCode: "CREANCES_CAPITAL", direction: "DEBIT", transaction: { type: "DECAISSEMENT", reversedBy: null } }, _sum: { amount: true } }),
    db.repayment.aggregate({ where: { status: "CONFIRME" }, _sum: { amount: true } }),
    db.borrower.count(), db.loan.count({ where: { status: "SOLDE" } }), db.loan.count({ where: filtreRetard() }),
    db.loanApplication.count({ where: { status: { in: ["SOUMIS", "EN_EXAMEN", "DOCUMENTS_A_COMPLETER", "EN_ATTENTE_VALIDATION"] } } }),
    db.repayment.count({ where: { status: { in: ["EN_ATTENTE", "EN_VERIFICATION"] } } }),
    db.guarantee.count({ where: { status: "CONSERVEE" } }), db.complaint.count({ where: { status: { in: ["OUVERTE", "EN_TRAITEMENT"] } } }),
    db.repaymentSchedule.aggregate({ where: { loan: { status: { in: ["ACTIF", "SOLDE"] } } }, _sum: { interestDue: true, interestWaived: true } }),
    db.disbursement.count({ where: { status: { in: ["EN_ATTENTE", "EFFECTUEE"] }, loan: { application: { status: "EN_ATTENTE_DECAISSEMENT" } } } }), db.cashAppointment.count({ where: { status: "DEMANDE" } }),
  ]);
  return {
    capitalApporte: s.CAPITAL, disponible: somme([s.CAISSE, s.ORANGE_MONEY, s.CAISSE_AGENT]), caisse: s.CAISSE, orangeMoney: s.ORANGE_MONEY, caisseAgents: s.CAISSE_AGENT,
    aRecuperer: s.CREANCES_CAPITAL, interetsEncaisses: s.PRODUITS_INTERETS, penalitesEncaissees: s.PRODUITS_PENALITES,
    interetsAttendus: somme(actifs.map((p) => p.interetsRestants)), interetsContractuels: m(contractuels._sum.interestDue ?? 0).minus(m(contractuels._sum.interestWaived ?? 0)), penalitesDues: somme(actifs.map((p) => p.penalites)),
    decaisse: m(decaisse._sum.amount ?? 0), rembourse: m(rembourse._sum.amount ?? 0),
    emprunteurs, actifs: actifs.length, soldes: soldesN, retards, demandes, paiements, garanties, reclamations, remises, rendezVous,
    enRetard: actifs.filter((p) => p.joursRetard > 0).sort((a, b) => b.joursRetard - a.joursRetard).slice(0, 5),
  };
}
