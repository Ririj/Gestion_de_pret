import { CartePublication } from "@/components/publication";
import { EnTete, Vide } from "@/components/ui/page";
import { Vue } from "@/components/vues";
import { clientCourant } from "@/modules/auth/client";
import { publicationsPour } from "@/modules/contenus/publications";

export const metadata = { title: "Actualités et opportunités" };

export default async function Page() {
  const liste = await publicationsPour((await clientCourant()).borrower.id);
  return (
    <div className="max-w-2xl">
      <EnTete titre="Actualités et opportunités" />
      {liste.length === 0 && <Vide titre="Aucune actualité pour l'instant" />}
      <div className="space-y-5">{liste.map((p) => <Vue key={p.id} id={p.id}><CartePublication p={p} /></Vue>)}</div>
    </div>
  );
}
