import "server-only";
import { jour, m, ZERO, type Montant } from "@/finance";
import { db } from "@/lib/db";
import { categorieDe } from "@/modules/fidelite/calcul";
import { situations } from "@/modules/prets/lecture";
import { tranches, type Periode } from "./periode";

type Mouvement = { tranche: string; nature: string; compte: string; total: string };
const horodatage = (d: Date) => d.toISOString().slice(0, 23).replace("T", " ");

/**
 * Mouvements du grand livre sur une période, dans le sens normal de chaque compte.
 * Une correction garde la nature de l'opération corrigée et compte à sa propre date : les périodes passées ne changent pas.
 */
async function mouvements(du: Date, fin: Date, pas: "day" | "month"): Promise<Mouvement[]> {
  return db.$queryRaw<Mouvement[]>`
    SELECT to_char(date_trunc(${pas}, t."occurredAt"), 'YYYY-MM-DD') AS tranche, COALESCE(r.type, t.type)::text AS nature, e."accountCode"::text AS compte,
           SUM(CASE WHEN e.direction = a.normal THEN e.amount ELSE -e.amount END)::text AS total
    FROM "LedgerEntry" e JOIN "FinancialTransaction" t ON t.id = e."transactionId" JOIN "LedgerAccount" a ON a.code = e."accountCode" LEFT JOIN "FinancialTransaction" r ON r.id = t."reversesId"
    WHERE t."occurredAt" >= ${horodatage(du)}::timestamp AND t."occurredAt" < ${horodatage(fin)}::timestamp
    GROUP BY 1, 2, 3`;
}
const total = (l: Mouvement[], f: Partial<Mouvement>): Montant => l.filter((x) => Object.entries(f).every(([k, v]) => x[k as keyof Mouvement] === v)).reduce((s, x) => s.plus(m(x.total)), ZERO);
const flux = (l: Mouvement[], f: Partial<Mouvement> = {}) => {
  const decaisse = total(l, { ...f, nature: "DECAISSEMENT", compte: "CREANCES_CAPITAL" }), capitalRembourse = total(l, { ...f, nature: "REMBOURSEMENT", compte: "CREANCES_CAPITAL" }).neg();
  const interets = total(l, { ...f, compte: "PRODUITS_INTERETS" }), penalites = total(l, { ...f, compte: "PRODUITS_PENALITES" });
  return { decaisse, capitalRembourse, interets, penalites, gains: interets.plus(penalites), rembourse: capitalRembourse.plus(interets).plus(penalites), apports: total(l, { ...f, compte: "CAPITAL" }) };
};
export type Flux = ReturnType<typeof flux>;

export async function evolution(p: Pick<Periode, "du" | "fin">) {
  const { pas, liste } = tranches(p), l = await mouvements(p.du, p.fin, pas);
  return { lignes: l, points: liste.map((t) => ({ libelle: t.libelle, ...flux(l, { tranche: t.cle }) })) };
}

const ANCIENNETES = [["1 à 7 jours", 1, 7], ["8 à 30 jours", 8, 30], ["Plus de 30 jours", 31, Infinity]] as const;

