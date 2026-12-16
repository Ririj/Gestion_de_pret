import { ajouterMois } from "./dates";
import { auFranc, auFrancInferieur, D, m, somme, ZERO, type Montant, type Valeur } from "./montant";

export type ModeInteret = "FORFAITAIRE" | "PERIODIQUE" | "CAPITAL_RESTANT";
export type ModeRemboursement = "MENSUALITES" | "IN_FINE";

export type ConditionsPret = {
  capital: Valeur;
  /** Fraction : 0.20 pour 20 %. Pour la durée entière en FORFAITAIRE, par mois sinon. */
  taux: Valeur;
  modeInteret: ModeInteret;
  modeRemboursement: ModeRemboursement;
  dureeMois: number;
  dateDepart: Date;
  /** Remise de fidélité, en fraction des intérêts. */
  tauxRemise?: Valeur;
};

export type Echeance = {
  numero: number;
  date: Date;
  capital: Montant;
  interet: Montant;
  total: Montant;
  capitalRestant: Montant;
};

export type Echeancier = {
  echeances: Echeance[];
  capital: Montant;
  interetsAvantRemise: Montant;
  remise: Montant;
  interets: Montant;
  total: Montant;
  /** Taux annuel proportionnel (taux mensuel actuariel × 12). */
  tauxAnnuel: Montant;
};

/** Répartit un total en parts entières ; la dernière absorbe l'écart d'arrondi. */
function repartir(total: Montant, n: number): Montant[] {
  const part = auFrancInferieur(total.div(n));
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? total.minus(part.times(n - 1)) : part));
}

/** Répartit un forfait pour que les mensualités (capital + intérêt) soient égales, à l'arrondi final près. */
function repartirForfait(capital: Montant, interet: Montant, capitaux: Montant[]): Montant[] {
  const n = capitaux.length;
  const parts = repartir(capital.plus(interet), n).map((t, i) => t.minus(capitaux[i]!));
  // Sur quelques francs, l'arrondi pourrait rendre la dernière part négative.
  return parts.every((p) => p.gte(0)) ? parts : repartir(interet, n);
}

/**
 * Retire la remise en préservant la répartition mensuelle et le total exact.
 * L'arrondi porte sur le cumul : aucune échéance ne peut recevoir plus de remise que d'intérêts.
 */
function appliquerRemise(interets: Montant[], remise: Montant): Montant[] {
  const total = somme(interets);
  if (remise.isZero() || total.isZero()) return interets;
  let cumul = ZERO;
  let accordee = ZERO;
  return interets.map((v) => {
    cumul = cumul.plus(v);
    const cible = auFranc(cumul.times(remise).div(total));
    const part = cible.minus(accordee);
    accordee = cible;
    return v.minus(part);
  });
}

export function calculerEcheancier(c: ConditionsPret): Echeancier {
  const capital = m(c.capital);
  const taux = m(c.taux);
  const tauxRemise = m(c.tauxRemise ?? 0);
  const n = c.dureeMois;
  if (!capital.isInteger() || capital.lte(0)) throw new RangeError("Le capital doit être un nombre entier de francs, supérieur à zéro.");
  if (!Number.isInteger(n) || n < 1 || n > 120) throw new RangeError("La durée doit être comprise entre 1 et 120 mois.");
  if (taux.lt(0)) throw new RangeError("Le taux ne peut pas être négatif.");
  if (tauxRemise.lt(0) || tauxRemise.gt(1)) throw new RangeError("La remise doit être comprise entre 0 et 100 %.");

  const capitaux =
    c.modeRemboursement === "IN_FINE"
      ? Array.from({ length: n }, (_, i) => (i === n - 1 ? capital : ZERO))
      : repartir(capital, n);

  let bruts: Montant[];
  if (c.modeInteret === "FORFAITAIRE") {
    const total = auFranc(capital.times(taux));
    bruts = c.modeRemboursement === "IN_FINE" ? capitaux.map((_, i) => (i === n - 1 ? total : ZERO)) : repartirForfait(capital, total, capitaux);
  } else if (c.modeInteret === "PERIODIQUE") {
    bruts = capitaux.map(() => auFranc(capital.times(taux)));
  } else {
    let restant = capital;
    bruts = capitaux.map((part) => {
      const interet = auFranc(restant.times(taux));
      restant = restant.minus(part);
      return interet;
    });
  }

  const interetsAvantRemise = somme(bruts);
  const remise = auFranc(interetsAvantRemise.times(tauxRemise));
  const nets = appliquerRemise(bruts, remise);
  const interets = somme(nets);

  let capitalRestant = capital;
  const echeances = capitaux
    .map((part, i): Echeance => {
      capitalRestant = capitalRestant.minus(part);
      const interet = nets[i]!;
      return { numero: i + 1, date: ajouterMois(c.dateDepart, i + 1), capital: part, interet, total: part.plus(interet), capitalRestant };
    })
    // Un forfait remboursé à la fin ne comporte qu'une échéance réelle.
    .filter((e) => e.total.gt(0))
    .map((e, i) => ({ ...e, numero: i + 1 }));

  const flux = capitaux.map((part, i) => part.plus(nets[i]!));
  return { echeances, capital, interetsAvantRemise, remise, interets, total: capital.plus(interets), tauxAnnuel: tauxAnnuel(capital, flux) };
}

/** Taux mensuel qui égalise le capital et les versements actualisés, recherché par dichotomie. */
export function tauxAnnuel(capital: Montant, flux: Montant[]): Montant {
  if (somme(flux).lte(capital)) return ZERO;
  const valeur = (t: Montant) => {
    const facteur = D.div(1, t.plus(1));
    return flux.reduceRight((acc, f) => acc.plus(f).times(facteur), ZERO);
  };
  let bas = ZERO;
  let haut = m(1);
  while (valeur(haut).gt(capital)) haut = haut.times(2);
  for (let i = 0; i < 60; i++) {
    const milieu = bas.plus(haut).div(2);
    if (valeur(milieu).gt(capital)) bas = milieu;
    else haut = milieu;
  }
  return bas.plus(haut).div(2).times(12).toDecimalPlaces(6);
}

/** Taux annuel le plus élevé possible avec une règle, toutes durées et tous modes confondus. */
export function tauxAnnuelMaximal(r: { taux: string; mode: ModeInteret; dureeMin: number; dureeMax: number; montant: number; remboursements: ModeRemboursement[] }) {
  let max = m(0);
  for (const modeRemboursement of r.remboursements)
    for (let dureeMois = r.dureeMin; dureeMois <= r.dureeMax; dureeMois++) {
      const t = calculerEcheancier({ capital: r.montant, taux: r.taux, modeInteret: r.mode, modeRemboursement, dureeMois, dateDepart: new Date() }).tauxAnnuel;
      if (t.gt(max)) max = t;
    }
  return max;
}
