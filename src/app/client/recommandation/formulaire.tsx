"use client";
import { useActionState } from "react";
import { Bandeau } from "@/components/ui/bandeau";
import { Champ } from "@/components/ui/champ";
import { validerRecommandation } from "@/modules/parrainage/actions";

export function FormulaireRecommandation() {
  const [etat, action, enCours] = useActionState(validerRecommandation, {});
  return (
    <form action={action} className="carte space-y-5">
      {etat.message && <Bandeau ton="erreur">{etat.message}</Bandeau>}
      <Champ libelle="Code de recommandation" name="code" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={12} required aide="8 lettres et chiffres, par exemple ABCD-2345." />
      <button type="submit" disabled={enCours} className="btn-principal w-full">Vérifier le code</button>
    </form>
  );
}
