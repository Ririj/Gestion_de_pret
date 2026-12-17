import { notFound } from "next/navigation";
import { FormulaireSensible } from "@/components/formulaire-sensible";
import { Donnees, EnTete } from "@/components/ui/page";
import { Statut } from "@/components/ui/statut";
import { db } from "@/lib/db";
import { enDate, enDateHeure, telephone } from "@/lib/format";
import { EQUIPE, POUVOIRS, pouvoirsDe, ROLES } from "@/modules/auth/permissions";
import { exiger } from "@/modules/auth/session";

export const metadata = { title: "Compte utilisateur" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const s = await exiger("configuration.gerer");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const u = await db.user.findUnique({ where: { id }, include: { roles: true, powers: true, logins: { where: { success: true }, orderBy: { createdAt: "desc" }, take: 1 } } });
  if (!u) notFound();
  const roles = u.roles.map((r) => r.roleCode), suspendre = u.status === "ACTIF", admin = roles.includes("ADMIN") && !roles.includes("SUPER_ADMIN"), pouvoirs = pouvoirsDe(roles, u.powers.map((p) => p.permissionCode));
  const bloc = (titre: string, contenu: React.ReactNode, ouvert = false) => <details className="carte" open={ouvert}><summary className="min-h-11 content-center text-lg font-bold text-foret">{titre}</summary><div className="mt-4">{contenu}</div></details>;
  return (
    <div className="max-w-2xl">
      <EnTete titre={`${u.firstName} ${u.lastName}`} retour={["/admin/utilisateurs", "Utilisateurs"]} action={<Statut code={u.status} />} />
      <section className="carte mb-5"><Donnees lignes={[["Téléphone", telephone(u.phone)], ["E-mail", u.email ?? "Non renseigné"], ["E-mail confirmé", u.emailVerifiedAt ? "Oui" : "Non"], ["Rôles", roles.map((r) => ROLES[r].label).join(", ")], ...(admin ? [["Pouvoirs confiés", pouvoirs.length ? pouvoirs.map((p) => POUVOIRS[p].label).join(", ") : "Aucun"]] as const : []), ["Second facteur", u.totpEnabledAt ? `Actif depuis le ${enDate(u.totpEnabledAt)}` : roles.some((r) => EQUIPE.includes(r)) ? "À configurer à la prochaine connexion" : "Non requis"], ["Dernière connexion", enDateHeure(u.logins[0]?.createdAt)], ["Créé le", enDate(u.createdAt)]]} /></section>
      {u.id === s.user.id ? <p className="text-sourdine">Vous ne pouvez pas modifier votre propre accès.</p> : (
        <div className="space-y-4">
          {admin && bloc("Confier ou retirer des pouvoirs", <>
            <p className="mb-5 text-sourdine">Utile quand l&apos;équipe est petite : cet administrateur garde son travail et reçoit en plus ce que vous cochez. Décochez pour retirer. La personne devra se reconnecter.</p>
            <FormulaireSensible key={pouvoirs.join()} operation="compte_pouvoirs" fixe={{ userId: u.id }} champs={[{ nom: "pouvoirs", libelle: "Pouvoirs", type: "cases", options: Object.entries(POUVOIRS).map(([k, p]) => [k, `${p.label} : ${p.detail}`]), aide: "Les taux, les paramètres et les comptes restent réservés au super administrateur." }]} valeurs={{ pouvoirs }} bouton="Enregistrer les pouvoirs" />
          </>, true)}
          {bloc("Changer les rôles", <FormulaireSensible operation="compte_roles" fixe={{ userId: u.id }} champs={[{ nom: "roles", libelle: "Rôles", type: "cases", options: Object.entries(ROLES).map(([k, r]) => [k, r.label]) }]} valeurs={{ roles }} bouton="Enregistrer les rôles" />)}
          {bloc(suspendre ? "Suspendre ce compte" : "Réactiver ce compte", <FormulaireSensible operation="compte_statut" fixe={{ userId: u.id, statut: suspendre ? "SUSPENDU" : "ACTIF" }} bouton={suspendre ? "Suspendre et déconnecter" : "Réactiver"} />)}
          {u.totpEnabledAt && bloc("Téléphone perdu : réinitialiser le second facteur", <FormulaireSensible operation="compte_second_facteur" fixe={{ userId: u.id }} bouton="Réinitialiser" />)}
        </div>
      )}
    </div>
  );
}
