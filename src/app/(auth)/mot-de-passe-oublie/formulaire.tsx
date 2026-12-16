"use client";
import { useActionState, useState } from "react";
import { NouveauMotDePasse } from "@/components/nouveau-mot-de-passe";
import { Bandeau } from "@/components/ui/bandeau";
import { Champ } from "@/components/ui/champ";
import { demanderReinitialisation, reinitialiserMotDePasse } from "@/modules/auth/actions-compte";

function Saisie({ telephone, info, retour }: { telephone: string; info?: string; retour: () => void }) {
  const [etat, action, enCours] = useActionState(reinitialiserMotDePasse, {});
  return (
    <form action={action} className="mt-6 space-y-5">
      {etat.message ? <Bandeau ton="erreur">{etat.message}</Bandeau> : info && <Bandeau>{info}</Bandeau>}
      <input type="hidden" name="telephone" value={telephone} />
      <Champ libelle="Code reçu par e-mail" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} required />
      <NouveauMotDePasse erreurs={etat.erreurs} />
      <button type="submit" disabled={enCours} className="btn-principal w-full">{enCours ? "Enregistrement…" : "Enregistrer le nouveau mot de passe"}</button>
      <button type="button" onClick={retour} className="btn-secondaire w-full">Demander un autre code</button>
    </form>
  );
}

export function FormulaireOubli() {
  const [etat, action, enCours] = useActionState(demanderReinitialisation, {});
  const [cache, setCache] = useState<typeof etat | null>(null);
  if (etat.etape === "code" && cache !== etat) return <Saisie telephone={etat.telephone ?? ""} info={etat.succes} retour={() => setCache(etat)} />;
  return (
    <form action={action} className="mt-6 space-y-5">
      {etat.message && <Bandeau ton="erreur">{etat.message}</Bandeau>}
      <Champ libelle="Numéro de téléphone du compte" name="telephone" type="tel" inputMode="tel" autoComplete="tel" required defaultValue={etat.telephone} />
      <button type="submit" disabled={enCours} className="btn-principal w-full">{enCours ? "Envoi…" : "Recevoir un code"}</button>
    </form>
  );
}
