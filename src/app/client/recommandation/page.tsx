import Link from "next/link";
import { Bandeau } from "@/components/ui/bandeau";
import { EnTete } from "@/components/ui/page";
import { enDate } from "@/lib/format";
import { clientCourant } from "@/modules/auth/client";
import { parrainageDe } from "@/modules/parrainage/parrainage";
import { FormulaireRecommandation } from "./formulaire";

export const metadata = { title: "Ma recommandation" };

export default async function Page() {
  const { user, borrower } = await clientCourant();
  const p = await parrainageDe(borrower.id);
  return (
    <div className="max-w-lg">
      <EnTete titre="Tu viens de la part de qui ?" intro="Demandez à la personne qui vous recommande de créer un code dans son espace. Il confirme qu'elle vous connaît, sans garantir l'accord d'un prêt." />
      {p ? <Bandeau ton="succes">Recommandation confirmée par {p.referrer.user.firstName} {p.referrer.user.lastName}, le {enDate(p.usedAt)}.</Bandeau>
        : !user.emailVerifiedAt ? <div className="space-y-5"><Bandeau>Confirmez d'abord votre adresse e-mail.</Bandeau><Link href="/client/verification" className="btn-principal w-full">Confirmer mon adresse</Link></div>
          : <FormulaireRecommandation />}
      <p className="mt-6 text-sourdine">Cette personne ne verra ni vos demandes, ni vos dettes, ni vos documents.</p>
    </div>
  );
}
