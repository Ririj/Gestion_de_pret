import { m, min, somme, ZERO, type Montant, type Valeur } from "./montant";

export type EcheanceDue = {
  id: string;
  numero: number;
  date: Date;
  interetDu: Valeur;
  capitalDu: Valeur;
  penaliteDue: Valeur;
};

export type Affectation = { echeanceId: string; interet: Montant; capital: Montant; penalite: Montant };

/** Échéance la plus ancienne d'abord ; pour chacune : intérêts, capital, puis pénalités. */
export function affecterPaiement(montant: Valeur, dues: EcheanceDue[]): { affectations: Affectation[]; excedent: Montant } {
  let reste = m(montant);
  if (!reste.isInteger() || reste.lte(0)) throw new RangeError("Le montant doit être un nombre entier de francs, supérieur à zéro.");
  const prendre = (du: Valeur) => {
    const pris = min(reste, m(du));
    reste = reste.minus(pris);
    return pris;
  };
  const affectations: Affectation[] = [];
  for (const e of [...dues].sort((a, b) => a.numero - b.numero)) {
    if (reste.isZero()) break;
    const a = { echeanceId: e.id, interet: prendre(e.interetDu), capital: prendre(e.capitalDu), penalite: prendre(e.penaliteDue) };
    if (a.interet.plus(a.capital).plus(a.penalite).gt(0)) affectations.push(a);
  }
  return { affectations, excedent: reste };
}

/** Solde pour clôturer aujourd'hui : les intérêts des mois non entamés sont annulés. */
export function soldeAnticipe(dues: (EcheanceDue & { debutPeriode: Date })[], aujourdHui: Date) {
  const entamee = (e: { debutPeriode: Date }) => e.debutPeriode < aujourdHui;
  const capital = somme(dues.map((e) => m(e.capitalDu)));
  const interets = somme(dues.filter(entamee).map((e) => m(e.interetDu)));
  const interetsAnnules = somme(dues.filter((e) => !entamee(e)).map((e) => m(e.interetDu)));
  const penalites = somme(dues.map((e) => m(e.penaliteDue)));
  return { capital, interets, interetsAnnules, penalites, total: somme([capital, interets, penalites, ZERO]) };
}
