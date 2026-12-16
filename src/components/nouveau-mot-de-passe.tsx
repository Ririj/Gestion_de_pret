"use client";
import { useState } from "react";
import { Check, Circle } from "lucide-react";
import { Champ } from "@/components/ui/champ";
import { REGLES_MOT_DE_PASSE } from "@/modules/auth/regles-mot-de-passe";

export function NouveauMotDePasse({ nom = "nouveau", libelle = "Nouveau mot de passe", erreurs = {} }: { nom?: string; libelle?: string; erreurs?: { nouveau?: string; confirmation?: string } }) {
  const [valeur, setValeur] = useState("");
  return (
    <>
      <div>
        <Champ libelle={libelle} name={nom} type="password" autoComplete="new-password" required value={valeur} onChange={(x) => setValeur(x.target.value)} erreur={erreurs.nouveau} />
        <ul className="mt-3 grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
          {REGLES_MOT_DE_PASSE.map((r) => {
            const ok = r.ok(valeur);
            return <li key={r.libelle} className={`flex items-center gap-2 ${ok ? "font-semibold text-emeraude-fonce" : "text-sourdine"}`}>{ok ? <Check className="size-5" aria-hidden /> : <Circle className="size-5" aria-hidden />}{r.libelle}<span className="sr-only">{ok ? " : respecté" : " : à respecter"}</span></li>;
          })}
        </ul>
      </div>
      <Champ libelle="Confirmer le mot de passe" name="confirmation" type="password" autoComplete="new-password" required erreur={erreurs.confirmation} />
    </>
  );
}
