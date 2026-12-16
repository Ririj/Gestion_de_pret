import Decimal from "decimal.js";

/** Contexte isolé : aucun autre module ne peut en changer la précision. */
export const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
export type Montant = InstanceType<typeof D>;
export type Valeur = Decimal.Value | { toString(): string };

export const m = (v: Valeur): Montant => new D(v.toString());
export const ZERO = m(0);

/** Le franc CFA n'a pas de subdivision : tout montant dû est un nombre entier de francs. */
export const auFranc = (v: Montant): Montant => v.toDecimalPlaces(0, D.ROUND_HALF_UP);
export const auFrancInferieur = (v: Montant): Montant => v.toDecimalPlaces(0, D.ROUND_DOWN);
export const somme = (vs: Montant[]): Montant => vs.reduce((a, b) => a.plus(b), ZERO);
export const min = (a: Montant, b: Montant): Montant => (a.lt(b) ? a : b);
