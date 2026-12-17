import Link from "next/link";
import { Bandeau } from "@/components/ui/bandeau";
import { EnTete } from "@/components/ui/page";
import { enDate, fcfa } from "@/lib/format";
import { clientCourant } from "@/modules/auth/client";
import { lireParametres } from "@/modules/parametres/parametres";
import { reglesActives } from "@/modules/prets/regles";
import { parrainageDe } from "@/modules/parrainage/parrainage";
import { FormulaireRecommandation } from "./formulaire";

export const metadata = { title: "Ma recommandation" };

export default async function Page() {
  const { user, borrower } = await clientCourant();
  const [p, { tranches }, parametres] = await Promise.all([parrainageDe(borrower.id), reglesActives(), lireParametres()]);
  const rabais = parametres["parrainage.remise_pourcent"], plafond = tranches.filter((t) => t.requiresReferral && !t.requiresGuarantee).at(-1)?.maxAmount;
  return (
    <div className="max-w-lg">
      <EnTete titre="Tu viens de la part de qui ?" intro="Demandez à la personne qui vous recommande de créer un code dans son espace. Il confirme qu'elle vous connaît, sans garantir l'accord d'un prêt." />
      {p ? <Bandeau ton="succes">Recommandation confirmée par {p.referrer.user.firstName} {p.referrer.user.lastName}, le {enDate(p.usedAt)}.</Bandeau>
        : !user.emailVerifiedAt ? <div className="space-y-5"><Bandeau>Confirmez d'abord votre adresse e-mail.</Bandeau><Link href="/client/verification" className="btn-principal w-full">Confirmer mon adresse</Link></div>
          : <FormulaireRecommandation />}
      <section className="carte mt-6"><h2 className="text-lg">À quoi sert la recommandation ?</h2><ul className="mt-3 list-disc space-y-2 pl-5 marker:text-emeraude">{plafond && <li>Jusqu&apos;à {fcfa(plafond)} de dette totale, aucune garantie ne vous est demandée.</li>}{rabais > 0 && <li>Vos intérêts baissent de {rabais} %.</li>}<li>Sans recommandation, un prêt reste possible avec une garantie acceptée.</li>{plafond && <li>Au-delà de {fcfa(plafond)}, une garantie est toujours nécessaire.</li>}</ul></section>
      <p className="mt-6 text-sourdine">Cette personne ne verra ni vos demandes, ni vos dettes, ni vos documents.</p>
    </div>
  );
}
