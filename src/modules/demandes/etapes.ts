import { z } from "zod";
import type { ChampFormulaire } from "@/components/formulaire";
import { francs, texte } from "@/lib/action";
import type { ReglesSimulateur } from "@/modules/prets/regles";
import { ANCIENNETES, MODES, OBJETS, options, SITUATIONS } from "./libelles";

export const ETAPES = ["Informations personnelles", "Situation professionnelle", "Revenus", "Montant souhaité", "Objet du prêt", "Durée et capacité", "Recommandation", "Documents d'identité", "Garanties", "Récapitulatif"] as const;
export const AIDES = [
  "Vérifiez votre adresse. Elle figurera sur votre contrat.", "Parlez-nous de votre activité principale.", "Des montants approximatifs suffisent. Ils servent à choisir un remboursement supportable.", "Demandez seulement ce dont vous avez besoin.",
  "Expliquez simplement à quoi servira l'argent.", "Choisissez une durée dont la mensualité reste confortable.", "Tu viens de la part de qui ?", "Des photos nettes, bien éclairées, sans reflet. Elles sont chiffrées et réservées à l'étude de votre dossier.",
  "Un bien ou un document qui vous appartient. Vous en restez propriétaire.", "Relisez votre demande avant de l'envoyer.",
] as const;

const cles = <T extends Record<string, string>>(x: T) => z.enum(Object.keys(x) as [keyof T & string, ...(keyof T & string)[]], "Choisissez une réponse.");
const naissance = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Indiquez votre date de naissance.").refine((v) => {
  const d = new Date(`${v}T00:00:00Z`), limite = new Date();
  limite.setUTCFullYear(limite.getUTCFullYear() - 18);
  return d <= limite && d.getUTCFullYear() > 1900;
}, "Il faut avoir au moins 18 ans pour demander un prêt.");
const tel = z.string().trim().refine((v) => /^\d{8,15}$/.test(v.replace(/[\s+().-]/g, "")), "Ce numéro ne semble pas correct.");

/** Règles de chaque étape à saisir. Les étapes 7 à 10 sont des envois ou des vérifications. */
export const schemas = (r: ReglesSimulateur) => ({
  1: z.object({ adresse: texte(5, 200, "Indiquez votre rue ou un repère précis."), ville: texte(2, 80), quartier: texte(2, 80), naissance, contactNom: texte(3, 120, "Indiquez un nom complet."), contactTel: tel, contactLien: texte(2, 60, "Par exemple : sœur, voisin, collègue.") }),
  2: z.object({ situation: cles(SITUATIONS), profession: texte(2, 100), employeur: z.string().trim().max(120).default(""), anciennete: cles(ANCIENNETES) }),
  3: z.object({ revenu: francs(0), charges: francs(0), autresCredits: francs(0) }),
  4: z.object({ montant: francs(r.montantMin, r.montantMax) }),
  5: z.object({ objet: cles(OBJETS), description: texte(10, 500, "Décrivez votre projet en une phrase au moins.") }),
  6: z.object({ duree: z.string().refine((v) => /^\d+$/.test(v) && Number(v) >= r.dureeMin && Number(v) <= r.dureeMax, "Choisissez une durée.").transform(Number), mode: z.enum(r.modesRemboursement as ["MENSUALITES", ...("MENSUALITES" | "IN_FINE")[]], "Choisissez un mode."), capacite: francs(1) }),
});
export type Saisie = keyof ReturnType<typeof schemas>;
export const estSaisie = (n: number): n is Saisie => Number.isInteger(n) && n >= 1 && n <= 6;

export const champs = (r: ReglesSimulateur): Record<Saisie, ChampFormulaire[]> => ({
  1: [
    { nom: "adresse", libelle: "Adresse ou repère", type: "texte", aide: "Par exemple : face à la pharmacie, portail vert." }, { nom: "ville", libelle: "Ville", type: "texte" }, { nom: "quartier", libelle: "Quartier", type: "texte" }, { nom: "naissance", libelle: "Date de naissance", type: "date" },
    { nom: "contactNom", libelle: "Une personne à joindre si besoin : nom complet", type: "texte", aide: "Nous ne lui parlerons jamais de votre prêt." }, { nom: "contactTel", libelle: "Son numéro de téléphone", type: "telephone" }, { nom: "contactLien", libelle: "Votre lien avec cette personne", type: "texte" },
  ],
  2: [{ nom: "situation", libelle: "Votre situation", type: "choix", options: options(SITUATIONS) }, { nom: "profession", libelle: "Métier ou activité", type: "texte" }, { nom: "employeur", libelle: "Employeur ou nom du commerce", type: "texte", facultatif: true }, { nom: "anciennete", libelle: "Depuis combien de temps ?", type: "boutons", options: options(ANCIENNETES) }],
  3: [{ nom: "revenu", libelle: "Revenu d'un mois habituel", suffixe: "F", type: "nombre" }, { nom: "charges", libelle: "Dépenses du mois", suffixe: "F", type: "nombre", aide: "Loyer, nourriture, transport, école…" }, { nom: "autresCredits", libelle: "Autres crédits à rembourser chaque mois", suffixe: "F", type: "nombre", aide: "Écrivez 0 si vous n'en avez pas." }],
  4: [{ nom: "montant", libelle: "Montant souhaité", suffixe: "F", type: "nombre" }],
  5: [{ nom: "objet", libelle: "À quoi servira ce prêt ?", type: "choix", options: options(OBJETS) }, { nom: "description", libelle: "Décrivez votre projet", type: "zone" }],
  6: [
    { nom: "duree", libelle: "Durée", type: "boutons", options: Array.from({ length: r.dureeMax - r.dureeMin + 1 }, (_, i): [string, string] => [String(r.dureeMin + i), `${r.dureeMin + i} mois`]) },
    { nom: "mode", libelle: "Remboursement", type: "boutons", options: r.modesRemboursement.map((x): [string, string] => [x, MODES[x]]) }, { nom: "capacite", libelle: "Somme que vous pouvez rembourser chaque mois", suffixe: "F", type: "nombre" },
  ],
});

export type Reponses = Partial<Record<`e${number}`, Record<string, string>>>;
export const reponses = (x: unknown): Reponses => (x && typeof x === "object" ? (x as Reponses) : {});

/** Relit toutes les réponses avec les règles du jour. Renvoie la première étape à reprendre, ou les valeurs. */
export function relire(answers: unknown, r: ReglesSimulateur) {
  const a = reponses(answers), s = schemas(r);
  const [e1, e2, e3, e4, e5, e6] = [s[1].safeParse(a.e1), s[2].safeParse(a.e2), s[3].safeParse(a.e3), s[4].safeParse(a.e4), s[5].safeParse(a.e5), s[6].safeParse(a.e6)];
  if (e1.success && e2.success && e3.success && e4.success && e5.success && e6.success) return { ok: true as const, ...e1.data, ...e2.data, ...e3.data, ...e4.data, ...e5.data, ...e6.data };
  return { ok: false as const, etape: [e1, e2, e3, e4, e5, e6].findIndex((x) => !x.success) + 1 };
}
