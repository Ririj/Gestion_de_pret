import Link from "next/link";
import { redirect } from "next/navigation";
import { Bandeau } from "@/components/ui/bandeau";
import { EnTete } from "@/components/ui/page";
import { clientCourant } from "@/modules/auth/client";
import { FormulaireVerification } from "./formulaire";

export const metadata = { title: "Confirmer mon adresse e-mail" };

export default async function Page({ searchParams }: { searchParams: Promise<{ bienvenue?: string; envoi?: string }> }) {
  const { user } = await clientCourant();
  if (user.emailVerifiedAt) redirect("/client");
  const { bienvenue, envoi } = await searchParams;
  return (
    <div className="max-w-lg">
      {bienvenue && <div className="mb-6"><Bandeau ton="succes">Votre compte est créé. Bienvenue, {user.firstName} !</Bandeau></div>}
      {envoi === "echec" && <div className="mb-6"><Bandeau ton="erreur">L'e-mail n'a pas pu être envoyé. Votre compte est bien créé, mais votre adresse n'est pas confirmée : demandez un nouveau code dans quelques minutes.</Bandeau></div>}
      <EnTete titre="Confirmez votre adresse e-mail" intro={user.email ? `Entrez le code envoyé à ${user.email}. Il est valable 5 minutes. Cette étape est nécessaire avant une demande de prêt.` : "Votre compte n'a pas encore d'adresse e-mail. Ajoutez-la dans votre profil pour recevoir un code."} />
      {user.email && <FormulaireVerification />}
      <p className="mt-5"><Link href="/client/profil" className="lien inline-block py-1">{user.email ? "Corriger mon adresse e-mail" : "Ajouter mon adresse e-mail"}</Link></p>
    </div>
  );
}
