import Link from "next/link";
import { Donnees, EnTete, Vide } from "@/components/ui/page";
import { Statut } from "@/components/ui/statut";
import { db } from "@/lib/db";
import { enDate, fcfa } from "@/lib/format";
import { clientCourant } from "@/modules/auth/client";

export const metadata = { title: "Mes garanties" };

export default async function Page() {
  const { borrower } = await clientCourant();
  const liste = await db.guarantee.findMany({ where: { borrowerId: borrower.id }, include: { loan: true, receipts: { orderBy: { createdAt: "asc" } } }, orderBy: { createdAt: "desc" } });
  return (
    <>
      <EnTete titre="Mes garanties" intro="Vos biens restent les vôtres. Vous suivez ici leur dépôt et leur restitution." />
      {liste.length === 0 && <Vide titre="Aucune garantie enregistrée"><p>Une garantie est demandée selon le montant demandé. Votre carte d'identité n'en est jamais une.</p></Vide>}
      <div className="grid gap-5 lg:grid-cols-2">{liste.map((g) => <article key={g.id} className="carte"><div className="flex flex-wrap items-start justify-between gap-3"><h2 className="text-xl">{g.description}</h2><Statut code={g.status} /></div><div className="mt-4"><Donnees lignes={[["Référence", g.reference], ["Propriétaire", g.ownerName], ["Valeur déclarée", fcfa(g.declaredValue)], ["Valeur estimée", g.estimatedValue ? fcfa(g.estimatedValue) : "À évaluer"], ["Prêt associé", g.loan?.reference ?? "Aucun"], ["Déposée le", enDate(g.depositedAt)], ["Restituée le", enDate(g.returnedAt)]]} /></div>{g.receipts.map((r) => <Link key={r.id} href={`/recus/${r.id}`} className="lien mr-5 inline-block py-2">{r.type === "DEPOT_GARANTIE" ? "Reçu de dépôt" : "Reçu de restitution"}</Link>)}</article>)}</div>
    </>
  );
}
