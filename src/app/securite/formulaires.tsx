"use client";
import { useActionState } from "react";
import { CodesSecours } from "@/components/codes-secours";
import { NouveauMotDePasse } from "@/components/nouveau-mot-de-passe";
import { Bandeau } from "@/components/ui/bandeau";
import { Champ } from "@/components/ui/champ";
import { changerMotDePasse, regenererCodesSecours } from "@/modules/auth/actions-compte";

export function FormulaireMotDePasse() {
  const [etat, action, enCours] = useActionState(changerMotDePasse, {});
  return (
    <form key={etat.succes ? "fait" : "saisie"} action={action} className="mt-4 space-y-5">
      {etat.message && <Bandeau ton="erreur">{etat.message}</Bandeau>}{etat.succes && <Bandeau ton="succes">{etat.succes}</Bandeau>}
      <Champ libelle="Mot de passe actuel" name="actuel" type="password" autoComplete="current-password" required erreur={etat.erreurs?.actuel} />
      <NouveauMotDePasse erreurs={etat.erreurs} />
      <button type="submit" disabled={enCours} className="btn-principal w-full">Modifier mon mot de passe</button>
    </form>
  );
}

export function FormulaireCodesSecours({ restants }: { restants: number }) {
  const [etat, action, enCours] = useActionState(regenererCodesSecours, {});
  if (etat.codes) return <div className="mt-4"><CodesSecours codes={etat.codes} /></div>;
  return (
    <form action={action} className="mt-4 space-y-5">
      {etat.message && <Bandeau ton="erreur">{etat.message}</Bandeau>}
      <p>Il vous reste {restants} code{restants > 1 ? "s" : ""} de secours. En créer de nouveaux annule les anciens.</p>
      <Champ libelle="Code de votre application" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required />
      <button type="submit" disabled={enCours} className="btn-secondaire w-full">Créer de nouveaux codes de secours</button>
    </form>
  );
}
