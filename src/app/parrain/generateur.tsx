"use client";
import { useState, useTransition } from "react";
import { Copy } from "lucide-react";
import { Bandeau } from "@/components/ui/bandeau";
import { creerCode, type EtatCode } from "@/modules/parrainage/actions";

export function Generateur() {
  const [etat, setEtat] = useState<EtatCode>({});
  const [copie, setCopie] = useState(false);
  const [enCours, demarrer] = useTransition();
  return (
    <section className="carte space-y-4" aria-live="polite">
      {etat.message && <Bandeau ton="erreur">{etat.message}</Bandeau>}
      {etat.code && (
        <div className="rounded-lg bg-menthe p-5">
          <p>Transmettez ce code à la personne que vous recommandez. Il est valable {etat.minutes} minutes et ne sera plus affiché.</p>
          <p data-testid="code" className="montant mt-3 text-3xl font-extrabold tracking-widest text-foret">{etat.code}</p>
          <button type="button" className="btn-secondaire mt-4 w-full" onClick={async () => { await navigator.clipboard.writeText(etat.code!); setCopie(true); }}><Copy className="size-5" aria-hidden />{copie ? "Code copié" : "Copier le code"}</button>
        </div>
      )}
      <button type="button" disabled={enCours} onClick={() => demarrer(async () => { setCopie(false); setEtat(await creerCode()); })} className="btn-principal w-full">Générer un code de recommandation</button>
    </section>
  );
}
