import { CircleAlert, CircleCheck, CircleDashed, CircleX, Clock, type LucideIcon } from "lucide-react";

type Ton = "ok" | "attente" | "alerte" | "neutre";
const STYLES: Record<Ton, [string, LucideIcon]> = {
  ok: ["bg-menthe text-foret", CircleCheck], attente: ["bg-or-pale text-attente", Clock],
  alerte: ["bg-alerte-pale text-alerte", CircleAlert], neutre: ["bg-brume text-sourdine", CircleDashed],
};
const STATUTS: Record<string, [string, Ton]> = {
  BROUILLON: ["Brouillon", "neutre"], SOUMIS: ["Soumis", "attente"], EN_EXAMEN: ["En examen", "attente"], DOCUMENTS_A_COMPLETER: ["Documents à compléter", "alerte"],
  EN_ATTENTE_VALIDATION: ["En attente de validation", "attente"], APPROUVE: ["Approuvé", "ok"], REFUSE: ["Refusé", "alerte"], CONTRAT_A_SIGNER: ["Contrat à signer", "attente"],
  EN_ATTENTE_DECAISSEMENT: ["En attente de décaissement", "attente"], DECAISSE: ["Décaissé", "ok"], ANNULE: ["Annulé", "neutre"],
  EN_PREPARATION: ["En préparation", "attente"], ACTIF: ["Actif", "ok"], EN_RETARD: ["En retard", "alerte"], SOLDE: ["Soldé", "neutre"],
  A_VENIR: ["À venir", "neutre"], PARTIELLE: ["Payée en partie", "attente"], PAYEE: ["Payée", "ok"], ANNULEE: ["Annulée", "neutre"],
  EN_ATTENTE: ["En attente", "attente"], EN_VERIFICATION: ["En vérification", "attente"], CONFIRME: ["Confirmé", "ok"], DOUBLON: ["Doublon détecté", "alerte"], CORRIGE: ["Annulé par correction", "neutre"], INTROUVABLE: ["Transaction introuvable", "alerte"],
  AGENT_AFFECTE: ["Agent affecté", "attente"], PROGRAMMEE: ["Programmée", "attente"], EFFECTUEE: ["Effectuée", "ok"], CONFIRMEE: ["Confirmée", "ok"],
  DEMANDE: ["Demandé", "attente"], PROGRAMME: ["Programmé", "attente"], EFFECTUE: ["Effectué", "ok"],
  VALIDE: ["Validé", "ok"], ILLISIBLE: ["Illisible", "alerte"], INCOMPLET: ["Incomplet", "alerte"],
  A_VERIFIER: ["À vérifier", "attente"], ACCEPTEE: ["Acceptée", "ok"], REFUSEE: ["Refusée", "alerte"], CONSERVEE: ["Conservée", "ok"], RESTITUEE: ["Restituée", "neutre"], EN_LITIGE: ["En litige", "alerte"],
  NOUVEAU: ["Nouveau", "attente"], EN_COURS: ["En cours", "attente"], ATTENTE_CLIENT: ["En attente du client", "attente"], A_VOUS: ["À vous de répondre", "alerte"], TRANSMIS_ADMINISTRATION: ["Transmis à l'administration", "attente"], RESOLU: ["Résolu", "ok"], CLOTURE: ["Clôturé", "neutre"],
  OUVERTE: ["Ouverte", "attente"], EN_TRAITEMENT: ["En traitement", "attente"], RESOLUE: ["Résolue", "ok"], REJETEE: ["Rejetée", "alerte"],
  PUBLIEE: ["Publiée", "ok"], DESACTIVEE: ["Désactivée", "neutre"], ARCHIVEE: ["Archivée", "neutre"],
  APPROUVEE: ["Appliquée", "ok"], EXPIREE: ["Expirée", "neutre"],
  A_SIGNER: ["À signer", "attente"], SIGNE: ["Signé", "ok"], SUSPENDU: ["Suspendu", "alerte"], FERME: ["Fermé", "neutre"],
  UTILISE: ["Utilisé", "ok"], EXPIRE: ["Expiré", "neutre"], REVOQUE: ["Révoqué", "neutre"], VALABLE: ["Valable", "ok"],
};

export function Statut({ code }: { code: string }) {
  const [libelle, ton] = STATUTS[code] ?? [code, "neutre"];
  const [classes, Icone] = code === "REFUSE" || code === "REFUSEE" ? [STYLES.alerte[0], CircleX] : STYLES[ton];
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold whitespace-nowrap ${classes}`}><Icone className="size-4 shrink-0" aria-hidden />{libelle}</span>;
}
