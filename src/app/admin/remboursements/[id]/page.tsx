import Link from "next/link";
import { notFound } from "next/navigation";
import { Fichier } from "@/components/documents-equipe";
import { Formulaire } from "@/components/formulaire";
import { FormulaireSensible } from "@/components/formulaire-sensible";
import { Bandeau } from "@/components/ui/bandeau";
import { Donnees, EnTete } from "@/components/ui/page";
import { Statut } from "@/components/ui/statut";
import { db } from "@/lib/db";
import { enDate, enDateHeure, fcfa, telephone } from "@/lib/format";
import { exiger } from "@/modules/auth/session";
import { CANAUX } from "@/modules/demandes/libelles";
import { INCLURE_PRET } from "@/modules/prets/calcul";
import { traiterPaiement } from "@/modules/tresorerie/actions";
import { ventiler } from "@/modules/tresorerie/paiement";

export const metadata = { title: "Vérifier un paiement" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const s = await exiger("dossiers.consulter");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const r = await db.repayment.findUnique({ where: { id }, include: { proofs: true, allocations: { include: { schedule: true }, orderBy: { schedule: { number: "asc" } } }, transactions: { include: { receipts: true, reversedBy: true } }, loan: { include: { ...INCLURE_PRET, borrower: { include: { user: true } } } } } });
  if (!r) notFound();
  const u = r.loan.borrower.user, sien = u.id === s.user.id;
  const ouvert = ["EN_ATTENTE", "EN_VERIFICATION", "DOUBLON", "INTROUVABLE"].includes(r.status);
  const memes = r.externalRef ? await db.repayment.findMany({ where: { id: { not: id }, externalRef: { equals: r.externalRef, mode: "insensitive" } }, include: { loan: { include: { borrower: { include: { user: true } } } } } }) : [];
  const apercu = ouvert && r.loan.status === "ACTIF" ? ventiler(r.loan, Number(r.amount), r.paidAt ?? r.createdAt) : null;
  const recu = r.transactions.flatMap((t) => t.receipts)[0];
  return (
    <>
      <EnTete titre={`Paiement de ${fcfa(r.amount)}`} intro={`${r.reference}, ${CANAUX[r.channel]}`} retour={["/admin/remboursements", "Remboursements"]} action={<Statut code={r.status} />} />
      {memes.length > 0 && <div className="mb-6"><Bandeau ton="erreur">Cette référence figure aussi sur : {memes.map((x) => `${x.reference} (${x.loan.borrower.user.firstName} ${x.loan.borrower.user.lastName})`).join(", ")}.</Bandeau></div>}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <section className="carte"><h2 className="text-xl">Déclaration</h2><Donnees lignes={[["Client", <Link key="c" href={`/admin/emprunteurs/${r.loan.borrowerId}`} className="lien">{u.firstName} {u.lastName}</Link>], ["Prêt", <Link key="p" href={`/admin/prets/${r.loanId}`} className="lien">{r.loan.reference}</Link>], ["Montant annoncé", fcfa(r.declaredAmount ?? r.amount)], ["Date du paiement", enDate(r.paidAt)], ...(r.channel === "ORANGE_MONEY" ? [["Expéditeur", r.senderName ?? "—"], ["Numéro d'envoi", r.senderPhone ? telephone(r.senderPhone) : "—"], ["Référence", r.externalRef ?? "—"]] as const : []), ["Déclaré le", enDateHeure(r.createdAt)], ["Confirmé le", enDateHeure(r.confirmedAt)]]} />{r.proofs.map((p) => <Fichier key={p.id} id={p.fileId}>Ouvrir la capture envoyée</Fichier>)}{r.reviewNote && <p className="mt-3 rounded-lg bg-brume p-4">{r.reviewNote}</p>}{recu && <Link href={`/recus/${recu.id}`} className="btn-secondaire mt-4 w-full">Voir le reçu</Link>}</section>
          {apercu && <section className="carte"><h2 className="text-xl">Ce que ce paiement réglerait</h2>{apercu.ok ? <><Donnees lignes={[["Capital", fcfa(apercu.capital)], ["Intérêts", fcfa(apercu.interets)], ["Pénalités", fcfa(apercu.penalites)]]} />{apercu.cloture && <p className="mt-3 font-bold text-emeraude-fonce">Ce paiement solde entièrement le prêt.</p>}</> : <p className="mt-2 text-alerte">Le montant dépasse le solde à cette date : {fcfa(apercu.solde.total)}.</p>}</section>}
          {r.allocations.length > 0 && <section className="carte"><h2 className="text-xl">Répartition</h2><ul className="mt-2 divide-y divide-trait">{r.allocations.map((a) => <li key={a.id} className="py-3"><p className="font-bold">Échéance {a.schedule.number}</p><p className="text-sm text-sourdine">Capital {fcfa(a.principal)}, intérêts {fcfa(a.interest)}, pénalités {fcfa(a.penalty)}</p></li>)}</ul></section>}
        </div>
        <div key={r.status} className="space-y-6">
          {sien && <Bandeau>C&apos;est votre propre paiement : une autre personne doit le vérifier.</Bandeau>}
          {ouvert && !sien && r.channel === "ORANGE_MONEY" && s.permissions.has("paiements.confirmer") && <section className="carte"><h2 className="text-xl">Vérifier</h2><p className="mt-2 mb-5">Cherchez cette transaction dans votre compte Orange Money. La capture du client ne suffit jamais. Corrigez le montant ou la date si le relevé est différent.</p>
            <Formulaire action={traiterPaiement} fixe={{ id }} valeurs={{ montant: String(Number(r.amount)), date: (r.paidAt ?? r.createdAt).toISOString().slice(0, 10), reference: r.externalRef ?? "" }} champs={[{ nom: "montant", libelle: "Montant réellement reçu", suffixe: "F", type: "nombre" }, { nom: "date", libelle: "Date sur le relevé", type: "date" }, { nom: "reference", libelle: "Référence sur le relevé", type: "texte", max: 40 }, { nom: "verifie", type: "case", libelle: "J'ai vu l'argent arriver sur le compte Orange Money." }, { nom: "note", libelle: "Message au client", type: "texte", facultatif: true, aide: "Nécessaire si vous ne confirmez pas." }]}
              boutons={[{ nom: "decision", valeur: "CONFIRME", texte: "Confirmer le paiement" }, ...(r.status !== "EN_VERIFICATION" ? [{ nom: "decision", valeur: "EN_VERIFICATION", texte: "Vérifier plus tard", secondaire: true }] : []), { nom: "decision", valeur: "INTROUVABLE", texte: "Introuvable", secondaire: true }, { nom: "decision", valeur: "DOUBLON", texte: "Doublon", secondaire: true }, { nom: "decision", valeur: "REFUSE", texte: "Refuser", secondaire: true }]} /></section>}
          {r.status === "CONFIRME" && !sien && s.permissions.has("corrections.demander") && <details className="carte"><summary className="min-h-11 content-center font-bold text-alerte">Ce paiement a été confirmé par erreur</summary><div className="mt-4"><p className="mb-4">Une opération inverse sera enregistrée. Rien n&apos;est effacé.</p><FormulaireSensible operation="correction_paiement" fixe={{ paiement: id }} bouton="Annuler ce paiement" /></div></details>}
        </div>
      </div>
    </>
  );
}
