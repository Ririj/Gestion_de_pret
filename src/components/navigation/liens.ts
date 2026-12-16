import {
  Archive, BadgeCheck, Banknote, Bell, BookOpen, Calculator, ChartNoAxesCombined, CircleHelp, ClipboardList, Cog, FileSignature, FileText, FolderOpen, Gem, HandCoins, History, House,
  Image, KeyRound, LayoutGrid, MessageSquare, Newspaper, ReceiptText, ScrollText, ShieldAlert, Smartphone, TriangleAlert, User, UserCog, Users, Wallet, type LucideIcon,
} from "lucide-react";

export const ICONES = {
  Archive, BadgeCheck, Banknote, Bell, BookOpen, Calculator, ChartNoAxesCombined, CircleHelp, ClipboardList, Cog, FileSignature, FileText, FolderOpen, Gem, HandCoins, History, House,
  Image, KeyRound, LayoutGrid, MessageSquare, Newspaper, ReceiptText, ScrollText, ShieldAlert, Smartphone, TriangleAlert, User, UserCog, Users, Wallet,
} satisfies Record<string, LucideIcon>;

export type Lien = { href: string; texte: string; icone: keyof typeof ICONES; court?: string };
export type Groupe = { titre?: string; liens: Lien[] };

export const MENU_CLIENT: Groupe[] = [
  { liens: [{ href: "/client", texte: "Accueil", icone: "House" }, { href: "/client/demande", texte: "Faire une demande de prêt", icone: "HandCoins" }, { href: "/client/simuler", texte: "Simuler mon prêt", icone: "Calculator" }] },
  { titre: "Mon argent", liens: [
    { href: "/client/prets", texte: "Mes prêts", icone: "Wallet", court: "Prêts" }, { href: "/client/remboursements", texte: "Mes remboursements", icone: "Banknote", court: "Rembourser" },
    { href: "/client/garanties", texte: "Mes garanties", icone: "Gem" }, { href: "/client/documents", texte: "Mes documents", icone: "FolderOpen" }, { href: "/client/operations", texte: "Mes opérations", icone: "History" },
  ] },
  { titre: "Échanges", liens: [
    { href: "/client/actualites", texte: "Actualités et opportunités", icone: "Newspaper" }, { href: "/client/messages", texte: "Assistance et messagerie", icone: "MessageSquare", court: "Messages" },
    { href: "/client/reclamations", texte: "Mes réclamations", icone: "ShieldAlert" }, { href: "/client/notifications", texte: "Notifications", icone: "Bell" },
  ] },
  { titre: "Mon compte", liens: [{ href: "/client/fidelite", texte: "Mon score et ma fidélité", icone: "BadgeCheck" }, { href: "/client/recommandation", texte: "Ma recommandation", icone: "KeyRound" }, { href: "/client/profil", texte: "Mon profil", icone: "User" }, { href: "/client/aide", texte: "Centre d'aide", icone: "CircleHelp" }] },
];
export const BARRE_CLIENT: Lien[] = [
  { href: "/client", texte: "Accueil", icone: "House" }, { href: "/client/prets", texte: "Prêts", icone: "Wallet" }, { href: "/client/remboursements", texte: "Rembourser", icone: "Banknote" },
  { href: "/client/messages", texte: "Messages", icone: "MessageSquare" }, { href: "/client/menu", texte: "Plus", icone: "LayoutGrid" },
];
