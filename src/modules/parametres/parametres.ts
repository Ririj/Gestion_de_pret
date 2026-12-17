import { cache } from "react";
import { db } from "@/lib/db";

export const PARAMETRES = {
  "session.inactivite_minutes": { label: "Durée d'inactivité avant déconnexion (minutes)", defaut: 30 as number },
  "session.avertissement_minutes": { label: "Avertissement avant la déconnexion (minutes)", defaut: 5 as number },
  "otp.parrainage_minutes": { label: "Validité d'un code de recommandation (minutes)", defaut: 15 as number },
  "parrainage.codes_par_jour": { label: "Codes de recommandation par jour et par recommandeur", defaut: 20 as number },
  "parrainage.remise_pourcent": { label: "Rabais sur les intérêts avec une recommandation (% des intérêts, 0 pour aucun)", defaut: 0 as number },
  "connexion.essais_max": { label: "Échecs de connexion avant blocage temporaire", defaut: 5 as number },
  "connexion.blocage_minutes": { label: "Durée du blocage temporaire (minutes)", defaut: 15 as number },
  "entreprise.nom": { label: "Nom légal du prêteur (contrats et reçus)", defaut: "" as string },
  "orange.numero": { label: "Numéro Orange Money qui reçoit les remboursements", defaut: "" as string },
  "orange.titulaire": { label: "Nom du titulaire Orange Money", defaut: "" as string },
  "pays": { label: "Pays d'activité", defaut: "" as string },
  "contact.telephone": { label: "Téléphone du service clientèle", defaut: "" as string },
  "contact.email": { label: "E-mail du service clientèle", defaut: "" as string },
  "contact.adresse": { label: "Adresse", defaut: "" as string },
} as const;

type Cle = keyof typeof PARAMETRES;
type Valeurs = { [K in Cle]: (typeof PARAMETRES)[K]["defaut"] };

export const lireParametres = cache(async (): Promise<Valeurs> => {
  const lignes = await db.systemSetting.findMany();
  const valeurs = Object.fromEntries(Object.entries(PARAMETRES).map(([k, v]) => [k, v.defaut])) as Record<string, unknown>;
  for (const l of lignes) if (l.key in valeurs && typeof l.value === typeof valeurs[l.key]) valeurs[l.key] = l.value;
  return valeurs as Valeurs;
});
