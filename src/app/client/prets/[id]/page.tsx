import Link from "next/link";
import { notFound } from "next/navigation";
import { Donnees, EnTete } from "@/components/ui/page";
import { Statut } from "@/components/ui/statut";
import { enDate, enDateCourte, fcfa, pourcent } from "@/lib/format";
import { clientCourant } from "@/modules/auth/client";
import { db } from "@/lib/db";
import { pourSolder, pretDe, statutAffiche } from "@/modules/prets/lecture";

export const metadata = { title: "Détail du prêt" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const p = await pretDe((await clientCourant()).borrower.id, (await params).id);
  if (!p) notFound();
  const c = p.conditions, solder = p.statut === "ACTIF" ? pourSolder(p) : null;
  const [recus, textes] = await Promise.all([db.receipt.findMany({ where: { transaction: { loanId: p.id } }, include: { transaction: { include: { reversedBy: true } } } }), db.loan.findUniqueOrThrow({ where: { id: p.id }, select: { contracts: { where: { content: { not: null } } }, debtAcks: { where: { content: { not: null } } } } })]);
  const recuDe = (paiement: string) => recus.find((r) => r.transaction?.repaymentId === paiement)?.id;
  const recuRemise = recus.find((r) => r.type === "DECAISSEMENT" && !r.transaction?.reversedBy)?.id;
  return (
    <>
      <EnTete titre={p.objet ?? "Mon prêt"} intro={p.reference} retour={["/client/prets", "Mes prêts"]} action={<Statut code={statutAffiche(p)} />} />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.2fr]">
        <section className="carte">
          <p className="text-sourdine">Total restant à payer</p><p className="montant text-4xl font-extrabold text-foret">{fcfa(p.totalRestant)}</p>
          <div className="mt-4"><Donnees lignes={[
            ["Capital initial", fcfa(p.capital)], ["Intérêts", fcfa(p.interets)], ...(c?.discountAmount.gt(0) ? [["Réduction client fidèle, déjà déduite", fcfa(c.discountAmount)]] as const : []), ["Total du contrat", fcfa(p.totalContractuel)], ["Capital restant", fcfa(p.capitalRestant)], ["Intérêts restants", fcfa(p.interetsRestants)],
            ["Pénalités", fcfa(p.penalites)], ...(p.interetsAnnules.gt(0) ? [["Intérêts annulés", fcfa(p.interetsAnnules)]] as const : []), ...(solder ? [["Pour tout solder aujourd'hui", fcfa(solder.total)]] as const : []), ["Argent reçu le", enDate(p.decaisseLe)], ["Fin prévue", enDate(p.finPrevue)],
            ...(c ? [["Taux du contrat", `${pourcent(c.interestRate)}${c.interestMode === "FORFAITAIRE" ? " pour toute la durée" : " par mois"}`], ["Équivalent en taux annuel", pourcent(c.annualRate)]] as const : []),
          ]} /></div>
          {solder && <Link href={`/client/remboursements?pret=${p.id}`} className="btn-principal mt-5 w-full">Rembourser</Link>}
          <div className="mt-4 flex flex-wrap gap-x-5">{recuRemise && <Link href={`/recus/${recuRemise}`} className="lien py-2">Reçu de remise</Link>}{textes.contracts.map((x) => <Link key={x.id} href={`/contrats/${x.id}`} className="lien py-2">Contrat</Link>)}{textes.debtAcks.map((x) => <Link key={x.id} href={`/contrats/${x.id}`} className="lien py-2">Reconnaissance de dette</Link>)}<Link href={`/client/reclamations/nouvelle?pret=${p.id}`} className="lien py-2">Contester un montant</Link></div>
        </section>
        <div className="space-y-6">
          <section className="carte"><h2 className="text-xl">Échéancier</h2>
            <ol className="mt-3 divide-y divide-trait">{p.echeances.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3.5">
                <div><p className="font-bold">{enDateCourte(e.date)}</p><p className="montant text-sourdine">{fcfa(e.initial)}{e.total.gt(0) && !e.total.eq(e.initial) && `, reste ${fcfa(e.total)}`}</p></div>
                <Statut code={e.reste.gt(0) && e.joursRetard > 0 ? "EN_RETARD" : e.statut} />
                {e.reste.gt(0) && e.joursRetard > 0 && <p className="w-full text-sm text-alerte">{e.joursRetard} jours de retard, {e.periodes} semaine{e.periodes > 1 ? "s" : ""} comptée{e.periodes > 1 ? "s" : ""} après le délai de grâce. Pénalité : {fcfa(e.penalite)}{e.plafondAtteint ? " (maximum atteint)" : ""}.</p>}
              </li>
            ))}</ol>
          </section>
          <section className="carte"><h2 className="text-xl">Mes remboursements</h2>
            {p.remboursements.length === 0 ? <p className="mt-2 text-sourdine">Aucun remboursement confirmé pour l'instant.</p> : <ul className="mt-3 divide-y divide-trait">{p.remboursements.map((r) => {
              const t = (k: "principal" | "interest" | "penalty") => r.allocations.reduce((s, a) => s + Number(a[k]), 0);
              return <li key={r.id} className="py-3.5"><p className="flex justify-between gap-4 font-bold"><span>{enDateCourte(r.confirmedAt)}</span><span className="montant">{fcfa(r.amount)}</span></p><p className="text-sm text-sourdine">Capital {fcfa(t("principal"))}, intérêts {fcfa(t("interest"))}{t("penalty") > 0 && `, pénalités ${fcfa(t("penalty"))}`}. {r.reference}. {recuDe(r.id) && <Link href={`/recus/${recuDe(r.id)}`} className="lien">Reçu</Link>}</p></li>;
            })}</ul>}
          </section>
        </div>
      </div>
    </>
  );
}
