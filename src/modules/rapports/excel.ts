import "server-only";
import ecrireExcel from "write-excel-file/node";
import { db } from "@/lib/db";
import { enDateCourte, enDateHeure } from "@/lib/format";
import { statutAffiche } from "@/modules/prets/lecture";
import type { RapportFinancier, RapportUtilisation } from "./donnees";
import { lignesACeJour, lignesFlux, lignesPosition, NOTES } from "./lignes";
import type { Periode } from "./periode";

export const MAX_ECRITURES = 50_000;
const T = (v: string, gras = false) => ({ value: v.slice(0, 32_000), type: String, ...(gras && { fontWeight: "bold" as const }) });
const F = (v: { toNumber(): number } | number) => ({ value: typeof v === "number" ? v : v.toNumber(), type: Number, format: "#,##0" });
const J = (d: Date | null) => (d ? { value: d, type: Date, format: "dd/mm/yyyy" } : null);
const entete = (l: string[]) => l.map((v) => ({ value: v, type: String, fontWeight: "bold" as const, textColor: "#ffffff", backgroundColor: "#123d35", wrap: true }));
const largeurs = (...l: number[]) => l.map((width) => ({ width }));

/** Les textes restent des textes et les montants des nombres : rien de ce qu'un client a saisi ne devient une formule. */
export async function excelRapport(r: RapportFinancier, u: RapportUtilisation, p: Periode): Promise<Buffer> {
  const ecritures = await db.ledgerEntry.findMany({ where: { transaction: { occurredAt: { gte: p.du, lt: p.fin } } }, include: { account: true, transaction: { include: { loan: { select: { reference: true } } } } }, orderBy: [{ transaction: { occurredAt: "asc" } }, { transactionId: "asc" }, { direction: "asc" }], take: MAX_ECRITURES + 1 });
  const bloc = (titre: string, l: [string, { toNumber(): number }][]) => [[T(titre, true)], ...l.map(([k, v]) => [T(k), F(v)]), []];
  const feuilles = [
    { sheet: "Synthèse", columns: largeurs(44, 20), data: [
      [T("Rapport d'activité", true)], [T(p.libelle)], [T(`Édité le ${enDateHeure(new Date())} (UTC). Montants en francs CFA.`)], [],
      ...bloc("Mouvements de la période", lignesFlux(r)).slice(0, -1), [T("Prêts remis"), F(r.remis)], [T("Prêts soldés"), F(r.soldes)], [T("Rendement de la période"), r.rendement ? { value: r.rendement.toNumber(), type: Number, format: "0.0%" } : T("—")], [],
      ...bloc(`Situation au ${enDateCourte(r.situationAu)}`, lignesPosition(r)), ...bloc("À recevoir à ce jour", lignesACeJour(r)), ...NOTES.map((n) => [T(n)]),
    ] },
    { sheet: "Évolution", columns: largeurs(16, 18, 20, 18, 18, 18), stickyRowsCount: 1, data: [entete(["Période", "Prêts décaissés", "Remboursements", "dont capital", "dont intérêts", "dont pénalités"]), ...r.points.map((x) => [T(x.libelle), F(x.decaisse), F(x.rembourse), F(x.capitalRembourse), F(x.interets), F(x.penalites)])] },
    { sheet: "Prêts en cours", columns: largeurs(28, 18, 14, 14, 16, 16, 16, 16, 12, 14), stickyRowsCount: 1, data: [entete(["Client", "Prêt", "Remis le", "Fin prévue", "Capital", "Capital restant", "Intérêts restants", "Pénalités", "Retard (jours)", "État"]), ...r.actifs.map((x) => [T(`${x.emprunteur.user.firstName} ${x.emprunteur.user.lastName}`), T(x.reference), J(x.decaisseLe), J(x.finPrevue), F(x.capital), F(x.capitalRestant), F(x.interetsRestants), F(x.penalites), F(x.joursRetard), T(statutAffiche(x) === "EN_RETARD" ? "En retard" : "À jour")])] },
    { sheet: "Utilisation", columns: largeurs(22, 36, 14), stickyRowsCount: 1, data: [entete(["Domaine", "Mesure", "Nombre"]), ...u.flatMap(([d, l]) => l.map(([k, v]) => [T(d), T(k), F(v)]))] },
    { sheet: "Grand livre", columns: largeurs(14, 18, 46, 18, 34, 16, 16), stickyRowsCount: 1, data: [entete(["Date", "Opération", "Libellé", "Prêt", "Compte", "Débit", "Crédit"]), ...ecritures.slice(0, MAX_ECRITURES).map((e) => [J(e.transaction.occurredAt), T(e.transaction.reference), T(e.transaction.label), T(e.transaction.loan?.reference ?? ""), T(e.account.label), e.direction === "DEBIT" ? F(Number(e.amount)) : null, e.direction === "CREDIT" ? F(Number(e.amount)) : null]), ...(ecritures.length > MAX_ECRITURES ? [[T(`Export limité à ${MAX_ECRITURES} écritures. Choisissez une période plus courte.`, true)]] : [])] },
  ];
  return ecrireExcel(feuilles).toBuffer();
}
