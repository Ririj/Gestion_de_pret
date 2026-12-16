import Link from "next/link";
import { notFound } from "next/navigation";
import { Fichier } from "@/components/documents-equipe";
import { Formulaire } from "@/components/formulaire";
import { Donnees, EnTete } from "@/components/ui/page";
import { Statut } from "@/components/ui/statut";
import { db } from "@/lib/db";
import { enDate, enDateHeure, fcfa } from "@/lib/format";
import { exiger } from "@/modules/auth/session";
import { GARANTIES } from "@/modules/demandes/libelles";
import { deposerGarantie, evaluerGarantie, restituerGarantie, signalerLitige } from "@/modules/garanties/actions";

export const metadata = { title: "Garantie" };
const aujourdHui = () => new Date().toISOString().slice(0, 10);

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const s = await exiger("dossiers.consulter");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [g, journal] = await Promise.all([
    db.guarantee.findUnique({ where: { id }, include: { borrower: { include: { user: true } }, loan: true, application: true, documents: true, receipts: { orderBy: { createdAt: "asc" } } } }),
    db.auditLog.findMany({ where: { entityType: "Guarantee", entityId: id }, orderBy: { createdAt: "desc" }, include: { actor: true } }),
  ]);
  if (!g) notFound();
  const peut = s.permissions.has("prets.approuver") && g.borrower.userId !== s.user.id;
  const rendable = !g.loan || ["SOLDE", "ANNULE"].includes(g.loan.status);
  const etude = !g.loanId && ["A_VERIFIER", "EN_ATTENTE", "ACCEPTEE"].includes(g.status);
  return (
    <>
      <EnTete titre={g.description} intro={g.reference} retour={g.applicationId && !g.loanId ? [`/admin/demandes/${g.applicationId}`, "Demande"] : ["/admin/garanties", "Garanties"]} action={<Statut code={g.status} />} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <section className="carte"><Donnees lignes={[["Client", <Link key="c" href={`/admin/emprunteurs/${g.borrowerId}`} className="lien">{g.borrower.user.firstName} {g.borrower.user.lastName}</Link>], ["Type", GARANTIES[g.type]], ["Propriétaire", g.ownerName], ["Valeur déclarée", fcfa(g.declaredValue)], ["Valeur estimée", g.estimatedValue ? fcfa(g.estimatedValue) : "À évaluer"], ["Prêt", g.loan ? <Link key="p" href={`/admin/prets/${g.loan.id}`} className="lien">{g.loan.reference}</Link> : "Aucun"], ["Déposée le", enDate(g.depositedAt)], ["Restituée le", enDate(g.returnedAt)]]} />
            <div className="mt-3 flex flex-wrap gap-5">{g.documents.map((x, i) => <Fichier key={x.id} id={x.fileId}>Photo {i + 1}</Fichier>)}{g.receipts.map((r) => <Link key={r.id} href={`/recus/${r.id}`} className="lien py-1">{r.type === "DEPOT_GARANTIE" ? "Reçu de dépôt" : "Reçu de restitution"}</Link>)}</div></section>
          <section className="carte"><h2 className="text-xl">Historique</h2>{journal.length === 0 ? <p className="mt-2 text-sourdine">Aucune action pour l&apos;instant.</p> : <ol className="mt-3 space-y-3">{journal.map((j) => <li key={j.id}><p className="font-bold">{({ acceptee: "Acceptée", refusee: "Refusée", conservee: "Conservée", restituee: "Restituée", en_litige: "En litige" } as Record<string, string>)[j.action.split(".")[1]!] ?? j.action}</p><p className="text-sm text-sourdine">{enDateHeure(j.createdAt)}, {j.actor?.firstName}. {String((j.details as { note?: string } | null)?.note ?? "")}</p></li>)}</ol>}</section>
        </div>
        {peut && <div key={g.status} className="space-y-6">
          {etude && <section className="carte"><h2 className="mb-4 text-xl">Évaluer</h2><Formulaire action={evaluerGarantie} fixe={{ id }} valeurs={{ valeur: g.estimatedValue ? String(Number(g.estimatedValue)) : "", resultat: g.status === "ACCEPTEE" ? "ACCEPTEE" : "" }} champs={[{ nom: "resultat", libelle: "Cette garantie est-elle recevable ?", type: "boutons", options: [["ACCEPTEE", "Oui, acceptée"], ["REFUSEE", "Non, refusée"]] }, { nom: "valeur", libelle: "Valeur estimée", suffixe: "F", type: "nombre" }, { nom: "note", libelle: "Comment l'avez-vous évaluée ?", type: "zone" }]} bouton="Enregistrer l'évaluation" /></section>}
          {g.status === "ACCEPTEE" && <section className="carte"><h2 className="mb-4 text-xl">Enregistrer le dépôt</h2><Formulaire action={deposerGarantie} fixe={{ id }} valeurs={{ date: aujourdHui() }} champs={[{ nom: "date", libelle: "Date du dépôt", type: "date" }, { nom: "etat", libelle: "État du bien reçu", type: "zone", max: 300 }]} bouton="Le bien est reçu" /></section>}
          {["CONSERVEE", "EN_LITIGE"].includes(g.status) && <section className="carte"><h2 className="mb-4 text-xl">Restituer</h2>{rendable ? <Formulaire action={restituerGarantie} fixe={{ id }} valeurs={{ date: aujourdHui() }} champs={[{ nom: "date", libelle: "Date de restitution", type: "date" }, { nom: "etat", libelle: "État du bien et personne qui le reçoit", type: "zone", max: 300 }]} bouton="Le bien est rendu" /> : <p>Possible dès que le prêt sera soldé.</p>}</section>}
          {["CONSERVEE", "EN_LITIGE"].includes(g.status) && <details className="carte"><summary className="min-h-11 content-center font-bold text-foret">{g.status === "CONSERVEE" ? "Signaler un litige" : "Clore le litige"}</summary><div className="mt-4"><Formulaire action={signalerLitige} fixe={{ id, sens: g.status === "CONSERVEE" ? "ouvrir" : "clore" }} champs={[{ nom: "note", libelle: "Situation", type: "zone", aide: "Un litige ne permet ni de vendre ni de garder le bien." }]} bouton="Enregistrer" /></div></details>}
        </div>}
      </div>
    </>
  );
}
