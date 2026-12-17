import type { Groupe, Lien } from "@/components/navigation/liens";
import type { Permission } from "@/modules/auth/permissions";

type LienAdmin = Lien & { permission?: Permission };
const l = (slug: string, texte: string, icone: Lien["icone"], permission?: Permission): LienAdmin => ({ href: `/admin/${slug}`, texte, icone, permission });

const MENU: { titre?: string; liens: LienAdmin[] }[] = [
  { liens: [{ href: "/admin", texte: "Vue générale", icone: "House" }] },
  { titre: "Activité", liens: [l("demandes", "Demandes", "ClipboardList"), l("prets-actifs", "Prêts actifs", "Wallet"), l("prets-en-retard", "Prêts en retard", "TriangleAlert"), l("prets-soldes", "Prêts soldés", "BadgeCheck"), l("garanties", "Garanties", "Gem"), l("contrats", "Contrats", "FileSignature")] },
  { titre: "Argent", liens: [l("decaissements", "Décaissements", "HandCoins"), l("remboursements", "Remboursements", "Banknote"), l("paiements-orange-money", "Paiements Orange Money", "Smartphone"), l("paiements-especes", "Paiements en espèces", "Archive"), l("rendez-vous", "Rendez-vous espèces", "Users"), l("caisse", "Caisse et capital", "Wallet"), l("preuves", "Preuves de paiement", "Image")] },
  { titre: "Clients", liens: [l("emprunteurs", "Emprunteurs", "Users"), l("recommandeurs", "Recommandeurs", "User"), l("otp", "Codes de recommandation", "KeyRound")] },
  { titre: "Communication", liens: [l("messagerie", "Messagerie", "MessageSquare"), l("reclamations", "Réclamations", "ShieldAlert"), l("publications", "Publications", "Newspaper"), l("notifications", "Notifications envoyées", "Bell")] },
  { titre: "Contrôle", liens: [l("rapports", "Rapports", "ChartNoAxesCombined"), l("grand-livre", "Grand livre", "ScrollText"), l("utilisateurs", "Utilisateurs", "UserCog", "utilisateurs.consulter"), l("validations", "Validations", "BadgeCheck", "configuration.gerer"), l("parametres", "Paramètres", "Cog", "configuration.gerer"), l("audit", "Journal d'audit", "ScrollText", "audit.consulter")] },
];

/** Passage d'un espace à l'autre, pour une personne qui cumule plusieurs rôles. */
const ESPACES: (Lien & { permission: Permission })[] = [
  { href: "/admin", texte: "Administration", icone: "House", permission: "espace.admin" }, { href: "/agent", texte: "Espace agent", icone: "HandCoins", permission: "espace.agent" }, { href: "/parrain", texte: "Espace recommandeur", icone: "KeyRound", permission: "espace.parrain" },
];
export function autresEspaces(permissions: Set<string>, ici: string): Groupe[] {
  const liens = ESPACES.filter((x) => x.href !== ici && permissions.has(x.permission)).map(({ permission: _, ...x }) => x);
  return liens.length ? [{ titre: "Mes autres espaces", liens }] : [];
}

export const menuAdmin = (permissions: Set<string>): Groupe[] => {
  const [accueil, ...suite] = MENU.map((g) => ({ titre: g.titre, liens: g.liens.filter((x) => !x.permission || permissions.has(x.permission)).map(({ permission: _, ...x }) => x) }));
  return [accueil!, ...autresEspaces(permissions, "/admin"), ...suite];
};
