export const DOCUMENTS = { CNI_RECTO: "Carte d'identité, recto", CNI_VERSO: "Carte d'identité, verso", PHOTO_PROFIL: "Photo de votre visage", JUSTIFICATIF_DOMICILE: "Justificatif de domicile", DOCUMENT_PROFESSIONNEL: "Document professionnel" } as const;
export type CodeDocument = keyof typeof DOCUMENTS;
export const GARANTIES = { DOCUMENT_PROPRIETE: "Document de propriété", TITRE_JUSTIFICATIF: "Titre justificatif", DOCUMENT_CONTRACTUEL: "Document contractuel", OBJET_MATERIEL: "Objet matériel", GARANTIE_TIERS: "Garantie d'une autre personne", AUTRE: "Autre garantie" } as const;
export const SITUATIONS = { SALARIE: "Salarié(e)", COMMERCANT: "Commerçant(e)", ARTISAN: "Artisan", INDEPENDANT: "Travailleur indépendant", AGRICULTEUR: "Agriculture, élevage ou pêche", FONCTIONNAIRE: "Fonction publique", AUTRE: "Autre activité" } as const;
export const ANCIENNETES = { MOINS_6_MOIS: "Moins de 6 mois", MOINS_2_ANS: "De 6 mois à 2 ans", MOINS_5_ANS: "De 2 à 5 ans", PLUS_5_ANS: "Plus de 5 ans" } as const;
export const OBJETS = { COMMERCE: "Commerce ou stock", EQUIPEMENT: "Outillage ou équipement", LOGEMENT: "Logement ou travaux", SANTE: "Santé", SCOLARITE: "École ou formation", TRANSPORT: "Transport", AUTRE: "Autre besoin" } as const;
export const MODES = { MENSUALITES: "Chaque mois", IN_FINE: "En une fois, à la fin" } as const;
export const CANAUX = { ORANGE_MONEY: "Orange Money", ESPECES: "Espèces" } as const;
export const CRENEAUX = { MATIN: "Le matin", MIDI: "Entre 12 h et 14 h", APRES_MIDI: "L'après-midi", SOIR: "En fin de journée" } as const;
/**
 * Ce qu'une tranche exige en plus de l'identité et de l'étude. « recommandation » veut dire : une recommandation, ou à défaut une garantie acceptée.
 * « garantie » l'emporte : le bien est alors demandé même avec une recommandation.
 */
export const exigencesDe = (t: { requiresReferral: boolean; requiresGuarantee: boolean; requiresDebtAcknowledgment: boolean; requiresSuperAdmin?: boolean }) =>
  [t.requiresGuarantee ? "garantie acceptée, même avec une recommandation" : t.requiresReferral && "recommandation, ou garantie acceptée", t.requiresDebtAcknowledgment && "reconnaissance de dette", t.requiresSuperAdmin && "accord du super administrateur"].filter((x): x is string => Boolean(x));
/** Sans recommandation, la garantie la remplace. */
export const garantieNecessaire = (t: { requiresReferral: boolean; requiresGuarantee: boolean } | undefined, recommande: boolean) => Boolean(t && (t.requiresGuarantee || (t.requiresReferral && !recommande)));
export const options = <T extends Record<string, string>>(x: T) => Object.entries(x) as [keyof T & string, string][];
