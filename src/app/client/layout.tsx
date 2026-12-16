import { Coquille } from "@/components/coquille";
import { BARRE_CLIENT, MENU_CLIENT } from "@/components/navigation/liens";
import { Cloche } from "@/components/notifications";
import { clientCourant } from "@/modules/auth/client";

export const metadata = { title: "Mon espace", robots: { index: false } };

export default async function Espace({ children }: { children: React.ReactNode }) {
  const s = await clientCourant();
  return <Coquille session={s} groupes={MENU_CLIENT} barre={BARRE_CLIENT} titre="Mon espace" accueil="/client" outils={<Cloche userId={s.user.id} href="/client/notifications" />}>{children}</Coquille>;
}
