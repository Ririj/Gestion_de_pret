import { notFound } from "next/navigation";
import { Formulaire } from "@/components/formulaire";
import { INCLURE_SUIVI, PiecesReclamation, SuiviReclamation } from "@/components/suivi-reclamation";
import { Bandeau } from "@/components/ui/bandeau";
import { Donnees, EnTete } from "@/components/ui/page";
import { Statut } from "@/components/ui/statut";
import { db } from "@/lib/db";
import { enDate } from "@/lib/format";
import { clientCourant } from "@/modules/auth/client";
import { CATEGORIES_RECLAMATION } from "@/modules/contenus/libelles";
import { completer } from "@/modules/reclamations/actions";
import { FINIES } from "@/modules/reclamations/reclamations";

export const metadata = { title: "Suivi de ma réclamation" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ envoi?: string }> }) {
  const { borrower, user } = await clientCourant();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const c = await db.complaint.findFirst({ where: { id, borrowerId: borrower.id }, include: INCLURE_SUIVI });
  if (!c) notFound();
  const attendu = c.status === "ATTENTE_CLIENT";
  return (
    <div className="max-w-3xl space-y-6">
      <EnTete titre={`Réclamation : ${(CATEGORIES_RECLAMATION[c.category] ?? "").toLowerCase()}`} intro={c.reference} retour={["/client/reclamations", "Mes réclamations"]} action={<Statut code={attendu ? "A_VOUS" : c.status} />} />
      {(await searchParams).envoi && c.status === "OUVERTE" && <Bandeau ton="succes">Votre réclamation est enregistrée sous le numéro {c.reference}. Nous vous préviendrons dès qu&apos;il y a du nouveau.</Bandeau>}
      {c.response && <section className="rounded-xl bg-menthe p-5 sm:p-6"><h2 className="text-xl">Notre réponse</h2><p className="mt-2 break-words whitespace-pre-wrap">{c.response}</p><p className="mt-2 text-sm text-sourdine">{enDate(c.respondedAt)}</p></section>}
      <section className="carte"><h2 className="text-xl">Ma réclamation</h2><p className="mt-3 break-words whitespace-pre-wrap">{c.description}</p><PiecesReclamation pieces={c.attachments} /><div className="mt-3"><Donnees lignes={[["Déposée le", enDate(c.createdAt)], ["Prêt concerné", c.loan?.reference ?? "Aucun en particulier"], ["Suivie par", c.handler?.firstName ?? "Pas encore attribuée"]]} /></div></section>
      <SuiviReclamation events={c.events} moi={user.id} />
      {!FINIES.includes(c.status) && <details className="carte" open={attendu}><summary className="min-h-11 content-center font-bold text-foret">{attendu ? "Répondre à notre question" : "Ajouter une précision"}</summary><div className="mt-3"><Formulaire key={c.events.length} action={completer} fixe={{ id }} champs={[{ nom: "note", libelle: "Votre précision", type: "zone", max: 2000 }, { nom: "piece", libelle: "Document", type: "fichier", facultatif: true }]} bouton="Envoyer" /></div></details>}
    </div>
  );
}
