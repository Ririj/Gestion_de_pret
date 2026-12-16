import { notFound } from "next/navigation";
import { FormulaireSensible } from "@/components/formulaire-sensible";
import { Donnees, EnTete } from "@/components/ui/page";
import { Statut } from "@/components/ui/statut";
import { db } from "@/lib/db";
import { enDate, enDateHeure, telephone } from "@/lib/format";
import { EQUIPE, ROLES } from "@/modules/auth/permissions";
import { exiger } from "@/modules/auth/session";

export const metadata = { title: "Compte utilisateur" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const s = await exiger("configuration.gerer");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const u = await db.user.findUnique({ where: { id }, include: { roles: true, logins: { where: { success: true }, orderBy: { createdAt: "desc" }, take: 1 } } });
  if (!u) notFound();
  const roles = u.roles.map((r) => r.roleCode), suspendre = u.status === "ACTIF";
  const bloc = (titre: string, contenu: React.ReactNode) => <details className="carte"><summary className="min-h-11 content-center text-lg font-bold text-foret">{titre}</summary><div className="mt-4">{contenu}</div></details>;
  return (
    <div className="max-w-2xl">
      <EnTete titre={`${u.firstName} ${u.lastName}`} retour={["/admin/utilisateurs", "Utilisateurs"]} action={<Statut code={u.status} />} />
      <section className="carte mb-5"><Donnees lignes={[["Téléphone", telephone(u.phone)], ["E-mail", u.email ?? "Non renseigné"], ["E-mail confirmé", u.emailVerifiedAt ? "Oui" : "Non"], ["Rôles", roles.map((r) => ROLES[r].label).join(", ")], ["Second facteur", u.totpEnabledAt ? `Actif depuis le ${enDate(u.totpEnabledAt)}` : roles.some((r) => EQUIPE.includes(r)) ? "À configurer à la prochaine connexion" : "Non requis"], ["Dernière connexion", enDateHeure(u.logins[0]?.createdAt)], ["Créé le", enDate(u.createdAt)]]} /></section>
      {u.id === s.user.id ? <p className="text-sourdine">Vous ne pouvez pas modifier votre propre accès.</p> : (
        <div className="space-y-4">
          {bloc("Changer les rôles", <FormulaireSensible operation="compte_roles" fixe={{ userId: u.id }} champs={[{ nom: "roles", libelle: "Rôles", type: "cases", options: Object.entries(ROLES).map(([k, r]) => [k, r.label]) }]} valeurs={{ roles }} bouton="Enregistrer les rôles" />)}
          {bloc(suspendre ? "Suspendre ce compte" : "Réactiver ce compte", <FormulaireSensible operation="compte_statut" fixe={{ userId: u.id, statut: suspendre ? "SUSPENDU" : "ACTIF" }} bouton={suspendre ? "Suspendre et déconnecter" : "Réactiver"} />)}
          {u.totpEnabledAt && bloc("Téléphone perdu : réinitialiser le second facteur", <FormulaireSensible operation="compte_second_facteur" fixe={{ userId: u.id }} bouton="Réinitialiser" />)}
        </div>
      )}
    </div>
  );
}
