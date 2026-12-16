"use client";
import { startTransition, useActionState, type FormEvent } from "react";
import Link from "next/link";
import { Bandeau } from "@/components/ui/bandeau";
import { Champ } from "@/components/ui/champ";
import { inscrire } from "@/modules/auth/actions";
import { NouveauMotDePasse } from "@/components/nouveau-mot-de-passe";

export function FormulaireInscription() {
  const [etat, action, enCours] = useActionState(inscrire, {});
  const e = etat.erreurs ?? {};
  // L'envoi manuel évite que React vide les champs après une erreur.
  const envoyer = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const donnees = new FormData(ev.currentTarget);
    startTransition(() => action(donnees));
  };
  return (
    <form action={action} onSubmit={envoyer} noValidate className="mt-6 space-y-8">
      {etat.message && <Bandeau ton="erreur">{etat.message}</Bandeau>}
      <fieldset className="space-y-5">
        <legend className="mb-4 text-xl font-bold text-foret">Vous</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <Champ libelle="Nom" name="nom" autoComplete="family-name" required erreur={e.nom} />
          <Champ libelle="Prénom" name="prenom" autoComplete="given-name" required erreur={e.prenom} />
        </div>
        <Champ libelle="Numéro de téléphone" name="telephone" type="tel" inputMode="tel" autoComplete="tel" required aide="Il vous servira pour vous connecter." erreur={e.telephone} />
        <Champ libelle="Adresse e-mail" name="email" type="email" autoComplete="email" required aide="Nous y envoyons un code de vérification." erreur={e.email} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Champ libelle="Ville" name="ville" autoComplete="address-level2" required erreur={e.ville} />
          <Champ libelle="Quartier" name="quartier" autoComplete="address-level3" required erreur={e.quartier} />
        </div>
      </fieldset>
      <fieldset className="space-y-5">
        <legend className="mb-4 text-xl font-bold text-foret">Votre mot de passe</legend>
        <NouveauMotDePasse nom="motDePasse" libelle="Mot de passe" erreurs={{ nouveau: e.motDePasse, confirmation: e.confirmation }} />
      </fieldset>
      <div>
        <label className="flex items-start gap-3"><input type="checkbox" name="conditions" className="mt-0.5 size-6 shrink-0 accent-emeraude" aria-invalid={Boolean(e.conditions)} /><span>J'accepte les <Link href="/conditions" target="_blank" className="lien">conditions d'utilisation</Link>.</span></label>
        {e.conditions && <p className="mt-2 text-sm font-semibold text-alerte">{e.conditions}</p>}
      </div>
      <button type="submit" disabled={enCours} className="btn-principal w-full">{enCours ? "Création du compte…" : "Créer mon compte"}</button>
    </form>
  );
}
