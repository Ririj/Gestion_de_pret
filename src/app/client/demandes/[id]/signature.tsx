"use client";
import { Formulaire } from "@/components/formulaire";
import { signerContrat } from "@/modules/demandes/actions";

/** Le client signe avec le mot de passe de son compte : aucun code par e-mail. */
export function Signature({ id }: { id: string }) {
  return <Formulaire action={signerContrat} fixe={{ id }} bouton="Signer" champs={[{ nom: "lu", type: "case", libelle: "J'ai lu et j'accepte ces documents." }, { nom: "motDePasse", libelle: "Votre mot de passe", type: "motdepasse", aide: "Celui qui vous sert à vous connecter. Il confirme que c'est bien vous qui signez." }]} />;
}
