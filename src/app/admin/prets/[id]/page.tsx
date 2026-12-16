import Link from "next/link";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { Formulaire } from "@/components/formulaire";
import { FormulaireSensible } from "@/components/formulaire-sensible";
import { Donnees, EnTete } from "@/components/ui/page";
import { Statut } from "@/components/ui/statut";
import { db } from "@/lib/db";
import { enDate, enDateCourte, fcfa, pourcent } from "@/lib/format";
import { exiger } from "@/modules/auth/session";
import { pourSolder, situations, statutAffiche } from "@/modules/prets/lecture";
import { encaisserAuBureau } from "@/modules/tresorerie/actions";

export const metadata = { title: "Prêt" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const s = await exiger("dossiers.consulter");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [p] = await situations({ id });
  if (!p) notFound();
  const [lies, tous] = await Promise.all([db.loan.findUniqueOrThrow({ where: { id }, include: { contracts: true, debtAcks: true, guarantees: true, disbursements: { orderBy: { createdAt: "desc" } } } }), db.repayment.findMany({ where: { loanId: id }, orderBy: { createdAt: "desc" } })]);
  const u = p.emprunteur.user, sien = u.id === s.user.id, actif = p.statut === "ACTIF", solder = actif ? pourSolder(p) : null, c = p.conditions;
  const corrige = s.permissions.has("corrections.demander") && !sien;
  return (
    <>
      <EnTete titre={`Prêt de ${fcfa(p.capital)}`} intro={`${p.reference}, ${u.firstName} ${u.lastName}`} retour={["/admin/prets-actifs", "Prêts actifs"]} action={<Statut code={statutAffiche(p)} />} />
      <div className="grid items-start gap-6 xl:grid-cols-[1fr_1.2fr]">
        <div className="space-y-6">
          <section className="carte"><h2 className="text-xl">Situation</h2><Donnees lignes={[["Client", <Link key="c" href={`/admin/emprunteurs/${p.emprunteur.id}`} className="lien">{u.firstName} {u.lastName}</Link>], ["Remis le", enDate(p.decaisseLe)], ["Capital restant", fcfa(actif ? p.capitalRestant : 0)], ["Intérêts restants", fcfa(p.interetsRestants)], ["Pénalités dues", fcfa(p.penalites)], ["Total restant", fcfa(p.totalRestant)], ...(solder ? [["Pour solder aujourd'hui", fcfa(solder.total)]] as const : []), ...(p.interetsAnnules.gt(0) ? [["Intérêts annulés", fcfa(p.interetsAnnules)]] as const : []), ["Soldé le", enDate(p.soldeLe)]]} /></section>
          {c && <section className="carte"><h2 className="text-xl">Conditions signées</h2><Donnees lignes={[["Intérêts", `${fcfa(c.totalInterest)} (${pourcent(c.interestRate)})`], ...(c.discountAmount.gt(0) ? [["Réduction fidélité déduite", fcfa(c.discountAmount)]] as const : []), ["Durée", `${c.durationMonths} mois`], ["Taux annuel", pourcent(c.annualRate)], ["Pénalité", `${pourcent(c.penaltyRate)} par ${c.penaltyPeriodDays} jours`], ["Délai de grâce", `${c.penaltyGraceDays} jours`], ["Plafond", `${pourcent(c.penaltyCapRate)} de l'échéance`]]} /><div className="mt-3 flex flex-wrap gap-5">{lies.contracts.map((x) => <Link key={x.id} href={`/contrats/${x.id}`} className="lien py-1">Contrat</Link>)}{lies.debtAcks.map((x) => <Link key={x.id} href={`/contrats/${x.id}`} className="lien py-1">Reconnaissance de dette</Link>)}<Link href={`/admin/demandes/${lies.applicationId}`} className="lien py-1">Demande</Link>{lies.disbursements[0] && <Link href={`/admin/decaissements/${lies.disbursements[0].id}`} className="lien py-1">Remise</Link>}{lies.guarantees.map((g) => <Link key={g.id} href={`/admin/garanties/${g.id}`} className="lien py-1">Garantie {g.reference}</Link>)}</div></section>}
          {actif && !sien && s.permissions.has("paiements.confirmer") && <details className="carte"><summary className="min-h-11 content-center text-lg font-bold text-foret">Encaisser des espèces au bureau</summary><div className="mt-4"><Formulaire key={tous.length} action={encaisserAuBureau} fixe={{ pret: id, jeton: randomUUID() }} valeurs={{ montant: p.prochaine ? p.prochaine.total.toString() : "" }} champs={[{ nom: "montant", libelle: "Montant compté", suffixe: "F", type: "nombre", aide: `Maximum : ${fcfa(solder!.total)}.` }, { nom: "compte", type: "case", libelle: "J'ai compté l'argent devant le client." }]} bouton="Enregistrer l'encaissement" /></div></details>}
          {actif && corrige && p.remboursements.length === 0 && <details className="carte"><summary className="min-h-11 content-center font-bold text-alerte">La remise a été enregistrée par erreur</summary><div className="mt-4"><FormulaireSensible operation="correction_remise" fixe={{ pret: id }} bouton="Annuler la remise" /></div></details>}
        </div>
        <div className="space-y-6">
          <section className="carte"><h2 className="text-xl">Échéancier</h2>{p.echeances.length === 0 ? <p className="mt-2 text-sourdine">Il commence le jour de la remise de l&apos;argent.</p> : <ol className="mt-2 divide-y divide-trait">{p.echeances.map((e) => <li key={e.id} className="py-3.5"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-bold">{e.numero}. {enDateCourte(e.date)}</p><p className="montant text-sourdine">{fcfa(e.initial)}{e.total.gt(0) && !e.total.eq(e.initial) && `, reste ${fcfa(e.total)}`}</p></div><Statut code={e.total.gt(0) && e.joursRetard > 0 ? "EN_RETARD" : e.statut} /></div>
            {e.historiquePenalites.length > 0 && <details className="mt-1"><summary className="lien min-h-11 content-center">Pénalités : {fcfa(e.penaliteAcquise)}{e.penalite.gt(0) ? `, dont ${fcfa(e.penalite)} à payer` : ""}</summary><ul className="mt-1 text-sm">{e.historiquePenalites.map((h) => <li key={h.numero} className="flex justify-between gap-4 py-1"><span>{enDateCourte(h.date)}, sur {fcfa(h.base)} impayés</span><span className="montant">{fcfa(h.montant)}</span></li>)}{e.exoneree.gt(0) && <li className="flex justify-between gap-4 py-1 font-bold"><span>Annulées</span><span className="montant">− {fcfa(e.exoneree)}</span></li>}</ul>{e.penalite.gt(0) && corrige && <details className="mt-2"><summary className="lien min-h-11 content-center">Annuler les pénalités dues</summary><div className="mt-3"><FormulaireSensible operation="exoneration" fixe={{ echeance: e.id }} bouton="Annuler ces pénalités" /></div></details>}</details>}</li>)}</ol>}</section>
          <section className="carte"><h2 className="text-xl">Paiements</h2>{tous.length === 0 ? <p className="mt-2 text-sourdine">Aucun paiement.</p> : <ul className="mt-2 divide-y divide-trait">{tous.map((r) => <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><Link href={`/admin/remboursements/${r.id}`} className="lien montant">{fcfa(r.amount)}</Link><p className="text-sm text-sourdine">{enDateCourte(r.paidAt ?? r.createdAt)}, {r.reference}</p></div><Statut code={r.status} /></li>)}</ul>}</section>
        </div>
      </div>
    </>
  );
}
