import { Simulateur } from "@/components/simulateur";
import { EnTete } from "@/components/ui/page";
import { clientCourant } from "@/modules/auth/client";
import { db } from "@/lib/db";
import { fideliteDe } from "@/modules/fidelite/fidelite";
import { reglesSimulateur } from "@/modules/prets/regles";

export const metadata = { title: "Simuler mon prêt" };

export default async function Page() {
  const { borrower } = await clientCourant();
  const regles = await reglesSimulateur((await fideliteDe(db, borrower.id)).tauxRemise.toString());
  return <><EnTete titre="Simuler mon prêt" intro="Déplacez les curseurs pour voir le coût total et les dates de remboursement." />{regles ? <Simulateur regles={regles} aujourdHui={new Date().toISOString()} suite="/client/demande" detail /> : <p className="carte">Le simulateur est momentanément indisponible.</p>}</>;
}
