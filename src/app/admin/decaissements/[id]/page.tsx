import Link from "next/link";
import { notFound } from "next/navigation";
import { Fichier } from "@/components/documents-equipe";
import { Formulaire } from "@/components/formulaire";
import { Bandeau } from "@/components/ui/bandeau";
import { Donnees, EnTete } from "@/components/ui/page";
import { Statut } from "@/components/ui/statut";
import { m } from "@/finance";
import { dechiffrer } from "@/lib/chiffrement";
import { db } from "@/lib/db";
import { enDate, enDateHeure, fcfa, telephone } from "@/lib/format";
import { exiger } from "@/modules/auth/session";
import { soldeDe } from "@/modules/comptabilite/grand-livre";
import { CANAUX } from "@/modules/demandes/libelles";
import { affecterRemise, confirmerEnvoiOrange, rejeterDeclaration, renvoyerChoixRemise, validerRemiseEspeces } from "@/modules/tresorerie/actions";
import { agentsActifs, champDateHeure } from "@/modules/tresorerie/agents";

export const metadata = { title: "Remise de l'argent" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const s = await exiger("dossiers.consulter");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await db.disbursement.findUnique({ where: { id }, include: { agent: true, paymentMethod: true, transactions: { include: { receipts: true } }, loan: { include: { contracts: true, debtAcks: true, guarantees: true, application: true, borrower: { include: { user: true } } } } } });
  if (!d) notFound();
  const especes = d.channel === "ESPECES", u = d.loan.borrower.user;
  const [solde, agents] = await Promise.all([especes ? (d.agentId ? soldeDe(db, "CAISSE_AGENT", d.agentId) : m(0)) : soldeDe(db, "ORANGE_MONEY"), agentsActifs()]);
  const ouverte = !["CONFIRMEE", "ANNULEE"].includes(d.status);
  const signe = d.loan.contracts.some((c) => c.status === "SIGNE") && d.loan.debtAcks.every((c) => c.status === "SIGNE");
  const garantie = Boolean((d.loan.application.conditions as { garantie?: boolean } | null)?.garantie), deposee = d.loan.guarantees.some((g) => g.status === "CONSERVEE");
  const peut = s.permissions.has("paiements.confirmer") && u.id !== s.user.id, pret = signe && (!garantie || deposee);
  const numero = d.paymentMethod ? telephone(dechiffrer(d.paymentMethod.numberEnc, `om:${d.loan.borrowerId}`)) : "—";
  const recu = d.transactions.flatMap((t) => t.receipts)[0];
  return (
    <>
      <EnTete titre={`Remettre ${fcfa(d.amount)}`} intro={`${d.reference}, prêt ${d.loan.reference}`} retour={["/admin/decaissements", "Décaissements"]} action={<Statut code={d.status} />} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <section className="carte"><h2 className="text-xl">{CANAUX[d.channel]}</h2><Donnees lignes={[["Client", <Link key="c" href={`/admin/emprunteurs/${d.loan.borrowerId}`} className="lien">{u.firstName} {u.lastName}</Link>], ...(especes ? [["Lieu", `${d.district}, ${d.city}`], ["Téléphone", telephone(d.contactPhone ?? u.phone)], ["Souhait", d.handoverNote ?? "—"], ["Agent", d.agent ? `${d.agent.firstName} ${d.agent.lastName}` : "À affecter"], ["Rendez-vous", enDateHeure(d.scheduledAt)]] as const : [["Titulaire", d.paymentMethod?.holderName ?? "—"], ["Numéro", numero]] as const), ["Remis le", enDate(d.completedAt)], ...(d.externalRef ? [["Référence", d.externalRef]] as const : [])]} />{d.proofFileId && <Fichier id={d.proofFileId}>Ouvrir la photo du reçu signé</Fichier>}{recu && <Link href={`/recus/${recu.id}`} className="btn-secondaire mt-4 w-full">Voir le reçu</Link>}</section>
          {ouverte && <section className="carte"><h2 className="text-xl">Avant de remettre l&apos;argent</h2><ul className="mt-3 space-y-2">{([["Documents signés", signe, "Le client doit signer son contrat."], ...(garantie ? [["Garantie déposée", deposee, "Enregistrez le dépôt sur la fiche de la garantie."]] as const : []), [especes ? "Fonds détenus par l'agent" : "Solde Orange Money", solde.gte(m(d.amount)), `${fcfa(solde)} enregistrés.`]] as const).map(([t, ok, aide]) => <li key={t} className="flex justify-between gap-4"><span>{t}</span><strong className={ok ? "text-emeraude-fonce" : "text-alerte"}>{ok ? "Prêt" : aide}</strong></li>)}</ul>{garantie && !deposee && d.loan.guarantees.map((g) => <Link key={g.id} href={`/admin/garanties/${g.id}`} className="lien mt-3 block py-1">Garantie {g.reference}</Link>)}{especes && d.agentId && solde.lt(m(d.amount)) && <Link href="/admin/caisse" className="btn-secondaire mt-4 w-full">Confier des fonds à l&apos;agent</Link>}</section>}
        </div>
        {peut && ouverte && <div key={d.status} className="space-y-6">
          {!especes && <section className="carte"><h2 className="mb-4 text-xl">Confirmer l&apos;envoi</h2>{!pret ? <p>Une condition manque encore.</p> : <><Bandeau>Envoyez d&apos;abord l&apos;argent depuis votre compte Orange Money. Enregistrez ensuite la référence ici.</Bandeau><div className="mt-5"><Formulaire action={confirmerEnvoiOrange} fixe={{ id }} valeurs={{ date: new Date().toISOString().slice(0, 10) }} champs={[{ nom: "reference", libelle: "Référence de la transaction", type: "texte", max: 40 }, { nom: "date", libelle: "Date de l'envoi", type: "date" }, { nom: "verifie", type: "case", libelle: "J'ai vérifié le nom et le numéro, et l'argent est bien parti." }]} code bouton="Confirmer la remise" /></div></>}</section>}
          {especes && d.status !== "EFFECTUEE" && <section className="carte"><h2 className="mb-4 text-xl">{d.agentId ? "Modifier le rendez-vous" : "Affecter un agent"}</h2><Formulaire key={`${d.agentId}${d.scheduledAt?.getTime()}`} action={affecterRemise} fixe={{ id }} valeurs={{ agent: d.agentId ?? "", quand: champDateHeure(d.scheduledAt) }} champs={[{ nom: "agent", libelle: "Agent", type: "choix", options: agents }, { nom: "quand", libelle: "Date et heure", type: "dateheure" }]} bouton="Programmer la remise" /></section>}
          {d.status === "EFFECTUEE" && <><section className="carte"><h2 className="mb-4 text-xl">Confirmer la remise déclarée</h2><p className="mb-4">L&apos;agent a joint une photo du reçu signé. Appelez le client avant de confirmer.</p><Formulaire action={validerRemiseEspeces} fixe={{ id }} code bouton="Le client a bien reçu l'argent" /></section><details className="carte"><summary className="min-h-11 content-center font-bold text-alerte">Rejeter cette déclaration</summary><div className="mt-4"><Formulaire action={rejeterDeclaration} fixe={{ id }} champs={[{ nom: "note", libelle: "Raison", type: "zone", max: 300 }]} bouton="Rejeter" /></div></details></>}
          {d.status !== "EFFECTUEE" && <details className="carte"><summary className="min-h-11 content-center font-bold text-foret">Faire corriger le choix par le client</summary><div className="mt-4"><Formulaire action={renvoyerChoixRemise} fixe={{ id }} champs={[{ nom: "note", libelle: "Message au client", type: "zone", max: 300, aide: "N'écrivez pas de montant : il figurera dans une notification." }]} bouton="Renvoyer au client" /></div></details>}
        </div>}
      </div>
    </>
  );
}
