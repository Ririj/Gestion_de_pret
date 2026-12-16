import { Coquille } from "@/components/coquille";
import { exiger } from "@/modules/auth/session";

export const metadata = { title: "Espace recommandeur", robots: { index: false } };

export default async function Espace({ children }: { children: React.ReactNode }) {
  return <Coquille session={await exiger("espace.parrain")} groupes={[{ liens: [{ href: "/parrain", texte: "Mes codes", icone: "KeyRound" }] }]} titre="Espace recommandeur" accueil="/parrain">{children}</Coquille>;
}
