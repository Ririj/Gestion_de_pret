import { MesDocuments } from "@/components/documents";
import { EnTete } from "@/components/ui/page";
import { db } from "@/lib/db";
import { clientCourant } from "@/modules/auth/client";
import { derniersDocuments, PIECES_FACULTATIVES, PIECES_OBLIGATOIRES } from "@/modules/demandes/etude";

export const metadata = { title: "Mes documents" };

export default async function Page() {
  const { borrower } = await clientCourant();
  return (
    <div className="max-w-2xl">
      <EnTete titre="Mes documents" intro="Ils sont chiffrés. Seules les personnes chargées de votre dossier peuvent les consulter." />
      <MesDocuments documents={await derniersDocuments(db, borrower.id)} types={PIECES_OBLIGATOIRES} facultatifs={PIECES_FACULTATIVES} />
    </div>
  );
}
