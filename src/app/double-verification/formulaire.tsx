"use client";
import { useActionState } from "react";
import { CodesSecours } from "@/components/codes-secours";
import { Bandeau } from "@/components/ui/bandeau";
import { Champ } from "@/components/ui/champ";
import { activerSecondFacteur, passerSecondFacteur } from "@/modules/auth/actions-compte";

/** Un seul composant pour tous les états : les codes de secours restent affichés après l'activation. */
export function DoubleVerification({ mode, qr, secret }: { mode: "activer" | "saisir" | "termine"; qr?: string; secret?: string }) {
  const [a, activer, activation] = useActionState(activerSecondFacteur, {});
  const [v, passer, passage] = useActionState(passerSecondFacteur, {});
  if (a.codes) return <><h1 className="text-3xl">Second facteur activé</h1><div className="mt-6"><CodesSecours codes={a.codes} /></div><a href="/admin" className="btn-principal mt-7 w-full">J'ai noté mes codes, continuer</a></>;
  if (mode === "termine") return <><h1 className="text-3xl">Votre identité est confirmée</h1><a href="/admin" className="btn-principal mt-7 w-full">Ouvrir mon espace</a></>;
  if (mode === "saisir")
    return (
      <>
        <h1 className="text-3xl">Confirmez votre identité</h1><p className="mt-3">Ouvrez votre application d'authentification et entrez le code affiché. Sans votre téléphone, utilisez un code de secours.</p>
        <form action={passer} className="mt-6 space-y-5">{v.message && <Bandeau ton="erreur">{v.message}</Bandeau>}<Champ libelle="Code à 6 chiffres ou code de secours" name="code" autoComplete="one-time-code" maxLength={14} required autoFocus /><button type="submit" disabled={passage} className="btn-principal w-full">Confirmer</button></form>
      </>
    );
  return (
    <>
      <h1 className="text-3xl">Protégez votre accès</h1><p className="mt-3">Les comptes de l'équipe utilisent un second code, renouvelé toutes les 30 secondes sur votre téléphone.</p>
      <ol className="mt-6 list-decimal space-y-5 pl-5 marker:font-bold">
        <li>Installez une application d'authentification, par exemple Google Authenticator.</li>
        <li>Dans l'application, ajoutez un compte et scannez ce code.{qr && <div className="mt-3 w-52 rounded-lg border border-trait bg-white p-2" role="img" aria-label="Code QR à scanner" dangerouslySetInnerHTML={{ __html: qr }} />}<p className="mt-3 text-sm">Impossible de scanner ? Entrez cette clé :</p><p data-testid="secret" className="font-bold tracking-wider break-all">{secret?.match(/.{1,4}/g)?.join(" ")}</p></li>
        <li>Entrez le code affiché par l'application.</li>
      </ol>
      <form action={activer} className="mt-5 space-y-5">{a.message && <Bandeau ton="erreur">{a.message}</Bandeau>}<Champ libelle="Code à 6 chiffres" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required /><button type="submit" disabled={activation} className="btn-principal w-full">Activer</button></form>
    </>
  );
}
