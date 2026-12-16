import Link from "next/link";
import { Check, Circle } from "lucide-react";
import { EnTete, Vide } from "@/components/ui/page";
import { db } from "@/lib/db";
import { fcfa, pourcent } from "@/lib/format";
import { clientCourant } from "@/modules/auth/client";
import { POIDS, categorieDe } from "@/modules/fidelite/calcul";
import { fideliteDe } from "@/modules/fidelite/fidelite";

export const metadata = { title: "Mon score et ma fidélité" };

export default async function Page() {
  const { borrower } = await clientCourant();
  const { score: s, regle, fidele } = await fideliteDe(db, borrower.id);
  const criteres = s && ([
    ["Échéances respectées", s.ponctualite, POIDS.ponctualite, `${s.aTemps} sur ${s.suivies} payée${s.aTemps > 1 ? "s" : ""} à temps`], ["Prêts entièrement remboursés", s.soldes, POIDS.soldes, `${s.pretsSoldes} prêt${s.pretsSoldes > 1 ? "s" : ""}`],
    ["Ancienneté", s.anciennete, POIDS.anciennete, "Complète après 12 mois"], ["Absence d'incident", s.incidents, POIDS.incidents, s.incidentOuvert ? "Un retard est à régler" : s.nbIncidents ? `${s.nbIncidents} retard${s.nbIncidents > 1 ? "s" : ""} important${s.nbIncidents > 1 ? "s" : ""} en 12 mois` : "Aucun retard important"],
    ["Qualité du dossier", s.dossier, POIDS.dossier, "Identité, e-mail confirmé et profil"],
  ] as const);
  const conditions = regle && ([[`Un score d'au moins ${regle.minScore}`, Boolean(s && s.total >= regle.minScore)], [`Au moins ${regle.minSettledLoans} prêt${regle.minSettledLoans > 1 ? "s" : ""} entièrement remboursé${regle.minSettledLoans > 1 ? "s" : ""}`, Boolean(s && s.pretsSoldes >= regle.minSettledLoans)], ["Aucun retard en cours", Boolean(s && !s.incidentOuvert)]] as const);
  return (
    <>
      <EnTete titre="Mon score et ma fidélité" intro="Votre score vient uniquement de vos prêts et de vos paiements confirmés. Il aide à l'étude d'une demande, mais ne décide jamais à la place d'une personne." />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {!s || !criteres ? <Vide titre="Pas encore de score"><p>Il apparaîtra après votre premier remboursement. Aucun nouveau client ne reçoit de note sans historique.</p><Link href="/client/demande" className="btn-secondaire">Faire une demande de prêt</Link></Vide> : (
          <section className="carte"><h2 className="text-lg">Mon score</h2><p className="montant mt-2 text-5xl font-extrabold text-foret">{s.total}<span className="text-2xl text-sourdine"> / 100</span></p><p className="mt-1 text-lg font-bold">{s.total < 50 ? "À améliorer" : categorieDe(s.total)}</p>
            <ul className="mt-5 space-y-4">{criteres.map(([t, v, max, d]) => <li key={t}><div className="flex justify-between gap-4"><span className="font-bold">{t}</span><span className="montant">{v} / {max}</span></div><div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-brume" aria-hidden><div className="h-full rounded-full bg-emeraude" style={{ width: `${(v / max) * 100}%` }} /></div><p className="mt-1 text-sm text-sourdine">{d}</p></li>)}</ul></section>
        )}
        {regle && conditions && <section className={`rounded-xl p-6 ${fidele ? "bg-foret text-white" : "border border-trait bg-white"}`}><h2 className={`text-xl ${fidele ? "text-white" : ""}`}>{fidele ? "Vous êtes client fidèle" : "Devenir client fidèle"}</h2><p className="mt-2">{fidele ? `Votre prochain prêt bénéficiera de ${pourcent(regle.rate)} de réduction sur les intérêts.` : `Les clients fidèles paient ${pourcent(regle.rate)} d'intérêts en moins sur leur prochain prêt.`}</p><p className={`mt-2 text-sm ${fidele ? "text-white/80" : "text-sourdine"}`}>Exemple : {fcfa(20000)} d&apos;intérêts deviennent {fcfa(20000 - Math.round(20000 * Number(regle.rate)))}.</p>
          <ul className="mt-5 space-y-3">{conditions.map(([t, ok]) => <li key={t} className="flex gap-3">{ok ? <Check className={`mt-0.5 size-5 shrink-0 ${fidele ? "text-or" : "text-emeraude"}`} aria-label="Rempli" /> : <Circle className="mt-0.5 size-5 shrink-0 text-sourdine" aria-label="À atteindre" />}{t}</li>)}</ul>
          <p className={`mt-5 text-sm ${fidele ? "text-white/80" : "text-sourdine"}`}>La réduction est calculée le jour de l&apos;accord. Les prêts déjà signés ne changent pas.</p></section>}
      </div>
    </>
  );
}
