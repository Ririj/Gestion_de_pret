import Link from "next/link";
import { Donnees, EnTete } from "@/components/ui/page";
import { enDate, telephone } from "@/lib/format";
import { clientCourant } from "@/modules/auth/client";
import { FormulaireProfil } from "./formulaire";

export const metadata = { title: "Mon profil" };

export default async function Page() {
  const { user, borrower } = await clientCourant();
  return (
    <>
      <EnTete titre="Mon profil" />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="carte"><h2 className="text-xl">Mon identité</h2><div className="mt-3"><Donnees lignes={[["Nom", user.lastName], ["Prénom", user.firstName], ["Téléphone", telephone(user.phone)], ["E-mail confirmé", user.emailVerifiedAt ? "Oui" : <Link key="v" href="/client/verification" className="lien">Confirmer</Link>], ["Numéro de client", borrower.reference], ["Client depuis", enDate(user.createdAt)]]} /></div><p className="mt-3 text-sm text-sourdine">Pour corriger votre nom ou votre numéro, contactez le service clientèle.</p></section>
        <div className="space-y-6">
          <section className="carte"><h2 className="text-xl">Mes coordonnées</h2><FormulaireProfil key={user.email} email={user.email ?? ""} ville={user.city} quartier={user.district} /></section>
          <section className="carte"><h2 className="text-xl">Mot de passe et appareils</h2><p className="mt-2">Modifiez votre mot de passe ou déconnectez un téléphone perdu.</p><Link href="/securite" className="btn-secondaire mt-4 w-full">Ouvrir ma sécurité</Link></section>
        </div>
      </div>
    </>
  );
}
