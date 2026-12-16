import { joursEntre } from "./dates";
import { auFranc, m, min, somme, ZERO, type Montant, type Valeur } from "./montant";

const JOUR = 86_400_000;

export type ReglePenalite = { taux: Valeur; joursParPeriode: number; joursGrace: number; tauxPlafond: Valeur };
export type PeriodePenalite = { numero: number; date: Date; base: Montant; montant: Montant };
export type Penalite = { joursRetard: number; periodes: number; montant: Montant; plafondAtteint: boolean; detail: PeriodePenalite[] };

/**
 * Pénalités acquises sur une échéance à une date donnée.
 * Une période complète, comptée après le délai de grâce, ajoute un pourcentage de ce qui restait impayé
 * (capital + intérêts) à la fin de cette période. Les pénalités ne produisent jamais de pénalités.
 * Le cumul est plafonné à une part du montant initial de l'échéance.
 * Le résultat dépend uniquement des dates réelles : un paiement vérifié avec retard n'est pas pénalisé.
 */
export function penalitesAcquises(e: { date: Date; montantInitial: Valeur; paiements: { date: Date; montant: Valeur }[] }, r: ReglePenalite, aujourdHui: Date): Penalite {
  const initial = m(e.montantInitial);
  const impaye = (d: Date) => initial.minus(somme(e.paiements.filter((p) => joursEntre(p.date, d) >= 0).map((p) => m(p.montant))));
  const ecoules = joursEntre(e.date, aujourdHui);
  const plafond = auFranc(initial.times(m(r.tauxPlafond)));
  const detail: PeriodePenalite[] = [];
  let brut = ZERO;
  let montant = ZERO;
  for (let numero = 1; r.joursGrace + numero * r.joursParPeriode <= ecoules; numero++) {
    const date = new Date(e.date.getTime() + (r.joursGrace + numero * r.joursParPeriode) * JOUR);
    const base = impaye(date);
    if (base.lte(0) || montant.gte(plafond)) break;
    brut = brut.plus(base.times(m(r.taux)));
    const cumul = min(auFranc(brut), plafond);
    detail.push({ numero, date, base, montant: cumul.minus(montant) });
    montant = cumul;
  }
  return { joursRetard: impaye(aujourdHui).gt(0) ? Math.max(0, ecoules) : 0, periodes: detail.length, montant, plafondAtteint: montant.gt(0) && montant.gte(plafond), detail };
}
