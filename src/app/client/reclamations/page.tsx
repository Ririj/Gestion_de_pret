import Link from "next/link";
import { EnTete, Vide } from "@/components/ui/page";
import { Statut } from "@/components/ui/statut";
import { db } from "@/lib/db";
import { enDate } from "@/lib/format";
import { clientCourant } from "@/modules/auth/client";
import { CATEGORIES_RECLAMATION } from "@/modules/contenus/libelles";

export const metadata = { title: "Mes réclamations" };

export default async function Page() {
  const { borrower } = await clientCourant();
  const liste = await db.complaint.findMany({ where: { borrowerId: borrower.id }, orderBy: { createdAt: "desc" } });
  return (
    <>
      <EnTete titre="Mes réclamations" intro="Un montant, une pénalité ou une décision vous semble incorrect ? Chaque réclamation reçoit une référence et une réponse." action={<Link href="/client/reclamations/nouvelle" className="btn-principal">Déposer une réclamation</Link>} />
      <div className="space-y-4">{liste.length === 0 && <Vide titre="Aucune réclamation" />}{liste.map((c) => <article key={c.id} className="carte"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg">{CATEGORIES_RECLAMATION[c.category]}</h2><p className="text-sm text-sourdine">{c.reference}, {enDate(c.createdAt)}</p></div><Statut code={c.status === "ATTENTE_CLIENT" ? "A_VOUS" : c.status} /></div><p className="mt-3 line-clamp-3 break-words">{c.description}</p><Link href={`/client/reclamations/${c.id}`} className="lien mt-2 inline-block py-2">{c.response ? "Lire la réponse" : "Suivre le traitement"}</Link></article>)}</div>
    </>
  );
}
