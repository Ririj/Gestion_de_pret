import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { FormulaireRecommandation } from "@/app/client/recommandation/formulaire";
import { MesDocuments } from "@/components/documents";
import { Formulaire } from "@/components/formulaire";
import { Bandeau } from "@/components/ui/bandeau";
import { Donnees } from "@/components/ui/page";
import { calculerEcheancier, m } from "@/finance";
import { db } from "@/lib/db";
import { enDate, fcfa } from "@/lib/format";
import { clientCourant } from "@/modules/auth/client";
import { ajouterGarantie, passerEtape, retirerGarantie, sauverBrouillon, soumettreDemande, validerEtape } from "@/modules/demandes/actions";
import { demandeEnCours } from "@/modules/demandes/decision";
import { AIDES, champs, estSaisie, ETAPES, relire, reponses } from "@/modules/demandes/etapes";
import { derniersDocuments, detteDe, PIECES_FACULTATIVES, PIECES_OBLIGATOIRES, trancheDe } from "@/modules/demandes/etude";
import { exigencesDe, garantieNecessaire, ANCIENNETES, GARANTIES, MODES, OBJETS, options, SITUATIONS } from "@/modules/demandes/libelles";
import { lireParametres } from "@/modules/parametres/parametres";
import { parrainageDe } from "@/modules/parrainage/parrainage";
import { reglesActives, reglesSimulateur } from "@/modules/prets/regles";
import { fideliteDe } from "@/modules/fidelite/fidelite";

export const metadata = { title: "Ma demande" };

