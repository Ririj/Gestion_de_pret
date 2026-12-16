import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { GuidesEquipe } from "@/components/guides-equipe";
import { Colonnes } from "@/components/graphiques";
import { Donnees } from "@/components/ui/page";
import { fcfa } from "@/lib/format";
import { tableauDeBord } from "@/modules/admin/tableau-de-bord";
import { exiger } from "@/modules/auth/session";
import { evolution } from "@/modules/rapports/donnees";

export default async function Page() {
  const s = await exiger("espace.admin");
  const n = new Date(), annee = { du: new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() - 11, 1)), fin: new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + 1, 1)) };
  const [t, { points }] = await Promise.all([tableauDeBord(), evolution(annee)]);
  const serie = (k: "decaisse" | "rembourse" | "gains") => points.map((x) => Math.max(0, x[k].toNumber())), mois = points.map((x) => x.libelle);
  const aTraiter = [["demandes", "Demandes à étudier", t.demandes], ["remboursements", "Paiements à vérifier", t.paiements], ["decaissements", "Remises à préparer", t.remises], ["rendez-vous", "Rendez-vous à fixer", t.rendezVous], ["prets-en-retard", "Prêts en retard", t.retards], ["reclamations", "Réclamations ouvertes", t.reclamations]] as const;
  const capital = t.disponible.plus(t.aRecuperer);
  const part = capital.isZero() ? 0 : t.aRecuperer.div(capital).times(100).toNumber();
  return (
    <div className="space-y-8">
      <h1 className="text-3xl">Bonjour, {s.user.firstName}</h1>
      <section aria-labelledby="a-traiter"><h2 id="a-traiter" className="mb-3 text-xl">À traiter</h2>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{aTraiter.map(([h, l, n]) => <li key={h}><Link href={`/admin/${h}`} className={`group flex h-full items-center justify-between gap-3 rounded-xl border p-4 ${n > 0 ? "border-emeraude bg-menthe" : "border-trait bg-white"}`}><span><span className="montant block text-3xl font-extrabold text-foret">{n}</span>{l}</span><ArrowRight className="size-5 shrink-0 text-emeraude-fonce" aria-hidden /></Link></li>)}</ul>
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <section className="rounded-xl bg-foret p-6 text-white" aria-labelledby="capital">
          <h2 id="capital" className="text-xl text-white">Où est votre capital</h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div><p className="flex items-center gap-2 text-white/85"><span className="size-3 rounded-sm bg-white" aria-hidden />Disponible</p><p className="montant text-3xl font-extrabold">{fcfa(t.disponible)}</p></div>
            <div><p className="flex items-center gap-2 text-white/85"><span className="size-3 rounded-sm bg-or" aria-hidden />Prêté, à récupérer</p><p className="montant text-3xl font-extrabold">{fcfa(t.aRecuperer)}</p></div>
          </div>
          <div className="mt-5 flex h-4 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={`${Math.round(100 - part)} % disponible, ${Math.round(part)} % prêté`}><div className="bg-white" style={{ width: `${100 - part}%` }} /><div className="bg-or" style={{ width: `${part}%` }} /></div>
          <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-white/20 pt-4 sm:grid-cols-4">{([["Apport de départ", t.capitalApporte], ["Orange Money", t.orangeMoney], ["Caisse", t.caisse], ["Chez les agents", t.caisseAgents]] as const).map(([k, v]) => <div key={k}><dt className="text-sm text-white/75">{k}</dt><dd className="montant font-bold">{fcfa(v)}</dd></div>)}</dl>
        </section>
        <section className="carte" aria-labelledby="gains"><h2 id="gains" className="text-xl">Intérêts et pénalités</h2><div className="mt-3"><Donnees lignes={[["Intérêts encaissés", <span key="i" className="text-lg text-emeraude-fonce">{fcfa(t.interetsEncaisses)}</span>], ["Pénalités encaissées", fcfa(t.penalitesEncaissees)], ["Intérêts des contrats, au total", fcfa(t.interetsContractuels)], ["Intérêts encore attendus", fcfa(t.interetsAttendus)], ["Pénalités dues à ce jour", fcfa(t.penalitesDues)]]} /></div><p className="mt-3 text-sm text-sourdine">Les montants attendus ne sont pas des gains tant qu'ils ne sont pas encaissés.</p></section>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <section className="carte"><h2 className="text-xl">Argent prêté et remboursé, 12 derniers mois</h2><Colonnes nom="Argent prêté et remboursé" libelles={mois} series={[{ nom: "Prêts décaissés", couleur: "#b5832a", valeurs: serie("decaisse") }, { nom: "Remboursements reçus", couleur: "#16866a", valeurs: serie("rembourse") }]} /></section>
        <section className="carte"><h2 className="text-xl">Gains encaissés, 12 derniers mois</h2><Colonnes nom="Gains encaissés" libelles={mois} series={[{ nom: "Intérêts et pénalités", couleur: "#3f6fb0", valeurs: serie("gains") }]} /><Link href="/admin/rapports" className="lien mt-2 inline-block py-2">Voir les rapports</Link></section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="carte"><h2 className="text-xl">Activité</h2><div className="mt-3"><Donnees lignes={[["Total décaissé", fcfa(t.decaisse)], ["Total remboursé", fcfa(t.rembourse)], ["Emprunteurs inscrits", t.emprunteurs], ["Prêts actifs", t.actifs], ["Prêts soldés", t.soldes], ["Garanties conservées", t.garanties]]} /></div></section>
        <section className="carte"><h2 className="text-xl">Retards les plus anciens</h2>{t.enRetard.length === 0 ? <p className="mt-3 text-sourdine">Aucun retard aujourd'hui.</p> : <ul className="mt-3 divide-y divide-trait">{t.enRetard.map((p) => <li key={p.id} className="flex items-center justify-between gap-4 py-3"><div><Link href={`/admin/emprunteurs/${p.emprunteur.id}`} className="lien">{p.emprunteur.user.firstName} {p.emprunteur.user.lastName}</Link><p className="text-sm text-alerte">{p.joursRetard} jours de retard</p></div><p className="montant font-bold">{fcfa(p.totalRestant)}</p></li>)}</ul>}</section>
      </div>
      <GuidesEquipe permissions={s.permissions} />
    </div>
  );
}
