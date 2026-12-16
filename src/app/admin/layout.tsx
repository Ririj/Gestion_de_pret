import { Coquille } from "@/components/coquille";
import { Cloche } from "@/components/notifications";
import { menuAdmin } from "@/modules/admin/menu";
import { exiger } from "@/modules/auth/session";

export const metadata = { title: "Administration", robots: { index: false } };

export default async function Espace({ children }: { children: React.ReactNode }) {
  const s = await exiger("espace.admin");
  return <Coquille session={s} groupes={menuAdmin(s.permissions)} titre={s.roles.includes("SUPER_ADMIN") ? "Espace super administrateur" : "Administration"} accueil="/admin" outils={<Cloche userId={s.user.id} href="/admin/mes-notifications" />}>{children}</Coquille>;
}