export default async function Page({ params }: { params: Promise<{ n: string }> }) {
  const { borrower, user } = await clientCourant();
  const n = Number((await params).n);
  if (!Number.isInteger(n) || n < 1 || n > 10) notFound();
  const [d, regles, { tranches }] = await Promise.all([demandeEnCours(borrower.id), Promise.all([fideliteDe(db, borrower.id).then((x) => reglesSimulateur(x.tauxRemise.toString())), lireParametres()]).then(([x, p]) => x && { ...x, rabais: p["parrainage.remise_pourcent"] }), reglesActives()]);
  if (!d || d.status !== "BROUILLON") redirect("/client/demande");
  if (n > d.currentStep) redirect(`/client/demande/etape/${d.currentStep}`);
  if (!regles) return <Bandeau>Les demandes sont momentanément fermées. Votre brouillon est conservé.</Bandeau>;

  const a = reponses(d.answers), dette = await detteDe(db, borrower.id, d.id);
  const montant = Number((a.e4?.montant ?? "").replace(/\D/g, "")) || 0;
  const tranche = trancheDe(dette.plus(montant), tranches);
  const suite = (texte: string) => <form action={passerEtape}><input type="hidden" name="etape" value={n} /><button type="submit" className="btn-principal w-full">{texte}</button></form>;

  let contenu: React.ReactNode;
  if (estSaisie(n)) {
    contenu = (
      <>
        {n === 4 && <section className="carte mb-5"><h2 className="text-lg">Ce qui est demandé selon le montant</h2>{dette.gt(0) && <p className="mt-2">Vos prêts en cours comptent aussi : il reste {fcfa(dette)} de capital à rembourser.</p>}<ul className="mt-3 divide-y divide-trait">{tranches.map((t) => <li key={t.id} className="py-3"><p className="font-bold">{t.maxAmount ? `Jusqu'à ${fcfa(t.maxAmount)}` : `À partir de ${fcfa(t.minAmount)}`}</p><p className="text-sourdine">{["Identité vérifiée", ...exigencesDe({ ...t, requiresSuperAdmin: false })].join(" ; ")}</p></li>)}</ul></section>}
        {n === 6 && montant > 0 && <section className="carte mb-5"><h2 className="text-lg">Pour {fcfa(montant)}, estimation</h2><ul className="mt-3 divide-y divide-trait">{Array.from({ length: regles.dureeMax - regles.dureeMin + 1 }, (_, i) => regles.dureeMin + i).map((mois) => { const e = calculerEcheancier({ capital: montant, taux: regles.taux, modeInteret: regles.modeInteret, modeRemboursement: regles.modesRemboursement[0]!, dureeMois: mois, dateDepart: new Date(), tauxRemise: regles.tauxRemise }); return <li key={mois} className="flex justify-between gap-4 py-2"><span>{mois} mois</span><span className="montant font-bold">{e.echeances.length > 1 ? `${e.echeances.length} × ` : ""}{fcfa(e.echeances[0]!.total)}</span></li>; })}</ul></section>}
        <section className="carte"><Formulaire key={n} action={validerEtape} sauvegarde={sauverBrouillon} champs={champs(regles)[n]} valeurs={a[`e${n}`]} fixe={{ _etape: String(n) }} bouton="Continuer" /></section>
      </>
    );
  } else if (n === 7) {
    const p = await parrainageDe(borrower.id);
    contenu = p ? <div className="space-y-5"><Bandeau ton="succes">Recommandation confirmée par {p.referrer.user.firstName} {p.referrer.user.lastName}.</Bandeau>{suite("Continuer")}</div> : (
      <div className="space-y-5">
        <p>{tranche?.requiresGuarantee ? "Pour ce montant, une garantie sera demandée même avec une recommandation." : "Si une personne connue de nous vous recommande, aucune garantie ne vous est demandée pour ce montant."}{regles.rabais > 0 && ` La recommandation réduit aussi vos intérêts de ${regles.rabais} %.`} La personne ne verra jamais votre dossier.</p>
        <FormulaireRecommandation />
        {tranche?.requiresReferral && !tranche.requiresGuarantee && <p className="text-sourdine">Sans recommandation, vous pouvez quand même emprunter : vous ajouterez une garantie à l&apos;étape 9.</p>}
        <form action={passerEtape}><input type="hidden" name="etape" value={7} /><button type="submit" className="btn-secondaire w-full">Continuer sans recommandation</button></form>
      </div>
    );
  } else if (n === 8) {
    const docs = await derniersDocuments(db, borrower.id);
    const pret = PIECES_OBLIGATOIRES.every((t) => docs.has(t) && !["REFUSE", "ILLISIBLE", "INCOMPLET"].includes(docs.get(t)!.status));
    contenu = <div className="space-y-5"><MesDocuments documents={docs} types={PIECES_OBLIGATOIRES} facultatifs={PIECES_FACULTATIVES} />{pret ? suite("Continuer") : <p className="font-bold">Envoyez le recto, le verso et la photo de votre visage pour continuer.</p>}</div>;
  } else if (n === 9) {
    const requise = garantieNecessaire(tranche, Boolean(d.referralWaiverNote || (await parrainageDe(borrower.id)))), pret = !requise || d.guarantees.length > 0;
    contenu = (
      <div className="space-y-5">
        <p>{requise ? (tranche?.requiresGuarantee ? "Pour ce montant, au moins une garantie est nécessaire, même avec une recommandation." : "Sans recommandation, au moins une garantie est nécessaire. Elle devra être acceptée pour que le prêt soit possible.") : "Pour ce montant, la garantie n'est pas obligatoire. Vous pouvez passer cette étape."}</p>
        {d.guarantees.length > 0 && <ul className="carte divide-y divide-trait py-1! sm:py-2!">{d.guarantees.map((g) => <li key={g.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-bold">{g.description}</p><p className="text-sm text-sourdine">{GARANTIES[g.type]}, valeur déclarée {fcfa(g.declaredValue)}</p></div><form action={retirerGarantie}><input type="hidden" name="id" value={g.id} /><button type="submit" className="lien min-h-11">Retirer</button></form></li>)}</ul>}
        {pret && suite(d.guarantees.length ? "Continuer" : "Continuer sans garantie")}
        {d.guarantees.length < 5 && <details className="carte" open={!pret}><summary className="min-h-11 content-center text-lg font-bold text-foret">Ajouter une garantie</summary><div className="mt-4"><Formulaire key={d.guarantees.length} action={ajouterGarantie} bouton="Ajouter cette garantie" valeurs={{ proprietaire: `${user.firstName} ${user.lastName}` }} champs={[
          { nom: "type", libelle: "Type de garantie", type: "choix", options: options(GARANTIES) }, { nom: "description", libelle: "Description", type: "zone", max: 300, aide: "Marque, état, numéro de série ou de document." }, { nom: "proprietaire", libelle: "Nom du propriétaire", type: "texte" },
          { nom: "valeur", libelle: "Valeur estimée par vous", suffixe: "F", type: "nombre" }, { nom: "photo", libelle: "Photo du bien ou du document", type: "fichier" }]} /></div></details>}
      </div>
    );
  } else {
    const v = relire(d.answers, regles), [docs, p] = await Promise.all([derniersDocuments(db, borrower.id), parrainageDe(borrower.id)]);
    if (!v.ok) contenu = <div className="space-y-5"><Bandeau ton="erreur">L&apos;étape « {ETAPES[v.etape - 1]} » est à compléter.</Bandeau><Link href={`/client/demande/etape/${v.etape}`} className="btn-principal w-full">Compléter cette étape</Link></div>;
    else {
      const e = calculerEcheancier({ capital: v.montant, taux: regles.taux, modeInteret: regles.modeInteret, modeRemboursement: v.mode, dureeMois: v.duree, dateDepart: new Date(), tauxRemise: regles.tauxRemise });
      const mensualite = e.echeances[0]!.total;
      const blocs: [string, number, [string, React.ReactNode][]][] = [
        ["Mon prêt", 4, [["Montant souhaité", fcfa(v.montant)], ["Objet", OBJETS[v.objet]], ["Durée", `${v.duree} mois`], ["Remboursement", MODES[v.mode]], [e.echeances.length > 1 ? "Mensualité estimée" : "Remboursement estimé", fcfa(mensualite)], ["Coût estimé (intérêts)", fcfa(e.interets)], ...(e.remise.gt(0) ? [["Réduction, déjà déduite", fcfa(e.remise)] as [string, React.ReactNode]] : [])]],
        ["Mes revenus", 3, [["Revenu du mois", fcfa(v.revenu)], ["Dépenses du mois", fcfa(v.charges)], ["Autres crédits", fcfa(v.autresCredits)], ["Je peux rembourser", `${fcfa(v.capacite)} par mois`]]],
        ["Mon activité", 2, [["Situation", SITUATIONS[v.situation]], ["Activité", v.profession], ["Depuis", ANCIENNETES[v.anciennete]]]],
        ["Moi", 1, [["Adresse", `${v.adresse}, ${v.quartier}, ${v.ville}`], ["Né(e) le", enDate(new Date(v.naissance))], ["Personne à joindre", `${v.contactNom} (${v.contactLien})`]]],
        ["Mon dossier", 8, [["Recommandation", p ? `${p.referrer.user.firstName} ${p.referrer.user.lastName}` : "Aucune"], ["Documents envoyés", docs.size], ["Garanties", d.guarantees.length]]],
      ];
      contenu = (
        <div className="space-y-5">
          {m(v.capacite).lt(mensualite) && <Bandeau>La mensualité estimée ({fcfa(mensualite)}) dépasse ce que vous pouvez rembourser ({fcfa(v.capacite)}). Vous pouvez réduire le montant ou allonger la durée.</Bandeau>}
          {blocs.map(([t, etape, l]) => <section key={t} className="carte"><div className="flex items-center justify-between gap-4"><h2 className="text-lg">{t}</h2><Link href={`/client/demande/etape/${etape}`} className="lien py-2">Modifier<span className="sr-only"> : {t}</span></Link></div><Donnees lignes={l} /></section>)}
          <section className="carte"><Formulaire action={soumettreDemande} bouton="Envoyer ma demande" champs={[{ nom: "exact", type: "case", libelle: "Je certifie que ces informations sont exactes. Je comprends que ma demande sera étudiée et que l'accord n'est pas automatique." }]} /></section>
        </div>
      );
    }
  }
  return (
    <div className="mx-auto max-w-2xl">
      <p className="text-sm font-bold text-emeraude-fonce">Étape {n} sur 10, dossier {d.reference}</p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-trait" role="progressbar" aria-label="Avancement de la demande" aria-valuemin={0} aria-valuemax={10} aria-valuenow={n}><div className="h-full bg-emeraude" style={{ width: `${n * 10}%` }} /></div>
      <h1 className="mt-6 text-3xl">{ETAPES[n - 1]}</h1><p className="mt-2 mb-6">{AIDES[n - 1]}</p>
      {contenu}
      {n > 1 && <Link href={`/client/demande/etape/${n - 1}`} className="btn-secondaire mt-5 w-full">Étape précédente</Link>}
    </div>
  );
}
