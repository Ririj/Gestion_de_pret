import { jour, m, penalitesAcquises, somme, ZERO, type Penalite } from "@/finance";
import type { Prisma } from "@/generated/prisma/client";

/** Tout ce qu'il faut pour connaître la situation d'un prêt. */
export const INCLURE_PRET = {
  terms: true,
  application: { select: { purpose: true, reference: true } },
  schedule: { orderBy: { number: "asc" as const }, include: { penaltyWaivers: true } },
  repayments: { where: { status: "CONFIRME" as const }, orderBy: { paidAt: "desc" as const }, include: { allocations: true } },
} satisfies Prisma.LoanInclude;
export type PretBrut = Prisma.LoanGetPayload<{ include: typeof INCLURE_PRET }>;

const SANS_PENALITE: Penalite = { joursRetard: 0, periodes: 0, montant: ZERO, plafondAtteint: false, detail: [] };

/**
 * Situation d'un prêt à une date donnée, déduite des échéances, des paiements confirmés et des conditions figées du contrat.
 * Utilisée à la fois pour l'affichage et pour enregistrer un paiement : un seul calcul, un seul résultat.
 */
export function situation(p: PretBrut, aujourdHui = new Date()) {
  const t = p.terms;
  const debut = p.schedule.map((_, i) => (i === 0 ? new Date(0) : p.schedule[i - 1]!.dueDate));
  const echeances = p.schedule.map((s, i) => {
    const initial = m(s.principalDue).plus(m(s.interestDue));
    const annule = m(s.interestWaived);
    const capitalReste = m(s.principalDue).minus(m(s.principalPaid));
    const interetReste = m(s.interestDue).minus(m(s.interestPaid)).minus(annule);
    const paiements = p.repayments.flatMap((r) => r.allocations.filter((a) => a.scheduleId === s.id).map((a) => ({ date: r.paidAt ?? r.confirmedAt!, montant: m(a.interest).plus(m(a.principal)) })));
    if (annule.gt(0)) paiements.push({ date: new Date(0), montant: annule });
    const pen = t ? penalitesAcquises({ date: s.dueDate, montantInitial: initial, paiements }, { taux: t.penaltyRate, joursParPeriode: t.penaltyPeriodDays, joursGrace: t.penaltyGraceDays, tauxPlafond: t.penaltyCapRate }, aujourdHui) : SANS_PENALITE;
    const exoneree = somme(s.penaltyWaivers.map((x) => m(x.amount)));
    const solde = pen.montant.minus(m(s.penaltyPaid)).minus(exoneree);
    const penalite = solde.gt(0) ? solde : ZERO;
    const reste = capitalReste.plus(interetReste);
    return {
      id: s.id, numero: s.number, date: s.dueDate, debutPeriode: debut[i]!, statut: s.status, initial, capitalReste, interetReste, reste, penalite, total: reste.plus(penalite),
      penaliteAcquise: pen.montant, exoneree, historiquePenalites: pen.detail, joursRetard: pen.joursRetard, periodes: pen.periodes, plafondAtteint: pen.plafondAtteint,
    };
  });
  const ouvertes = echeances.filter((e) => e.total.gt(0));
  const capitalRestant = somme(ouvertes.map((e) => e.capitalReste));
  const interetsRestants = somme(ouvertes.map((e) => e.interetReste));
  const penalites = somme(ouvertes.map((e) => e.penalite));
  const capital = m(p.principal);
  const interets = somme(p.schedule.map((s) => m(s.interestDue).minus(m(s.interestWaived))));
  return {
    id: p.id, reference: p.reference, statut: p.status, objet: p.application.purpose, decaisseLe: p.disbursedAt, soldeLe: p.settledAt, conditions: t, echeances,
    capital, interets, interetsAnnules: somme(p.schedule.map((s) => m(s.interestWaived))), totalContractuel: capital.plus(interets), capitalRestant, interetsRestants, penalites,
    capitalRembourse: capital.minus(p.schedule.length ? capitalRestant : capital),
    totalRestant: capitalRestant.plus(interetsRestants).plus(penalites),
    prochaine: ouvertes[0] ?? null,
    finPrevue: p.schedule.at(-1)?.dueDate ?? null,
    joursRetard: p.status === "ACTIF" ? Math.max(0, ...ouvertes.map((e) => e.joursRetard)) : 0,
    remboursements: p.repayments,
  };
}
export type Situation = ReturnType<typeof situation>;

/** Échéances encore dues, au format attendu par le moteur. */
export const dues = (s: Situation) =>
  s.echeances.filter((e) => e.total.gt(0)).map((e) => ({ id: e.id, numero: e.numero, date: e.date, debutPeriode: e.debutPeriode, interetDu: e.interetReste, capitalDu: e.capitalReste, penaliteDue: e.penalite }));

export const debutDuJour = () => jour(new Date());
