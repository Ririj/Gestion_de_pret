import { MesDocuments } from "@/components/documents";
import { EnTete } from "@/components/ui/page";
import { db } from "@/lib/db";
import { clientCourant } from "@/modules/auth/client";
import { derniersDocuments } from "@/modules/demandes/etude";

export const metadata = { title: "Mes documents" };

export default async function Page() {
  const { borrower } = await clientCourant();
  return (
    <div className="max-w-2xl">
      <EnTete titre="Mes documents" intro="Ils sont chiffrés. Seules les personnes chargées de votre dossier peuvent les consulter." />
      <MesDocuments documents={await derniersDocuments(db, borrower.id)} types={["CNI_RECTO", "CNI_VERSO"]} facultatifs={["PHOTO_PROFIL", "JUSTIFICATIF_DOMICILE", "DOCUMENT_PROFESSIONNEL"]} />
    </div>
  );
}
