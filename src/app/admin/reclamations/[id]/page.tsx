import Link from "next/link";
import { notFound } from "next/navigation";
import { Formulaire } from "@/components/formulaire";
import { INCLURE_SUIVI, PiecesReclamation, SuiviReclamation } from "@/components/suivi-reclamation";
import { Donnees, EnTete } from "@/components/ui/page";
import { Statut } from "@/components/ui/statut";
import { db } from "@/lib/db";
import { enDateHeure, telephone } from "@/lib/format";
import { exiger } from "@/modules/auth/session";
import { CATEGORIES_RECLAMATION } from "@/modules/contenus/libelles";
import { confier, repondreAuClient } from "@/modules/reclamations/actions";
import { FINIES, responsables } from "@/modules/reclamations/reclamations";

export const metadata = { title: "Réclamation" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const s = await exiger("reclamations.traiter");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [c, equipe] = await Promise.all([db.complaint.findFirst({ where: { id, borrower: { userId: { not: s.user.id } } }, include: { ...INCLURE_SUIVI, borrower: { include: { user: true } } } }), responsables()]);
  if (!c) notFound();
  const u = c.borrower.user, finie = FINIES.includes(c.status);
  return (
    <>
      <EnTete titre={`${CATEGORIES_RECLAMATION[c.category]}, ${c.reference}`} intro={`${u.firstName} ${u.lastName}`} retour={["/admin/reclamations", "Réclamations"]} action={<Statut code={c.status} />} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <section className="carte"><h2 className="text-xl">Ce que dit le client</h2><p className="mt-3 break-words whitespace-pre-wrap">{c.description}</p><PiecesReclamation pieces={c.attachments} /></section>
          <section className="carte"><Donnees lignes={[["Client", <Link key="c" href={`/admin/emprunteurs/${c.borrowerId}`} className="lien">{u.firstName} {u.lastName}</Link>], ["Téléphone", telephone(u.phone)], ["Prêt", c.loan ? <Link key="p" href={`/admin/prets/${c.loanId}`} className="lien">{c.loan.reference}</Link> : "Non précisé"], ["Reçue le", enDateHeure(c.createdAt)], ["Responsable", c.handler ? `${c.handler.firstName} ${c.handler.lastName}` : "Personne"]]} /></section>
          <SuiviReclamation events={c.events} moi={s.user.id} />
        </div>
        {!finie && <div className="space-y-6">
          <section className="carte"><h2 className="mb-4 text-xl">Répondre</h2><Formulaire key={c.events.length} action={repondreAuClient} fixe={{ id }} champs={[{ nom: "suite", libelle: "Suite donnée", type: "boutons", options: [["ATTENTE_CLIENT", "Demander une précision"], ["RESOLUE", "Réclamation résolue"], ["REJETEE", "Réclamation rejetée"]] }, { nom: "reponse", libelle: "Message au client", type: "zone", max: 2000 }]} bouton="Envoyer au client" /><p className="mt-4 rounded-lg bg-or-pale p-4 text-sm">Cette réponse ne change aucun montant. S&apos;il y a une erreur, corrigez d&apos;abord le paiement, la remise ou la pénalité depuis la fiche du prêt : l&apos;opération sera documentée et validée.</p></section>
          <section className="carte"><Formulaire key={c.handlerId ?? "aucun"} action={confier} fixe={{ id }} valeurs={{ responsable: c.handlerId ?? s.user.id }} champs={[{ nom: "responsable", libelle: "Responsable", type: "choix", options: equipe.filter(([x]) => x !== u.id) }]} bouton={c.handlerId ? "Changer de responsable" : "Confier la réclamation"} /></section>
        </div>}
      </div>
    </>
  );
}
