import Link from "next/link";
import { Check, ChevronDown, Hammer, HandCoins, ShieldCheck, ShoppingBasket, Sprout, Store } from "lucide-react";
import { Simulateur } from "@/components/simulateur";
import { fcfa, pourcent } from "@/lib/format";
import { QUESTIONS } from "@/modules/contenus/questions";
import { reglesActives, reglesSimulateur } from "@/modules/prets/regles";

const PROJETS = [
  [ShoppingBasket, "Financer une activité commerciale"], [Store, "Développer une petite entreprise"], [Hammer, "Acheter du matériel"],
  [Sprout, "Financer un projet personnel"], [HandCoins, "Répondre à un besoin ponctuel"],
] as const;
const ETAPES = [
  ["Créez votre compte", "Votre nom, votre numéro de téléphone, une adresse e-mail et un mot de passe suffisent."],
  ["Estimez votre prêt", "Choisissez un montant et une durée. Vous voyez le coût total avant de demander."],
  ["Envoyez votre demande", "Vous êtes guidé pas à pas. Vous pouvez vous arrêter et reprendre plus tard."],
  ["Attendez la décision", "Une personne étudie votre dossier et vous répond dans votre espace."],
  ["Recevez l'argent", "Par Orange Money ou en espèces, après la signature du contrat."],
] as const;
const PROTECTIONS = ["Vous recevez un reçu au dépôt et un reçu à la restitution.", "Aucune confiscation n'est automatique, même en cas de retard.", "Votre carte d'identité n'est jamais prise en gage."];

