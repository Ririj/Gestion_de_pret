"use client";
import { useActionState } from "react";
import { Bandeau } from "@/components/ui/bandeau";
import { Champ } from "@/components/ui/champ";
import { connecter } from "@/modules/auth/actions";

export function FormulaireConnexion() {
  const [etat, action, enCours] = useActionState(connecter, {});
  return (
    <form action={action} className="mt-6 space-y-5">
      {etat.message && <Bandeau ton="erreur">{etat.message}</Bandeau>}
      <Champ libelle="Numéro de téléphone" name="telephone" type="tel" inputMode="tel" autoComplete="username" required defaultValue={etat.valeurs?.telephone} />
      <Champ libelle="Mot de passe" name="motDePasse" type="password" autoComplete="current-password" required />
      <button type="submit" disabled={enCours} className="btn-principal w-full">{enCours ? "Connexion en cours…" : "Me connecter"}</button>
    </form>
  );
}
