import Link from "next/link";
import { Download, FileSpreadsheet } from "lucide-react";
import { Barres, Colonnes } from "@/components/graphiques";
import { Bandeau } from "@/components/ui/bandeau";
import { Donnees, EnTete } from "@/components/ui/page";
import { enDateCourte, fcfa } from "@/lib/format";
import { exiger } from "@/modules/auth/session";
import { rapportFinancier, rapportUtilisation } from "@/modules/rapports/donnees";
import { enFrancs, lignesACeJour, lignesFlux, lignesPosition, NOTES, rendement } from "@/modules/rapports/lignes";
import { adressePeriode, lirePeriode, PERIODES } from "@/modules/rapports/periode";

export const metadata = { title: "Rapports" };
type Props = { searchParams: Promise<{ periode?: string; du?: string; au?: string }> };
const iso = (d: Date) => d.toISOString().slice(0, 10);

export default async function Page({ searchParams }: Props) {
  await exiger("dossiers.consulter");
  const p = lirePeriode(await searchParams), [r, u] = await Promise.all([rapportFinancier(p), rapportUtilisation(p)]), q = adressePeriode(p);
  const points = (k: "decaisse" | "rembourse" | "gains") => r.points.map((x) => Math.max(0, x[k].toNumber())), libelles = r.points.map((x) => x.libelle);
  return (
    <>
      <EnTete titre="Rapports" intro={p.libelle} action={<div className="flex flex-wrap gap-3"><a href={`/admin/rapports/pdf?${q}`} download className="btn-principal"><Download className="size-5" aria-hidden />Télécharger le PDF</a><a href={`/admin/rapports/excel?${q}`} download className="btn-secondaire"><FileSpreadsheet className="size-5" aria-hidden />Exporter vers Excel</a></div>} />
      <div className="mb-7 flex flex-wrap items-end gap-x-6 gap-y-4">
        <nav aria-label="Période" className="flex flex-wrap gap-2">{Object.entries(PERIODES).map(([k, t]) => <Link key={k} href={`/admin/rapports?periode=${k}`} aria-current={p.cle === k ? "page" : undefined} className={`flex min-h-12 items-center rounded-lg border px-4 font-bold ${p.cle === k ? "border-foret bg-foret text-white" : "border-trait bg-white text-foret hover:bg-menthe"}`}>{t}</Link>)}</nav>
        <form className="flex flex-wrap items-end gap-3"><input type="hidden" name="periode" value="perso" /><label className="font-bold">Du<input type="date" name="du" required defaultValue={iso(p.du)} key={`d${q}`} className="champ mt-1 font-normal" /></label><label className="font-bold">Au<input type="date" name="au" required defaultValue={iso(p.dernier)} key={`a${q}`} className="champ mt-1 font-normal" /></label><button type="submit" className="btn-secondaire">Afficher</button></form>
      </div>
      {p.erreur && <div className="mb-6"><Bandeau ton="erreur">{p.erreur} Le mois en cours est affiché.</Bandeau></div>}
      <div className="grid items-start gap-6 xl:grid-cols-3">
        <section className="carte"><h2 className="text-xl">Mouvements de la période</h2><div className="mt-3"><Donnees lignes={[...enFrancs(lignesFlux(r)), ["Prêts remis", r.remis], ["Prêts soldés", r.soldes], ["Rendement de la période", rendement(r)]]} /></div></section>
        <section className="carte"><h2 className="text-xl">Situation au {enDateCourte(r.situationAu)}</h2><div className="mt-3"><Donnees lignes={enFrancs(lignesPosition(r))} /></div></section>
        <section className="carte"><h2 className="text-xl">À recevoir à ce jour</h2><div className="mt-3"><Donnees lignes={enFrancs(lignesACeJour(r))} /></div></section>
      </div>
      <div className="mt-6 grid items-start gap-6 xl:grid-cols-2">
        <section className="carte"><h2 className="text-xl">Argent prêté et remboursé</h2><Colonnes nom="Argent prêté et remboursé" libelles={libelles} series={[{ nom: "Prêts décaissés", couleur: "#b5832a", valeurs: points("decaisse") }, { nom: "Remboursements reçus", couleur: "#16866a", valeurs: points("rembourse") }]} /></section>
        <section className="carte"><h2 className="text-xl">Gains encaissés</h2><Colonnes nom="Gains encaissés" libelles={libelles} series={[{ nom: "Intérêts et pénalités", couleur: "#3f6fb0", valeurs: points("gains") }]} /></section>
      </div>
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-3">
        {([["Répartition des prêts à ce jour", r.repartition], ["Ancienneté des retards", r.anciennetes], ["Fiabilité des clients", r.fiabilite]] as const).map(([t, l]) => <section key={t} className="carte"><h2 className="text-xl">{t}</h2><Barres lignes={l} /></section>)}
      </div>
      <section className="mt-6"><h2 className="mb-3 text-xl">Prêts en retard à ce jour</h2>{r.retards.length === 0 ? <p className="text-sourdine">Aucun retard.</p> : <ul className="carte divide-y divide-trait py-1! sm:py-2!">{r.retards.slice(0, 10).map((x) => <li key={x.id} className="flex items-center justify-between gap-4 py-3"><div><Link href={`/admin/prets/${x.id}`} className="lien">{x.emprunteur.user.firstName} {x.emprunteur.user.lastName}</Link><p className="text-sm text-sourdine">{x.reference}, {x.joursRetard} jours de retard</p></div><p className="montant font-bold">{fcfa(x.totalRestant)}</p></li>)}</ul>}{r.retards.length > 10 && <Link href="/admin/prets-en-retard" className="lien mt-3 inline-block py-2">Voir les {r.retards.length} retards</Link>}</section>
      <section className="mt-8"><h2 className="mb-3 text-xl">Utilisation de la plateforme</h2><div className="grid items-start gap-6 lg:grid-cols-3">{u.map(([t, l]) => <section key={t} className="carte"><h3 className="text-lg">{t}</h3><div className="mt-2"><Donnees lignes={l} /></div></section>)}</div></section>
      <section className="mt-8 max-w-3xl"><h2 className="mb-2 text-lg">Comment lire ce rapport</h2><ul className="list-disc space-y-1.5 pl-5 text-sourdine">{NOTES.map((n) => <li key={n}>{n}</li>)}</ul><Link href="/admin/grand-livre" className="lien mt-4 inline-block py-2">Voir chaque opération dans le grand livre</Link></section>
    </>
  );
}
