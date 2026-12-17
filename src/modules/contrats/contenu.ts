import { createHash } from "node:crypto";
import type { Echeancier } from "@/finance";
import { enDate, fcfa, pourcent, telephone } from "@/lib/format";
import { enLettres } from "@/lib/lettres";

export type DocumentLegal = {
  titre: string; reference: string; date: string;
  preteur: string[]; emprunteur: string[];
  donnees: [string, string][];
  echeances: { terme: string; capital: string; interet: string; total: string }[];
  articles: { titre: string; texte: string }[];
};
type Base = {
  reference: string; preteur: { nom: string; adresse: string; telephone: string };
  emprunteur: { nom: string; naissance: string; adresse: string; telephone: string };
  e: Echeancier; mois: number; modeInteret: "FORFAITAIRE" | "PERIODIQUE" | "CAPITAL_RESTANT"; taux: { toString(): string };
  penalite: { rate: { toString(): string }; periodDays: number; graceDays: number; capRate: { toString(): string } };
  garanties: { reference: string; description: string; proprietaire: string }[];
  motifRemise?: string;
};

const CALCUL = { FORFAITAIRE: "du capital, pour toute la durée", PERIODIQUE: "du capital initial, par mois", CAPITAL_RESTANT: "du capital restant dû, par mois" };
const identites = (b: Base) => ({
  preteur: [b.preteur.nom || "Obtenez facilement votre prêt", b.preteur.adresse, b.preteur.telephone && `Téléphone : ${telephone(b.preteur.telephone)}`].filter(Boolean),
  emprunteur: [b.emprunteur.nom, b.emprunteur.naissance && `Né(e) le ${enDate(new Date(`${b.emprunteur.naissance}T00:00:00Z`))}`, b.emprunteur.adresse, `Téléphone : ${telephone(b.emprunteur.telephone)}`].filter(Boolean),
});
const echeances = (b: Base) => b.e.echeances.map((x, i) => {
  const rang = b.e.echeances.length === 1 ? b.mois : i + 1;
  return { terme: `${rang} mois après la remise`, capital: fcfa(x.capital), interet: fcfa(x.interet), total: fcfa(x.total) };
});
const ENGAGEMENT = "Le prêt prend effet le jour où l'argent est réellement remis à l'emprunteur. Les dates de remboursement sont comptées à partir de ce jour. Sans remise, aucune somme n'est due.";

export function contrat(b: Base): DocumentLegal {
  const p = b.penalite;
  return {
    titre: "Contrat de prêt", reference: b.reference, date: enDate(new Date()), ...identites(b),
    donnees: [
      ["Capital prêté", `${fcfa(b.e.capital)} (${enLettres(b.e.capital.toNumber())} francs CFA)`], ["Intérêts", `${fcfa(b.e.interetsAvantRemise)}, soit ${pourcent(b.taux)} ${CALCUL[b.modeInteret]}`], ...(b.e.remise.gt(0) ? [[`Réduction ${b.motifRemise ?? "client fidèle"}`, `${fcfa(b.e.remise)}, déduite des intérêts`], ["Intérêts à payer", fcfa(b.e.interets)]] as [string, string][] : []), ["Total à rembourser", fcfa(b.e.total)],
      ["Durée", `${b.mois} mois`], ["Équivalent en taux annuel", pourcent(b.e.tauxAnnuel)],
    ],
    echeances: echeances(b),
    articles: [
      { titre: "Remise de l'argent", texte: ENGAGEMENT },
      { titre: "Remboursement", texte: "L'emprunteur rembourse selon l'échéancier ci-dessus. Chaque paiement vérifié règle d'abord l'échéance la plus ancienne : ses intérêts, puis son capital, puis ses éventuelles pénalités. Un reçu est établi pour chaque paiement confirmé." },
      { titre: "Remboursement anticipé", texte: "L'emprunteur peut tout rembourser à l'avance, sans frais. Les intérêts des mois qui n'ont pas commencé sont alors annulés." },
      { titre: "Retard", texte: `Après ${p.graceDays} jours de retard, une pénalité de ${pourcent(p.rate)} de la part impayée de l'échéance s'ajoute à chaque période complète de ${p.periodDays} jours. Pour une échéance, elle ne dépasse jamais ${pourcent(p.capRate)} du montant prévu. Les pénalités ne produisent pas de pénalités.` },
      ...(b.garanties.length ? [{ titre: "Garantie", texte: `L'emprunteur confie en garantie : ${b.garanties.map((g) => `${g.description} (${g.reference}, propriétaire : ${g.proprietaire})`).join(" ; ")}. Le bien reste la propriété de son propriétaire. Il est rendu contre reçu après le remboursement complet. Aucun retard n'entraîne sa vente ou sa conservation automatique.` }] : []),
      { titre: "Données personnelles", texte: "Les informations et documents de l'emprunteur servent à étudier, suivre et recouvrer ce prêt. Ils ne sont pas transmis à la personne qui l'a recommandé." },
      { titre: "Signature", texte: "L'emprunteur signe en saisissant le code envoyé à son adresse e-mail confirmée. La date, l'heure et l'empreinte de ce texte sont conservées. Les conditions signées ne peuvent plus être modifiées." },
    ],
  };
}

export function reconnaissance(b: Base): DocumentLegal {
  const lettres = enLettres(b.e.total.toNumber());
  return {
    titre: "Reconnaissance de dette", reference: b.reference, date: enDate(new Date()), ...identites(b),
    donnees: [["Capital", fcfa(b.e.capital)], ["Intérêts", fcfa(b.e.interets)], ["Somme reconnue", fcfa(b.e.total)], ["Durée", `${b.mois} mois`]],
    echeances: echeances(b),
    articles: [
      { titre: "Engagement", texte: `Je soussigné(e) ${b.emprunteur.nom} reconnais devoir à ${b.preteur.nom || "Obtenez facilement votre prêt"} la somme de ${fcfa(b.e.total)} (${lettres} francs CFA), capital et intérêts compris, et m'engage à la rembourser selon l'échéancier ci-dessus.` },
      { titre: "Prise d'effet", texte: ENGAGEMENT },
    ],
  };
}

/** Le texte est conservé tel quel : son empreinte prouve qu'il n'a pas changé depuis la signature. */
export const figer = (d: DocumentLegal) => { const content = JSON.stringify(d); return { content, contentHash: empreinteTexte(content) }; };
export const empreinteTexte = (content: string) => createHash("sha256").update(content).digest("hex");
