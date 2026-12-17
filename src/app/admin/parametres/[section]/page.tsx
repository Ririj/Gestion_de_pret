import { notFound } from "next/navigation";
import type { ChampFormulaire } from "@/components/formulaire";
import { FormulaireSensible } from "@/components/formulaire-sensible";
import { EnTete } from "@/components/ui/page";
import { m } from "@/finance";
import { PAYS } from "@/lib/telephone";
import { exiger } from "@/modules/auth/session";
import { lireParametres, PARAMETRES } from "@/modules/parametres/parametres";
import { reglesActives } from "@/modules/prets/regles";

export const metadata = { title: "Modifier les paramètres" };
type Formulaire = { titre: string; intro: string; champs: ChampFormulaire[]; valeurs: Record<string, string | string[]> };
const pct = (v?: { toString(): string } | null) => (v ? m(v).times(100).toString().replace(".", ",") : "");
const brut = (v?: { toString(): string } | null) => v?.toString() ?? "";
const CONTRAT = "Les prêts déjà créés gardent leurs conditions.";

async function formulaire(section: string): Promise<Formulaire | null> {
  const { interet: i, penalite: p, remise: r, tranches: t } = await reglesActives();
  const conditions: [string, string][] = [["recommandation", "Recommandation, ou garantie à défaut"], ["garantie", "Garantie obligatoire, même avec une recommandation"], ["dette", "Reconnaissance de dette"], ["super", "Accord du super administrateur"]];
  switch (section) {
    case "interet": return { titre: "Intérêts", intro: CONTRAT, champs: [
      { nom: "taux", libelle: "Taux", suffixe: "%", type: "nombre" }, { nom: "mode", libelle: "Mode de calcul", type: "choix", options: [["FORFAITAIRE", "Forfait pour toute la durée"], ["PERIODIQUE", "Par mois, sur le capital initial"], ["CAPITAL_RESTANT", "Par mois, sur le capital restant"]] },
      { nom: "remboursements", libelle: "Remboursements proposés", type: "cases", options: [["MENSUALITES", "Chaque mois"], ["IN_FINE", "En une fois, à la fin"]] },
      { nom: "dureeMin", libelle: "Durée minimale", suffixe: "mois", type: "nombre" }, { nom: "dureeMax", libelle: "Durée maximale", suffixe: "mois", type: "nombre" }, { nom: "montantMin", libelle: "Montant minimal", suffixe: "F", type: "nombre" }, { nom: "montantMax", libelle: "Montant maximal", suffixe: "F", type: "nombre" },
      { nom: "plafond", libelle: "Plafond légal du taux annuel", suffixe: "%", type: "nombre", facultatif: true, aide: "Une alerte apparaît si vos conditions le dépassent." },
    ], valeurs: i ? { taux: pct(i.rate), mode: i.mode, remboursements: i.repaymentModes, dureeMin: String(i.minMonths), dureeMax: String(i.maxMonths), montantMin: brut(i.minAmount), montantMax: brut(i.maxAmount), plafond: pct(i.annualRateCap) } : {} };
    case "penalite": return { titre: "Pénalités de retard", intro: CONTRAT, champs: [{ nom: "taux", libelle: "Taux par période", suffixe: "%", type: "nombre" }, { nom: "periode", libelle: "Durée d'une période", suffixe: "jours", type: "nombre" }, { nom: "grace", libelle: "Délai de grâce", suffixe: "jours", type: "nombre" }, { nom: "plafond", libelle: "Maximum, en part de l'échéance", suffixe: "%", type: "nombre" }], valeurs: p ? { taux: pct(p.rate), periode: String(p.periodDays), grace: String(p.graceDays), plafond: pct(p.capRate) } : {} };
    case "fidelite": return { titre: "Réduction de fidélité", intro: CONTRAT, champs: [{ nom: "taux", libelle: "Réduction sur les intérêts", suffixe: "%", type: "nombre" }, { nom: "score", libelle: "Score minimal", suffixe: "sur 100", type: "nombre" }, { nom: "prets", libelle: "Prêts soldés, au minimum", type: "nombre" }], valeurs: r ? { taux: pct(r.rate), score: String(r.minScore), prets: String(r.minSettledLoans) } : {} };
    case "tranches": {
      const c = (x?: (typeof t)[number]) => (x ? [x.requiresReferral && "recommandation", x.requiresGuarantee && "garantie", x.requiresDebtAcknowledgment && "dette", x.requiresSuperAdmin && "super"].filter((y): y is string => Boolean(y)) : []);
      return { titre: "Tranches de prêt", intro: "L'identité vérifiée et l'étude du dossier restent toujours obligatoires. Le plafond sans garantie est la limite de la dernière tranche qui accepte une recommandation.", champs: [{ nom: "limite1", libelle: "La première tranche va jusqu'à", suffixe: "F", type: "nombre" }, { nom: "t1", libelle: "Conditions de la première tranche", type: "cases", options: conditions }, { nom: "limite2", libelle: "La deuxième tranche va jusqu'à", suffixe: "F", type: "nombre" }, { nom: "t2", libelle: "Conditions de la deuxième tranche", type: "cases", options: conditions }, { nom: "t3", libelle: "Conditions au-delà", type: "cases", options: conditions }], valeurs: { limite1: brut(t[0]?.maxAmount), limite2: brut(t[1]?.maxAmount), t1: c(t[0]), t2: c(t[1]), t3: c(t[2]) } };
    }
    case "general": {
      const v = await lireParametres();
      const cles = Object.keys(PARAMETRES) as (keyof typeof PARAMETRES)[];
      return { titre: "Pays, sécurité et contact", intro: "Le pays fixe l'indicatif des numéros de téléphone. Il est ajouté aux numéros déjà enregistrés.", champs: cles.map((k): ChampFormulaire => k === "pays" ? { nom: k, libelle: PARAMETRES[k].label, type: "choix", options: [["", "À choisir"], ...Object.entries(PAYS).map(([c, x]): [string, string] => [c, `${x[0]} (+${x[1]})`])] } : { nom: k, libelle: PARAMETRES[k].label, type: typeof PARAMETRES[k].defaut === "number" ? "nombre" : "texte", facultatif: typeof PARAMETRES[k].defaut === "string" }), valeurs: Object.fromEntries(cles.map((k) => [k, String(v[k])])) };
    }
    default: return null;
  }
}

export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  await exiger("configuration.gerer");
  const { section } = await params;
  const f = await formulaire(section);
  if (!f) notFound();
  return <div className="max-w-2xl"><EnTete titre={f.titre} intro={f.intro} retour={["/admin/parametres", "Paramètres"]} /><section className="carte"><FormulaireSensible operation={section} champs={f.champs} valeurs={f.valeurs} bouton="Enregistrer le changement" /></section></div>;
}
