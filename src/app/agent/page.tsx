import Link from "next/link";
import { Formulaire } from "@/components/formulaire";
import { GuidesEquipe } from "@/components/guides-equipe";
import { EnTete, Vide } from "@/components/ui/page";
import { Statut } from "@/components/ui/statut";
import { m } from "@/finance";
import { db } from "@/lib/db";
import { enDateCourte, enDateHeure, fcfa, telephone } from "@/lib/format";
import { exiger } from "@/modules/auth/session";
import { soldeDe } from "@/modules/comptabilite/grand-livre";
import { declarerRemise, encaisserRendezVous, envoyerCodeClient, remettreEspeces } from "@/modules/tresorerie/actions-agent";

export default async function Page() {
  const { user, permissions } = await exiger("espace.agent");
  const nom = { include: { borrower: { include: { user: { select: { firstName: true, lastName: true, phone: true } } } } } } as const;
  // Chaque requête est limitée aux missions affectées à cet agent.
  const [remises, rdv, conversations, detenu, recus] = await Promise.all([
    db.disbursement.findMany({ where: { agentId: user.id, status: { in: ["PROGRAMMEE", "EFFECTUEE"] } }, include: { loan: nom }, orderBy: { scheduledAt: "asc" } }),
    db.cashAppointment.findMany({ where: { agentId: user.id, status: { in: ["AGENT_AFFECTE", "PROGRAMME"] } }, include: { loan: nom }, orderBy: { scheduledAt: "asc" } }),
    db.conversation.findMany({ where: { status: { not: "CLOTURE" }, assignments: { some: { agentId: user.id, endedAt: null } } }, orderBy: { updatedAt: "desc" } }),
    soldeDe(db, "CAISSE_AGENT", user.id),
    db.financialTransaction.findMany({ where: { createdById: user.id, type: { in: ["DECAISSEMENT", "REMBOURSEMENT"] } }, orderBy: { createdAt: "desc" }, take: 5, include: { receipts: true } }),
  ]);
  const entete = (t: string, montant: { toString(): string }, statut: string, qui: { firstName: string; lastName: string }, tel: string, lieu: string, quand: string) => (
    <><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-sourdine">{t}</p><p className="montant text-2xl font-extrabold text-foret">{fcfa(montant)}</p></div><Statut code={statut} /></div><p className="mt-3 font-bold">{qui.firstName} {qui.lastName}</p><p>{lieu}. <a href={`tel:+${tel}`} className="lien inline-block py-1">{telephone(tel)}</a></p><p className="text-sourdine">{quand}</p></>
  );
  const ouvrir = (titre: string, contenu: React.ReactNode) => <details className="mt-3 border-t border-trait pt-3"><summary className="lien min-h-11 content-center">{titre}</summary><div className="mt-3 space-y-5">{contenu}</div></details>;
  return (
    <>
      <EnTete titre={`Bonjour, ${user.firstName}`} intro="Vous voyez uniquement les missions et conversations qui vous sont confiées." />
      <div className="grid items-start gap-7 lg:grid-cols-[1.4fr_1fr]">
        <section><h2 className="mb-3 text-xl">Espèces à remettre ou encaisser</h2>{remises.length + rdv.length === 0 ? <Vide titre="Aucune mission en cours" /> : <ul className="space-y-4">
          {remises.map((r) => <li key={r.id} className="carte">{entete("Remettre", r.amount, r.status, r.loan.borrower.user, r.contactPhone ?? r.loan.borrower.user.phone, `${r.district}, ${r.city}`, r.scheduledAt ? enDateHeure(r.scheduledAt) : "À programmer")}
            {r.status === "EFFECTUEE" ? <p className="mt-3 rounded-lg bg-brume p-4">Votre déclaration attend la confirmation de l&apos;administration.</p> : detenu.lt(m(r.amount)) ? <p className="mt-3 rounded-lg bg-or-pale p-4">Il vous manque {fcfa(m(r.amount).minus(detenu))}. Demandez les fonds à l&apos;administration avant le rendez-vous.</p> : <>
              {ouvrir("Le client confirme par code", <><p>1. Comptez l&apos;argent ensemble. 2. Envoyez le code à son adresse e-mail. 3. Le client vous le dicte.</p><Formulaire action={envoyerCodeClient} fixe={{ id: r.id }} bouton="Envoyer le code au client" /><Formulaire action={remettreEspeces} fixe={{ id: r.id }} champs={[{ nom: "code", libelle: "Code reçu par le client", type: "nombre", max: 8 }]} bouton="Confirmer la remise" /></>)}
              {ouvrir("Le code n'arrive pas", <><p>Faites signer un reçu papier, puis photographiez-le. L&apos;administration appellera le client avant de confirmer.</p><Formulaire action={declarerRemise} fixe={{ id: r.id }} champs={[{ nom: "photo", libelle: "Photo du reçu signé", type: "fichier", pdf: false }]} bouton="Déclarer la remise" /></>)}</>}</li>)}
          {rdv.map((r) => <li key={r.id} className="carte">{entete("Encaisser", r.expectedAmount, r.status, r.loan.borrower.user, r.loan.borrower.user.phone, `${r.district}, ${r.city}`, r.scheduledAt ? enDateHeure(r.scheduledAt) : `Date à fixer. Souhaité : ${r.preferredSlot.toLowerCase()}`)}
            {r.status === "PROGRAMME" && ouvrir("Enregistrer l'encaissement", <Formulaire action={encaisserRendezVous} fixe={{ id: r.id }} valeurs={{ montant: String(Number(r.expectedAmount)) }} champs={[{ nom: "montant", libelle: "Montant compté", suffixe: "F", type: "nombre" }, { nom: "compte", type: "case", libelle: "J'ai compté l'argent devant le client et je le détiens." }]} bouton="Confirmer la réception" />)}</li>)}
        </ul>}</section>
        <div className="space-y-7">
          <section className="rounded-xl bg-foret p-6 text-white"><h2 className="text-lg text-white">Espèces que vous détenez</h2><p className="montant mt-2 text-3xl font-extrabold">{fcfa(detenu)}</p><p className="mt-2 text-white/85">À remettre à l&apos;administration ou aux clients prévus.</p></section>
          {recus.length > 0 && <section><h2 className="mb-3 text-xl">Mes dernières opérations</h2><ul className="carte divide-y divide-trait py-1! sm:py-2!">{recus.map((t) => <li key={t.id} className="flex items-center justify-between gap-3 py-3"><span>{enDateCourte(t.occurredAt)}, {t.type === "DECAISSEMENT" ? "remise" : "encaissement"}</span>{t.receipts[0] && <Link href={`/recus/${t.receipts[0].id}`} className="lien">{t.receipts[0].reference}</Link>}</li>)}</ul></section>}
          <section><h2 className="mb-3 text-xl">Mes conversations</h2>{conversations.length === 0 ? <Vide titre="Aucune conversation" /> : <ul className="carte divide-y divide-trait py-1! sm:py-2!">{conversations.map((c) => <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><Link href={`/agent/messages/${c.id}`} className="lien">{c.subject}</Link><Statut code={c.status} /></li>)}</ul>}</section>
          <GuidesEquipe permissions={permissions} />
        </div>
      </div>
    </>
  );
}
