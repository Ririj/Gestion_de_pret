"use client";
import { useActionState, useState } from "react";
import { Bandeau } from "@/components/ui/bandeau";
import { Champ } from "@/components/ui/champ";
import { modifierProfil } from "@/modules/auth/actions-compte";

export function FormulaireProfil({ email, ville, quartier }: { email: string; ville: string; quartier: string }) {
  const [etat, action, enCours] = useActionState(modifierProfil, {});
  const [change, setChange] = useState(false);
  return (
    <form action={action} className="mt-4 space-y-5">
      {etat.message && <Bandeau ton="erreur">{etat.message}</Bandeau>}
      {etat.succes && <Bandeau ton="succes">{etat.succes}</Bandeau>}
      <Champ libelle="Adresse e-mail" name="email" type="email" autoComplete="email" required defaultValue={email} onChange={(e) => setChange(e.target.value.trim().toLowerCase() !== email)} erreur={etat.erreurs?.email} />
      {(change || etat.erreurs?.motDePasse) && <Champ libelle="Votre mot de passe actuel" name="motDePasse" type="password" autoComplete="current-password" required aide="Nécessaire pour changer d'adresse : elle reçoit vos codes." erreur={etat.erreurs?.motDePasse} />}
      <div className="grid gap-5 sm:grid-cols-2"><Champ libelle="Ville" name="ville" required defaultValue={ville} erreur={etat.erreurs?.ville} /><Champ libelle="Quartier" name="quartier" required defaultValue={quartier} erreur={etat.erreurs?.quartier} /></div>
      <button type="submit" disabled={enCours} className="btn-principal w-full">Enregistrer</button>
    </form>
  );
}
