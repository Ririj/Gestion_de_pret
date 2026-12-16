import Link from "next/link";
import { ArrowRight, TriangleAlert } from "lucide-react";
import { Bandeau } from "@/components/ui/bandeau";
import { Statut } from "@/components/ui/statut";
import { Vide } from "@/components/ui/page";
import { m, somme } from "@/finance";
import { db } from "@/lib/db";
import { enDate, fcfa } from "@/lib/format";
import { clientCourant } from "@/modules/auth/client";
import { demandeEnCours } from "@/modules/demandes/decision";
import { categorieDe } from "@/modules/fidelite/calcul";
import { fideliteDe } from "@/modules/fidelite/fidelite";
import { passerBienvenue } from "@/modules/contenus/actions-tutoriels";
import { publicationsPour } from "@/modules/contenus/publications";
import { CartePublication } from "@/components/publication";
import { pretsDe } from "@/modules/prets/lecture";

export default async function Accueil({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const s = await clientCourant();
  const [demande, prets, { score, fidele }] = await Promise.all([demandeEnCours(s.borrower.id), pretsDe(s.borrower.id), fideliteDe(db, s.borrower.id)]);
  const [[une], visite] = await Promise.all([publicationsPour(s.borrower.id), db.tutorialProgress.findFirst({ where: { userId: s.user.id } })]);
  const actifs = prets.filter((p) => p.statut === "ACTIF");
  const prochaine = actifs.flatMap((p) => (p.prochaine ? [{ ...p.prochaine, pret: p }] : [])).sort((a, b) => a.date.getTime() - b.date.getTime())[0];
  const total = (f: (p: (typeof actifs)[number]) => ReturnType<typeof m>) => somme(actifs.map(f));
  const emprunte = total((p) => p.capital), rembourse = total((p) => p.capitalRembourse), penalites = total((p) => p.penalites);
  const avance = emprunte.isZero() ? 0 : rembourse.div(emprunte).times(100).toNumber();

  return (
    <div className="space-y-7">
      {(await searchParams).email && s.user.emailVerifiedAt && <Bandeau ton="succes">Votre adresse e-mail est confirmée.</Bandeau>}
      {!s.user.emailVerifiedAt && <Bandeau>Confirmez votre adresse e-mail avant de demander un prêt. <Link href="/client/verification" className="lien inline-block py-1">Confirmer mon adresse</Link></Bandeau>}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl sm:text-4xl">Bonjour, {s.user.firstName}</h1>
        <Link href="/client/demande" className="btn-principal w-full uppercase sm:w-auto">{demande?.status === "BROUILLON" ? "Reprendre ma demande" : "Faire une demande de prêt"}</Link>
      </div>
      {!visite && <section className="rounded-xl bg-menthe p-5 sm:p-6"><h2 className="text-xl">Première visite ?</h2><p className="mt-1">Découvrez votre espace en une minute, avec des images de l'application.</p><div className="mt-4 flex flex-wrap gap-3"><Link href="/client/aide/bienvenue" className="btn-principal">Découvrir mon espace</Link><form action={passerBienvenue}><button type="submit" className="btn-secondaire">Plus tard</button></form></div></section>}
      {demande && demande.status !== "BROUILLON" && <section className="carte flex flex-wrap items-center justify-between gap-4 border-emeraude!"><div><h2 className="text-lg">Ma demande en cours</h2><div className="mt-2"><Statut code={demande.status} /></div></div><Link href={`/client/demandes/${demande.id}`} className="btn-secondaire">{["APPROUVE", "CONTRAT_A_SIGNER", "DOCUMENTS_A_COMPLETER"].includes(demande.status) ? "Continuer" : "Suivre"}</Link></section>}

      {actifs.length === 0 ? (
        <Vide titre="Vous n'avez pas de prêt en cours"><p>Estimez d'abord votre remboursement : vous verrez le coût total avant toute demande.</p><Link href="/client/simuler" className="btn-secondaire">Simuler mon prêt</Link></Vide>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1fr_1.15fr]">
          {prochaine && (
            <section className="rounded-xl bg-foret p-6 text-white" aria-labelledby="prochaine">
              <h2 id="prochaine" className="text-lg text-white">{prochaine.joursRetard > 0 ? "Échéance en retard" : "Prochaine échéance"}</h2>
              <p className="montant mt-3 text-4xl font-extrabold">{fcfa(prochaine.total)}</p>
              <p className="mt-2 text-white/85">{prochaine.joursRetard > 0 ? "Elle était prévue le" : "À payer avant le"} {enDate(prochaine.date)}</p>
              {prochaine.joursRetard > 0 && <p className="mt-4 flex gap-2 rounded-lg bg-white/10 p-3"><TriangleAlert className="mt-0.5 size-5 shrink-0 text-or" aria-hidden /><span>{prochaine.joursRetard} jours de retard. {prochaine.penalite.gt(0) ? `Pénalité incluse : ${fcfa(prochaine.penalite)}.` : "Aucune pénalité pour l'instant."} Un problème ? <Link href="/client/messages/nouvelle?sujet=REMBOURSEMENT" className="font-bold underline underline-offset-4">Parlez-nous</Link>.</span></p>}
              <Link href={`/client/prets/${prochaine.pret.id}`} className="btn-clair mt-6 w-full">Voir le détail <ArrowRight className="size-5" aria-hidden /></Link>
            </section>
          )}
          <section className="carte" aria-labelledby="situation">
            <h2 id="situation" className="text-lg">{actifs.length} prêt{actifs.length > 1 ? "s" : ""} actif{actifs.length > 1 ? "s" : ""}</h2>
            <p className="mt-3 text-sourdine">Capital restant dû</p>
            <p className="montant text-3xl font-extrabold text-foret">{fcfa(total((p) => p.capitalRestant))}</p>
            <div className="mt-4 h-3 overflow-hidden rounded-full bg-brume" role="progressbar" aria-label="Capital remboursé" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(avance)}><div className="h-full rounded-full bg-emeraude" style={{ width: `${avance}%` }} /></div>
            <dl className="mt-4 grid grid-cols-2 gap-4">
              {([["Capital emprunté", emprunte], ["Capital remboursé", rembourse], ["Intérêts restants", total((p) => p.interetsRestants)], ["Pénalités", penalites]] as const).map(([k, v]) => <div key={k}><dt className="text-sm text-sourdine">{k}</dt><dd className={`montant text-lg font-bold ${k === "Pénalités" && v.gt(0) ? "text-alerte" : ""}`}>{fcfa(v)}</dd></div>)}
            </dl>
          </section>
        </div>
      )}

      <section className="carte flex flex-wrap items-center justify-between gap-5" aria-labelledby="fiabilite">
        <div className="max-w-xl"><h2 id="fiabilite" className="text-lg">Score de fiabilité et fidélité</h2><p className="mt-1">{score ? fidele ? "Vous êtes client fidèle : votre prochain prêt bénéficie d'une réduction." : "Il évolue avec la régularité de vos remboursements." : "Votre score apparaîtra après votre premier remboursement."}</p><Link href="/client/fidelite" className="lien inline-block py-2">Voir le détail</Link></div>
        <p className="montant text-2xl font-extrabold text-foret">{score ? `${score.total} / 100` : "Pas encore de score"}{score && <span className="block text-base font-bold whitespace-normal">{score.total < 50 ? "À améliorer" : categorieDe(score.total)}</span>}</p>
      </section>
      {une && <section aria-labelledby="actualite"><div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h2 id="actualite" className="text-xl">Actualités et opportunités</h2><Link href="/client/actualites" className="lien py-2">Tout voir</Link></div><CartePublication p={une} /></section>}
    </div>
  );
}
