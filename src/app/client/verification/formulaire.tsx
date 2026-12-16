"use client";
import { useActionState, useState, useTransition } from "react";
import { Bandeau } from "@/components/ui/bandeau";
import { Champ } from "@/components/ui/champ";
import { confirmerEmail, renvoyerCodeEmail, type Etat } from "@/modules/auth/actions-compte";

export function FormulaireVerification() {
  const [etat, action, enCours] = useActionState(confirmerEmail, {});
  const [renvoi, setRenvoi] = useState<Etat>({});
  const [envoi, demarrer] = useTransition();
  return (
    <form action={action} className="carte space-y-5">
      {etat.message && <Bandeau ton="erreur">{etat.message}</Bandeau>}{renvoi.message && <Bandeau ton="erreur">{renvoi.message}</Bandeau>}{renvoi.succes && <Bandeau ton="succes">{renvoi.succes}</Bandeau>}
      <Champ libelle="Code à 6 chiffres" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} required />
      <button type="submit" disabled={enCours} className="btn-principal w-full">Confirmer mon adresse</button>
      <button type="button" disabled={envoi} onClick={() => demarrer(async () => setRenvoi(await renvoyerCodeEmail()))} className="btn-secondaire w-full">Recevoir un nouveau code</button>
    </form>
  );
}