export async function rapportFinancier(p: Periode) {
  const entre = { gte: p.du, lt: p.fin };
  const [{ lignes, points }, cumul, actifs, remis, soldes, soldesTotal, notes, emprunteurs] = await Promise.all([
    evolution(p), mouvements(new Date(0), p.fin, "month"), situations({ status: "ACTIF" }),
    db.loan.count({ where: { disbursedAt: entre, status: { in: ["ACTIF", "SOLDE"] } } }), db.loan.count({ where: { settledAt: entre, status: "SOLDE" } }), db.loan.count({ where: { status: "SOLDE" } }),
    db.$queryRaw<{ score: number }[]>`SELECT DISTINCT ON ("borrowerId") score FROM "LoyaltyScore" ORDER BY "borrowerId", "createdAt" DESC, id DESC`, db.borrower.count(),
  ]);
  const solde = (compte: string) => total(cumul, { compte }), retards = actifs.filter((x) => x.joursRetard > 0).sort((a, b) => b.joursRetard - a.joursRetard);
  const f = flux(lignes), capital = solde("CAPITAL"), compter = (c: string) => notes.filter((n) => categorieDe(n.score) === c).length;
  return {
    periode: p, /** La situation ne peut pas être connue au-delà d'aujourd'hui. */
    situationAu: new Date(Math.min(p.dernier.getTime(), jour(new Date()).getTime())), flux: f, points, remis, soldes,
    position: { caisse: solde("CAISSE"), orangeMoney: solde("ORANGE_MONEY"), agents: solde("CAISSE_AGENT"), disponible: solde("CAISSE").plus(solde("ORANGE_MONEY")).plus(solde("CAISSE_AGENT")), creances: solde("CREANCES_CAPITAL"), capital, gains: solde("PRODUITS_INTERETS").plus(solde("PRODUITS_PENALITES")) },
    /** Part du capital apporté que les gains encaissés représentent ; null sans capital. */
    rendement: capital.gt(0) ? f.gains.div(capital) : null,
    aCeJour: { interets: actifs.reduce((s, x) => s.plus(x.interetsRestants), ZERO), penalites: actifs.reduce((s, x) => s.plus(x.penalites), ZERO), total: actifs.reduce((s, x) => s.plus(x.totalRestant), ZERO) },
    actifs, retards,
    repartition: [["Prêts à jour", actifs.length - retards.length], ["Prêts en retard", retards.length], ["Prêts soldés", soldesTotal]] as [string, number][],
    anciennetes: ANCIENNETES.map(([t, min, max]): [string, number] => [t, retards.filter((x) => x.joursRetard >= min && x.joursRetard <= max).length]),
    fiabilite: [...["Premium", "Très bon profil", "Bon profil", "Standard", "Risque élevé"].map((c): [string, number] => [c, compter(c)]), ["Sans score", emprunteurs - notes.length] as [string, number]],
  };
}
export type RapportFinancier = Awaited<ReturnType<typeof rapportFinancier>>;

export async function rapportUtilisation(p: Periode): Promise<[string, [string, number][]][]> {
  const entre = { gte: p.du, lt: p.fin }, c = { where: { createdAt: entre } };
  const [inscriptions, clients, connexions, echecs, demandes, approuvees, refusees, simulations, lectures, tutoriels, finis, conversations, messages, reclamations, resolues, paiements, confirmes] = await Promise.all([
    db.borrower.count(c), db.loginHistory.findMany({ where: { createdAt: entre, success: true }, distinct: ["userId"], select: { userId: true } }), db.loginHistory.count({ where: { createdAt: entre, success: true } }), db.loginHistory.count({ where: { createdAt: entre, success: false } }),
    db.loanApplication.count({ where: { submittedAt: entre } }), db.loanApplication.count({ where: { decidedAt: entre, loan: { isNot: null } } }), db.loanApplication.count({ where: { decidedAt: entre, status: "REFUSE" } }),
    db.usageCounter.aggregate({ where: { kind: "simulation", day: entre }, _sum: { count: true } }), db.publicationView.count({ where: { viewedAt: entre } }), db.tutorialProgress.count({ where: { startedAt: entre } }), db.tutorialProgress.count({ where: { completedAt: entre } }),
    db.conversation.count(c), db.message.count({ where: { createdAt: entre, isInternalNote: false } }), db.complaint.count(c), db.complaint.count({ where: { respondedAt: entre, status: { in: ["RESOLUE", "REJETEE"] } } }),
    db.repayment.count({ where: { createdAt: entre, declaredAmount: { not: null } } }), db.repayment.count({ where: { confirmedAt: entre, status: "CONFIRME" } }),
  ]);
  return [
    ["Comptes", [["Nouvelles inscriptions", inscriptions], ["Utilisateurs actifs", clients.length], ["Connexions réussies", connexions], ["Connexions refusées", echecs]]],
    ["Prêts", [["Simulations", simulations._sum.count ?? 0], ["Demandes envoyées", demandes], ["Demandes approuvées", approuvees], ["Demandes refusées", refusees], ["Paiements déclarés par les clients", paiements], ["Paiements confirmés", confirmes]]],
    ["Aide et échanges", [["Publications lues", lectures], ["Tutoriels ouverts", tutoriels], ["Tutoriels terminés", finis], ["Conversations ouvertes", conversations], ["Messages échangés", messages], ["Réclamations reçues", reclamations], ["Réclamations traitées", resolues]]],
  ];
}
export type RapportUtilisation = Awaited<ReturnType<typeof rapportUtilisation>>;
