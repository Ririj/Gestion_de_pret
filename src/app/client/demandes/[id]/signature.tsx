"use client";
import { useState, useTransition } from "react";
import { Formulaire } from "@/components/formulaire";
import { Bandeau } from "@/components/ui/bandeau";
import type { Etat } from "@/lib/action";
import { demanderCodeSignature, signerContrat } from "@/modules/demandes/actions";

export function Signature({ id }: { id: string }) {
  const [envoi, setEnvoi] = useState<Etat>({});
  const [occupe, demarrer] = useTransition();
  return (
    <div className="space-y-5">
      {envoi.message && <Bandeau ton="erreur">{envoi.message}</Bandeau>}{envoi.succes && <Bandeau ton="succes">{envoi.succes}</Bandeau>}
      <button type="button" disabled={occupe} onClick={() => demarrer(async () => setEnvoi(await demanderCodeSignature(id)))} className="btn-secondaire w-full">Recevoir mon code de signature</button>
      <Formulaire action={signerContrat} fixe={{ id }} bouton="Signer" champs={[{ nom: "lu", type: "case", libelle: "J'ai lu et j'accepte ces documents." }, { nom: "code", libelle: "Code reçu par e-mail", type: "nombre", max: 8 }]} />
    </div>
  );
}
