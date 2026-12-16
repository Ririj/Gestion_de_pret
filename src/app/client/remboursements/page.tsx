import Link from "next/link";
import { Formulaire } from "@/components/formulaire";
import { Bandeau } from "@/components/ui/bandeau";
import { Donnees, EnTete, Vide } from "@/components/ui/page";
import { Statut } from "@/components/ui/statut";
import { db } from "@/lib/db";
import { enDateCourte, enDateHeure, fcfa, telephone } from "@/lib/format";
import { clientCourant } from "@/modules/auth/client";
import { CRENEAUX, options } from "@/modules/demandes/libelles";
import { lireParametres } from "@/modules/parametres/parametres";
import { pourSolder, pretsDe } from "@/modules/prets/lecture";
import { declarerPaiement, demanderRendezVous } from "@/modules/tresorerie/actions-client";

export const metadata = { title: "Mes remboursements" };

export default async function Page({ searchParams }: { searchParams: Promise<{ pret?: string }> }) {
  const { borrower, user } = await clientCourant();
  const [prets, liste, rdv, p, { pret: choisi }] = await Promise.all([
    pretsDe(borrower.id), db.repayment.findMany({ where: { loan: { borrowerId: borrower.id } }, include: { loan: { include: { application: true } }, transactions: { include: { receipts: true } } }, orderBy: { createdAt: "desc" } }),
    db.cashAppointment.findMany({ where: { loan: { borrowerId: borrower.id }, status: { in: ["DEMANDE", "AGENT_AFFECTE", "PROGRAMME"] } }, include: { agent: true } }), lireParametres(), searchParams,
  ]);
  const actifs = prets.filter((x) => x.statut === "ACTIF" && x.prochaine);
  const orange = p["orange.numero"] && p["orange.titulaire"];
  return (
    <>
      <EnTete titre="Mes remboursements" intro="Un paiement est déduit de votre solde après vérification." />
      {actifs.length > 0 && <section className="mb-9 space-y-5"><h2 className="text-xl">À payer</h2>{actifs.map((x) => {
        const e = x.prochaine!, solder = pourSolder(x), r = rdv.find((y) => y.loanId === x.id), attente = liste.filter((y) => y.loanId === x.id && ["EN_ATTENTE", "EN_VERIFICATION"].includes(y.status)).length;
        return (
          <article key={x.id} className="carte">
            <div className="grid gap-6 lg:grid-cols-2">
              <div><h3 className="text-lg">{x.objet}</h3><p className="text-sm text-sourdine">{x.reference}</p><p className="mt-3 text-sourdine">{e.joursRetard > 0 ? "Échéance en retard" : "Prochaine échéance"}</p><p className="montant text-3xl font-extrabold text-foret">{fcfa(e.total)}</p><p className={e.joursRetard > 0 ? "font-semibold text-alerte" : "text-sourdine"}>{e.joursRetard > 0 ? "En retard depuis le" : "Avant le"} {enDateCourte(e.date)}</p></div>
              <Donnees lignes={[["Capital restant", fcfa(x.capitalRestant)], ["Intérêts restants", fcfa(x.interetsRestants)], ["Pénalités", fcfa(x.penalites)], ["Pour tout solder aujourd'hui", fcfa(solder.total)]]} />
            </div>
            {solder.interetsAnnules.gt(0) && <p className="mt-3 text-sourdine">En soldant aujourd&apos;hui, vous économisez {fcfa(solder.interetsAnnules)} d&apos;intérêts.</p>}
            {attente > 0 && <div className="mt-4"><Bandeau>{attente} paiement{attente > 1 ? "s" : ""} en cours de vérification pour ce prêt. Ne payez pas deux fois la même échéance.</Bandeau></div>}
            <div className="mt-5 grid items-start gap-4 lg:grid-cols-2">
              <details className="rounded-lg border border-trait p-4" open={choisi === x.id}><summary className="min-h-11 content-center font-bold text-foret">Payer par Orange Money</summary>{orange ? <div className="mt-3 space-y-5"><ol className="list-decimal space-y-1 pl-5"><li>Envoyez l&apos;argent au numéro ci-dessous.</li><li>Gardez la référence de la transaction.</li><li>Déclarez votre paiement ici.</li></ol><Donnees lignes={[["Numéro", telephone(p["orange.numero"])], ["Bénéficiaire", p["orange.titulaire"]], ["Opérateur", "Orange Money"]]} />
                <Formulaire key={liste.length} action={declarerPaiement} fixe={{ pret: x.id }} valeurs={{ montant: e.total.toString(), numero: user.phone, expediteur: `${user.firstName} ${user.lastName}`, date: new Date().toISOString().slice(0, 10) }} champs={[{ nom: "montant", libelle: "Montant envoyé", suffixe: "F", type: "nombre", aide: `Échéance : ${fcfa(e.total)}. Tout solder : ${fcfa(solder.total)}. Un montant plus petit est possible.` }, { nom: "numero", libelle: "Numéro qui a envoyé", type: "telephone" }, { nom: "expediteur", libelle: "Nom de l'expéditeur", type: "texte" }, { nom: "reference", libelle: "Référence de la transaction", type: "texte", max: 40, aide: "Elle figure dans le SMS d'Orange Money." }, { nom: "date", libelle: "Date d'envoi", type: "date" }, { nom: "preuve", libelle: "Capture ou reçu", type: "fichier", facultatif: true }]} bouton="Déclarer mon paiement" /></div> : <p className="mt-3">Ce moyen de paiement n&apos;est pas encore ouvert. Demandez un rendez-vous en espèces.</p>}</details>
              <details className="rounded-lg border border-trait p-4" open={Boolean(r)}><summary className="min-h-11 content-center font-bold text-foret">Je souhaite rembourser en espèces</summary>{r ? <div className="mt-3"><Donnees lignes={[["État", <Statut key="s" code={r.status} />], ["Montant prévu", fcfa(r.expectedAmount)], ["Lieu", `${r.district}, ${r.city}`], ["Date", r.scheduledAt ? enDateHeure(r.scheduledAt) : "À fixer"], ["Agent", r.agent ? `${r.agent.firstName} ${r.agent.lastName}` : "À affecter"]]} /><p className="mt-3 text-sourdine">Ne remettez l&apos;argent qu&apos;à cet agent. Le reçu apparaît aussitôt dans votre espace.</p></div> : <div className="mt-3"><Formulaire action={demanderRendezVous} fixe={{ pret: x.id }} valeurs={{ montant: e.total.toString(), ville: user.city, quartier: user.district }} champs={[{ nom: "montant", libelle: "Montant prévu", suffixe: "F", type: "nombre" }, { nom: "ville", libelle: "Ville", type: "texte" }, { nom: "quartier", libelle: "Quartier", type: "texte" }, { nom: "creneau", libelle: "Moment souhaité", type: "boutons", options: options(CRENEAUX) }]} bouton="Demander un rendez-vous" /></div>}</details>
            </div>
          </article>
        );
      })}</section>}
      <h2 className="mb-3 text-xl">Historique</h2>
      {liste.length === 0 ? <Vide titre="Aucun remboursement"><p>Vos paiements et leur vérification apparaîtront ici.</p></Vide> : <ul className="carte divide-y divide-trait py-1! sm:py-2!">{liste.map((r) => { const recu = r.transactions.flatMap((t) => t.receipts)[0]; return <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="montant text-lg font-bold">{fcfa(r.amount)}</p><p className="text-sm text-sourdine">{enDateCourte(r.paidAt ?? r.createdAt)}, {r.channel === "ESPECES" ? "espèces" : "Orange Money"}, {r.loan.application.purpose}{recu && <>. <Link href={`/recus/${recu.id}`} className="lien">Reçu</Link></>}</p>{r.reviewNote && <p className="text-sm">{r.reviewNote}</p>}</div><Statut code={r.status} /></li>; })}</ul>}
    </>
  );
}
