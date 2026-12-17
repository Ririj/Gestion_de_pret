import type { RoleCode } from "@/generated/prisma/client";

export const PERMISSIONS = {
  "espace.client": "Accéder à son espace personnel",
  "espace.parrain": "Accéder à l'espace recommandeur",
  "espace.agent": "Accéder aux missions affectées",
  "espace.admin": "Accéder à l'administration",
  "dossiers.consulter": "Consulter tous les dossiers",
  "prets.approuver": "Approuver les tranches courantes",
  "prets.approuver_superieur": "Approuver la tranche supérieure",
  "paiements.confirmer": "Confirmer un paiement Orange Money",
  "especes.constater": "Constater une remise ou un encaissement",
  "corrections.demander": "Demander une correction",
  "corrections.valider": "Valider une correction",
  "capital.gerer": "Enregistrer les apports, retraits et transferts",
  "messagerie.repondre": "Répondre aux conversations affectées",
  "messagerie.superviser": "Consulter et affecter toutes les conversations",
  "reclamations.traiter": "Traiter les réclamations",
  "contenus.gerer": "Gérer les publications",
  "configuration.gerer": "Modifier les taux, rôles et paramètres",
  "audit.consulter": "Consulter le journal d'audit",
  "utilisateurs.consulter": "Consulter les comptes utilisateurs",
} as const;
export type Permission = keyof typeof PERMISSIONS;

/** Rôles soumis au second facteur. */
export const EQUIPE: RoleCode[] = ["SUPER_ADMIN", "ADMIN", "AGENT"];

const ADMIN: Permission[] = ["espace.admin", "dossiers.consulter", "prets.approuver", "paiements.confirmer", "especes.constater", "corrections.demander", "messagerie.repondre", "messagerie.superviser", "reclamations.traiter", "contenus.gerer"];

/** Matrice initiale. La base fait foi ensuite. */
export const ROLES: Record<RoleCode, { label: string; description: string; permissions: Permission[] }> = {
  SUPER_ADMIN: {
    label: "Super administrateur", description: "Propriétaire de la plateforme",
    permissions: [...ADMIN, "prets.approuver_superieur", "corrections.valider", "capital.gerer", "configuration.gerer", "audit.consulter", "utilisateurs.consulter"],
  },
  ADMIN: { label: "Administrateur", description: "Gestion des dossiers et validations", permissions: ADMIN },
  AGENT: { label: "Agent financier", description: "Remises, encaissements et conversations affectés", permissions: ["espace.agent", "especes.constater", "messagerie.repondre"] },
  PARRAIN: { label: "Recommandeur", description: "Recommandation de nouveaux clients", permissions: ["espace.parrain"] },
  CLIENT: { label: "Client", description: "Demande et suivi de prêts", permissions: ["espace.client"] },
};

/**
 * Pouvoirs que le super administrateur peut confier à un administrateur, puis retirer.
 * Les réglages, les comptes et les pouvoirs eux-mêmes ne se confient pas : sinon un administrateur pourrait tout se donner.
 */
export const POUVOIRS = {
  recommandeur: { label: "Recommandeur", detail: "créer des codes de recommandation", role: "PARRAIN" },
  agent: { label: "Agent financier", detail: "remettre et encaisser des espèces", role: "AGENT" },
  comptable: { label: "Comptable", detail: "enregistrer apports, retraits et transferts", permission: "capital.gerer" },
  corrections: { label: "Corrections", detail: "annuler une erreur de paiement sans attendre", permission: "corrections.valider" },
  grands_prets: { label: "Grands prêts", detail: "décider de la tranche supérieure et des dérogations", permission: "prets.approuver_superieur" },
  journal: { label: "Journal d'audit", detail: "lire toutes les actions", permission: "audit.consulter" },
} as const satisfies Record<string, { label: string; detail: string } & ({ role: RoleCode } | { permission: Permission })>;
export type Pouvoir = keyof typeof POUVOIRS;

export const pouvoirsDe = (roles: readonly RoleCode[], permissions: readonly string[]) =>
  (Object.keys(POUVOIRS) as Pouvoir[]).filter((k) => { const p = POUVOIRS[k]; return "role" in p ? roles.includes(p.role) : permissions.includes(p.permission); });
