import Link from "next/link";
import { notFound } from "next/navigation";
import { MesDocuments } from "@/components/documents";
import { Formulaire } from "@/components/formulaire";
import { Bandeau } from "@/components/ui/bandeau";
import { Donnees, EnTete } from "@/components/ui/page";
import { Statut } from "@/components/ui/statut";
import { db } from "@/lib/db";
import { dechiffrer } from "@/lib/chiffrement";
import { enDate, enDateHeure, fcfa } from "@/lib/format";
import { clientCourant } from "@/modules/auth/client";
import { annulerMaDemande, choisirReception, renvoyerDossier } from "@/modules/demandes/actions";
import { derniersDocuments, PIECES_FACULTATIVES, PIECES_OBLIGATOIRES } from "@/modules/demandes/etude";
import { CANAUX, CRENEAUX, MODES, options } from "@/modules/demandes/libelles";
import { CodeRemise } from "./code-remise";
import { Signature } from "./signature";

export const metadata = { title: "Suivi de ma demande" };
const SUIVI: Record<string, string> = {
  SOUMIS: "Nous avons reçu votre demande. Une personne va l'étudier.", EN_EXAMEN: "Une personne étudie votre dossier.", EN_ATTENTE_VALIDATION: "L'étude est terminée. La décision finale est en cours.",
  DOCUMENTS_A_COMPLETER: "Il manque un élément pour continuer l'étude.", APPROUVE: "Votre demande est acceptée. Choisissez comment recevoir votre argent.", CONTRAT_A_SIGNER: "Lisez votre contrat, puis signez-le avec un code reçu par e-mail.",
  EN_ATTENTE_DECAISSEMENT: "Votre contrat est signé. Nous préparons la remise de votre argent.", DECAISSE: "Vous avez reçu votre argent.", REFUSE: "Nous ne pouvons pas accorder ce prêt.", ANNULE: "Cette demande est annulée.",
};

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ envoi?: string }> }) {
  const { borrower, user } = await clientCourant();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await db.loanApplication.findFirst({ where: { id, borrowerId: borrower.id, status: { not: "BROUILLON" } }, include: { history: { orderBy: { createdAt: "desc" } }, loan: { include: { terms: true, contracts: true, debtAcks: true, disbursements: { where: { status: { not: "ANNULEE" } } } } } } });
  if (!d) notFound();
  const [moyen, docs] = await Promise.all([db.paymentMethod.findFirst({ where: { borrowerId: borrower.id, archivedAt: null }, orderBy: { createdAt: "desc" } }), derniersDocuments(db, borrower.id)]);
  const remise = d.loan?.disbursements[0], t = d.loan?.terms;
  const textes = [...(d.loan?.contracts ?? []).map((c) => [c.id, "Contrat de prêt", c.status] as const), ...(d.loan?.debtAcks ?? []).map((c) => [c.id, "Reconnaissance de dette", c.status] as const)];
  const choix = d.status === "APPROUVE" || (["CONTRAT_A_SIGNER", "EN_ATTENTE_DECAISSEMENT"].includes(d.status) && (!remise || remise.status === "EN_ATTENTE"));
  const note = d.status === "DOCUMENTS_A_COMPLETER" ? d.history[0]?.note : d.status === "REFUSE" ? d.decisionNote : null;

  const formulaires = (
    <div className="space-y-4">
      <details className="carte" open={d.status === "APPROUVE"}><summary className="min-h-11 content-center text-lg font-bold text-foret">Orange Money</summary><div className="mt-4"><Formulaire action={choisirReception} fixe={{ id, canal: "ORANGE_MONEY" }} valeurs={moyen ? { titulaire: moyen.holderName, numero: dechiffrer(moyen.numberEnc, `om:${borrower.id}`), garder: "oui" } : { titulaire: `${user.firstName} ${user.lastName}` }} bouton="Recevoir par Orange Money"
        champs={[{ nom: "titulaire", libelle: "Nom du titulaire", type: "texte", aide: "Exactement comme sur le compte Orange Money." }, { nom: "numero", libelle: "Numéro Orange Money", type: "telephone" }, { nom: "numero2", libelle: "Confirmez le numéro", type: "telephone" }, { nom: "garder", libelle: "Garder ces coordonnées pour la prochaine fois", type: "case" }]} /></div></details>
      <details className="carte"><summary className="min-h-11 content-center text-lg font-bold text-foret">Je souhaite recevoir mon argent en espèces</summary><div className="mt-4"><Formulaire action={choisirReception} fixe={{ id, canal: "ESPECES" }} valeurs={{ ville: user.city, quartier: user.district, contact: user.phone }} bouton="Recevoir en espèces"
        champs={[{ nom: "ville", libelle: "Ville", type: "texte" }, { nom: "quartier", libelle: "Quartier", type: "texte" }, { nom: "contact", libelle: "Numéro à appeler", type: "telephone" }, { nom: "creneau", libelle: "Moment souhaité", type: "boutons", options: options(CRENEAUX) }, { nom: "precision", libelle: "Précision sur le lieu", type: "texte", facultatif: true }]} /></div></details>
    </div>
  );
  return (
    <>
      <EnTete titre={d.purpose ?? "Ma demande"} intro={d.reference} retour={["/client/demande", "Mes demandes"]} action={<Statut code={d.status} />} />
      {(await searchParams).envoi && d.status === "SOUMIS" && <div className="mb-6"><Bandeau ton="succes">Votre demande est envoyée. Gardez votre numéro de dossier : {d.reference}.</Bandeau></div>}
      <div className="grid items-start gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-6">
          <section className="carte"><h2 className="text-xl">Où en est ma demande ?</h2><p className="mt-2">{SUIVI[d.status]}</p>{note && <p className="mt-3 rounded-lg bg-or-pale p-4">{note}</p>}</section>
          {d.status === "DOCUMENTS_A_COMPLETER" && <><MesDocuments documents={docs} types={PIECES_OBLIGATOIRES} facultatifs={PIECES_FACULTATIVES} /><section className="carte"><Formulaire action={renvoyerDossier} fixe={{ id }} bouton="J'ai terminé, renvoyer mon dossier" /></section></>}
          {t && !["ANNULE"].includes(d.status) && <section className="carte"><h2 className="text-xl">Mon offre</h2><Donnees lignes={[["Montant accordé", fcfa(d.loan!.principal)], ["Intérêts", fcfa(t.totalInterest)], ...(t.discountAmount.gt(0) ? [["Réduction, déjà déduite", fcfa(t.discountAmount)]] as const : []), ["Durée", `${t.durationMonths} mois`], ["Remboursement", MODES[t.repaymentMode]]]} /></section>}
          {choix && <section><h2 className="mb-3 text-xl">{d.status === "APPROUVE" ? "Comment souhaitez-vous recevoir votre argent ?" : "Changer de moyen de réception"}</h2>{remise && <p className="mb-3">Choix actuel : {CANAUX[remise.channel]}.</p>}{formulaires}</section>}
          {d.status === "CONTRAT_A_SIGNER" && <section className="carte"><h2 className="text-xl">Lire et signer</h2><ul className="my-4 space-y-2">{textes.map(([cid, nom]) => <li key={cid}><Link href={`/contrats/${cid}`} className="lien">Lire : {nom.toLowerCase()}</Link></li>)}</ul><Signature id={id} /></section>}
          {d.status !== "CONTRAT_A_SIGNER" && textes.length > 0 && <section className="carte"><h2 className="text-xl">Mes documents signés</h2><ul className="mt-3 divide-y divide-trait">{textes.map(([cid, nom, s]) => <li key={cid} className="flex items-center justify-between gap-3 py-3"><Link href={`/contrats/${cid}`} className="lien">{nom}</Link><Statut code={s} /></li>)}</ul></section>}
          {remise && d.status === "EN_ATTENTE_DECAISSEMENT" && <section className="carte"><h2 className="text-xl">La remise</h2><Donnees lignes={[["Moyen", CANAUX[remise.channel]], ["Lieu", remise.channel === "ESPECES" ? `${remise.district}, ${remise.city}` : "Compte Orange Money"], ["Rendez-vous", remise.scheduledAt ? enDateHeure(remise.scheduledAt) : "À fixer"], ["État", <Statut key="s" code={remise.status} />]]} />{remise.channel === "ESPECES" && remise.status === "PROGRAMMEE" && <CodeRemise id={remise.id} />}</section>}
          {d.status === "DECAISSE" && d.loan && <Link href={`/client/prets/${d.loan.id}`} className="btn-principal w-full">Voir mon prêt et mon échéancier</Link>}
        </div>
        <div className="space-y-6">
          <section className="carte"><h2 className="text-xl">Ma demande</h2><Donnees lignes={[["Montant demandé", d.requestedAmount ? fcfa(d.requestedAmount) : "—"], ["Durée demandée", `${d.durationMonths} mois`], ["Envoyée le", enDate(d.submittedAt)]]} /></section>
          <section className="carte"><h2 className="text-xl">Historique</h2><ol className="mt-3 space-y-3">{d.history.map((h) => <li key={h.id} className="flex flex-wrap items-center justify-between gap-2"><Statut code={h.toStatus} /><span className="text-sm text-sourdine">{enDateHeure(h.createdAt)}</span></li>)}</ol></section>
          {["SOUMIS", "EN_EXAMEN", "DOCUMENTS_A_COMPLETER", "EN_ATTENTE_VALIDATION", "APPROUVE", "CONTRAT_A_SIGNER"].includes(d.status) && <details className="carte"><summary className="min-h-11 content-center font-bold text-alerte">Annuler ma demande</summary><div className="mt-4"><Formulaire action={annulerMaDemande} fixe={{ id }} champs={[{ nom: "confirme", type: "case", libelle: "Je veux annuler cette demande. Je pourrai en faire une nouvelle." }]} bouton="Annuler ma demande" /></div></details>}
        </div>
      </div>
    </>
  );
}
