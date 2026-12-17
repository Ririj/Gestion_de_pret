import { Coquille } from "@/components/coquille";
import { autresEspaces } from "@/modules/admin/menu";
import { exiger } from "@/modules/auth/session";

export const metadata = { title: "Espace recommandeur", robots: { index: false } };

export default async function Espace({ children }: { children: React.ReactNode }) {
  const s = await exiger("espace.parrain");
  return <Coquille session={s} groupes={[{ liens: [{ href: "/parrain", texte: "Mes codes", icone: "KeyRound" }] }, ...autresEspaces(s.permissions, "/parrain")]} titre="Espace recommandeur" accueil="/parrain">{children}</Coquille>;
}
