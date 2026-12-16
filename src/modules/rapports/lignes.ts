import { fcfa, pourcent } from "@/lib/format";
import { ZERO, type Montant } from "@/finance";
import type { RapportFinancier } from "./donnees";

type Ligne = [string, Montant];
/** Mêmes libellés à l'écran, en PDF et dans Excel. */
export const lignesFlux = ({ flux: f }: RapportFinancier): Ligne[] => [["Prêts décaissés", f.decaisse], ["Remboursements reçus", f.rembourse], ["dont capital", f.capitalRembourse], ["dont intérêts", f.interets], ["dont pénalités", f.penalites], ["Apports de capital, moins retraits", f.apports]];
export const lignesPosition = ({ position: p }: RapportFinancier): Ligne[] => [["Capital apporté", p.capital], ["Gains encaissés depuis le début", p.gains], ["Capital disponible", p.disponible], ["dont caisse", p.caisse], ["dont Orange Money", p.orangeMoney], ["dont espèces chez les agents", p.agents], ["Capital prêté, à récupérer", p.creances]];
export const lignesACeJour = ({ aCeJour: a, actifs }: RapportFinancier): Ligne[] => [["Capital restant dû", actifs.reduce((s, x) => s.plus(x.capitalRestant), ZERO)], ["Intérêts attendus", a.interets], ["Pénalités dues", a.penalites], ["Total à recevoir", a.total]];
export const rendement = (r: RapportFinancier) => (r.rendement ? pourcent(r.rendement) : "—");
export const enFrancs = (l: Ligne[]): [string, string][] => l.map(([k, v]) => [k, fcfa(v)]);
export const NOTES = [
  "Le capital prêté n'est pas un gain. Seuls les intérêts et pénalités réellement encaissés sont comptés comme gains.",
  "Le rendement compare les gains encaissés de la période au capital apporté. Il ne déduit ni vos frais ni les prêts qui ne seraient pas remboursés.",
  "Une correction compte à la date où elle est faite : les périodes déjà éditées ne changent pas.",
];
