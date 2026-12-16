import { Formulaire } from "@/components/formulaire";
import { EnTete } from "@/components/ui/page";
import { clientCourant } from "@/modules/auth/client";
import { CATEGORIES_MESSAGE } from "@/modules/contenus/libelles";
import { nouvelleConversation } from "@/modules/messagerie/actions";

export const metadata = { title: "Nouvelle conversation" };

export default async function Page({ searchParams }: { searchParams: Promise<{ sujet?: string }> }) {
  await clientCourant();
  const c = String((await searchParams).sujet ?? "");
  return (
    <div className="max-w-2xl">
      <EnTete titre="Nouvelle conversation" intro="Ne communiquez jamais votre mot de passe ni un code reçu par e-mail. Nous ne vous les demanderons pas ici." retour={["/client/messages", "Mes conversations"]} />
      <section className="carte"><Formulaire action={nouvelleConversation} valeurs={Object.hasOwn(CATEGORIES_MESSAGE, c) ? { categorie: c } : {}} champs={[{ nom: "categorie", libelle: "Votre question concerne", type: "choix", options: Object.entries(CATEGORIES_MESSAGE) }, { nom: "sujet", libelle: "Résumé", type: "texte", max: 120 }, { nom: "message", libelle: "Votre message", type: "zone", max: 2000 }, { nom: "piece", libelle: "Capture ou document", type: "fichier", facultatif: true }]} bouton="Envoyer mon message" /></section>
    </div>
  );
}