export default async function Accueil() {
  const [{ tranches, penalite }, regles] = await Promise.all([reglesActives(), reglesSimulateur()]);
  return (
    <>
      <section className="bg-foret text-white">
        <div className="conteneur grid items-center gap-10 py-12 lg:grid-cols-[1.1fr_minmax(0,27rem)] lg:gap-16 lg:py-20">
          <div>
            <h1 className="text-4xl text-white sm:text-5xl lg:text-6xl">Votre projet mérite une solution.</h1>
            <p className="mt-5 max-w-xl text-lg text-white/85">Demandez un prêt, recevez une réponse et suivez vos remboursements depuis votre téléphone. Vous connaissez le coût total avant de vous engager.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/inscription" className="btn-clair uppercase">Créer mon compte</Link>
              <Link href="/connexion" className="btn-contour-clair uppercase">Me connecter</Link>
            </div>
            <p className="mt-10 max-w-md border-t border-or pt-4 text-white/85">Une personne étudie chaque demande. Aucun accord n'est automatique.</p>
          </div>
          <div className="text-encre">{regles ? <Simulateur regles={regles} aujourdHui={new Date().toISOString()} suite="/inscription" /> : <p className="carte">Le simulateur est momentanément indisponible.</p>}</div>
        </div>
      </section>

      <section className="conteneur py-16 lg:py-24">
        <div className="grid gap-8 lg:grid-cols-[1fr_1.4fr] lg:gap-16">
          <div>
            <h2 className="text-3xl sm:text-4xl">Vous avez un projet ?</h2>
            <p className="mt-4 text-lg">Découvrez nos possibilités de financement, pour l'activité comme pour la vie de tous les jours.</p>
          </div>
          <ul className="divide-y divide-trait border-y border-trait">
            {PROJETS.map(([Icone, t]) => <li key={t} className="flex items-center gap-4 py-4 text-lg font-semibold"><Icone className="size-6 shrink-0 text-emeraude" aria-hidden />{t}</li>)}
          </ul>
        </div>
      </section>

      <section id="etapes" className="scroll-mt-18 bg-menthe py-16 lg:py-24">
        <div className="conteneur">
          <h2 className="text-3xl sm:text-4xl">De la demande à l'argent, en cinq étapes</h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-5 md:gap-5">
            {ETAPES.map(([t, d], i) => (
              <li key={t} className="flex gap-4 md:block">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-foret text-lg font-extrabold text-white">{i + 1}</span>
                <div className="md:mt-4"><h3 className="text-lg">{t}</h3><p className="mt-1">{d}</p></div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="offres" className="conteneur scroll-mt-18 py-16 lg:py-24">
        <h2 className="text-3xl sm:text-4xl">Ce qui est demandé selon le montant</h2>
        <p className="mt-4 max-w-2xl text-lg">Les conditions dépendent de la somme totale que vous devez, prêts en cours compris.</p>
        <div className="mt-10 grid gap-5 lg:grid-cols-3">
          {tranches.map((t) => {
            const conditions = [
              "Identité vérifiée", t.requiresGuarantee ? "Garantie évaluée et acceptée, même avec une recommandation" : t.requiresReferral && "Recommandation confirmée par un code, ou garantie acceptée",
              t.requiresDebtAcknowledgment && "Reconnaissance de dette signée", "Étude du dossier", !t.requiresGuarantee && (t.requiresReferral ? "Avec une recommandation, aucune garantie demandée" : "Garantie matérielle non obligatoire"),
            ].filter((x): x is string => Boolean(x));
            return (
              <article key={t.id} className="carte">
                <h3 className="text-lg">{t.label}</h3>
                <p className="montant mt-1 text-2xl font-extrabold text-foret">{t.maxAmount ? `Jusqu'à ${fcfa(t.maxAmount)}` : `Plus de ${fcfa(Number(t.minAmount) - 1)}`}</p>
                <ul className="mt-5 space-y-2.5">{conditions.map((x) => <li key={x} className="flex gap-3"><Check className="mt-0.5 size-5 shrink-0 text-emeraude" aria-hidden />{x}</li>)}</ul>
              </article>
            );
          })}
        </div>
        {penalite && <p className="mt-6 max-w-3xl">En cas de retard : après {penalite.graceDays} jours de grâce, {pourcent(penalite.rate)} de l'échéance impayée par semaine complète, sans jamais dépasser {pourcent(penalite.capRate)} de cette échéance.</p>}
      </section>

      <section id="garanties" className="scroll-mt-18 border-y border-trait bg-white py-16 lg:py-24">
        <div className="conteneur grid gap-8 lg:grid-cols-2 lg:gap-16">
          <div><h2 className="text-3xl sm:text-4xl">Une garantie reste votre bien</h2><p className="mt-4 text-lg">Un titre, un document de propriété ou un objet peut appuyer votre demande. Il est décrit, évalué et inscrit dans un inventaire que vous consultez.</p></div>
          <ul className="space-y-5 text-lg">{PROTECTIONS.map((x) => <li key={x} className="flex gap-4"><ShieldCheck className="mt-0.5 size-6 shrink-0 text-emeraude" aria-hidden />{x}</li>)}</ul>
        </div>
      </section>

      <section id="questions" className="conteneur scroll-mt-18 py-16 lg:py-24">
        <h2 className="text-3xl sm:text-4xl">Questions fréquentes</h2>
        <div className="mt-8 max-w-3xl divide-y divide-trait border-y border-trait">
          {QUESTIONS.map(([q, r]) => (
            <details key={q} className="group">
              <summary className="flex min-h-16 list-none items-center justify-between gap-4 py-3 text-lg font-bold text-foret [&::-webkit-details-marker]:hidden">{q}<ChevronDown className="size-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden /></summary>
              <p className="pb-5">{r}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="bg-foret py-16 text-white lg:py-20">
        <div className="conteneur grid gap-8 lg:grid-cols-[1.3fr_1fr] lg:items-center">
          <div>
            <h2 className="text-3xl text-white sm:text-4xl">Votre confidentialité est importante</h2>
            <p className="mt-4 max-w-2xl text-lg text-white/85">Vos prêts, vos documents et vos messages restent entre vous et nous. Votre recommandeur ne voit rien de votre dossier, et nos notifications n'affichent aucun montant.</p>
            <Link href="/confidentialite" className="mt-4 inline-block py-2 font-bold underline underline-offset-4">Lire nos engagements</Link>
          </div>
          <Link href="/inscription" className="btn-clair uppercase lg:justify-self-end">Créer mon compte</Link>
        </div>
      </section>
    </>
  );
}
