export const CATEGORIES_MESSAGE: Record<string, string> = {
  INFORMATIONS_GENERALES: "Informations générales", DEMANDE_DE_PRET: "Demande de prêt", DECAISSEMENT: "Décaissement", REMBOURSEMENT: "Remboursement", PAIEMENT_NON_RECONNU: "Paiement non reconnu", INTERETS: "Intérêts",
  PENALITES: "Pénalités", GARANTIES: "Garanties", REFUS_DE_PRET: "Refus de prêt", CONNEXION: "Connexion", PROBLEME_TECHNIQUE: "Problème technique", AUTRE: "Autre demande",
};
export const CATEGORIES_RECLAMATION: Record<string, string> = { PAIEMENT: "Paiement", MONTANT: "Montant", INTERET: "Intérêt", PENALITE: "Pénalité", DECISION: "Décision", GARANTIE: "Garantie", DECAISSEMENT: "Décaissement", OPERATION: "Opération" };
export const TYPES_PUBLICATION: Record<string, string> = { ANNONCE: "Annonce", OFFRE: "Offre", CONSEIL: "Conseil", INFORMATION: "Information", CAMPAGNE: "Campagne", NOUVEAUTE: "Nouveauté", TUTORIEL: "Tutoriel", MAINTENANCE: "Maintenance" };
export const PUBLICS: Record<string, string> = { TOUS: "Tous les clients", NOUVEAUX_CLIENTS: "Clients sans prêt", PRET_ACTIF: "Clients avec un prêt en cours", CLIENTS_FIDELES: "Clients fidèles" };
/** Pages vers lesquelles un bouton de publication peut mener. Aucune adresse libre : pas de lien vers un autre site. */
export const DESTINATIONS: Record<string, string> = { "/client/simuler": "Simulateur", "/client/demande": "Demande de prêt", "/client/fidelite": "Score et fidélité", "/client/remboursements": "Remboursements", "/client/messages": "Messagerie", "/client/aide": "Centre d'aide", "/client/documents": "Documents" };
