import { Coquille } from "@/components/coquille";
import { Cloche } from "@/components/notifications";
import { autresEspaces } from "@/modules/admin/menu";
import { exiger } from "@/modules/auth/session";

export const metadata = { title: "Espace agent", robots: { index: false } };

export default async function Espace({ children }: { children: React.ReactNode }) {
  const s = await exiger("espace.agent");
  return <Coquille session={s} groupes={[{ liens: [{ href: "/agent", texte: "Mes missions", icone: "ClipboardList" }, { href: "/agent/messages", texte: "Mes conversations", icone: "MessageSquare" }, { href: "/agent/notifications", texte: "Notifications", icone: "Bell" }] }, ...autresEspaces(s.permissions, "/agent")]} titre="Espace agent" accueil="/agent" outils={<Cloche userId={s.user.id} href="/agent/notifications" />}>{children}</Coquille>;
}
