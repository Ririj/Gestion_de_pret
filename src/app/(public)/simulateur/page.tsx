import { Simulateur } from "@/components/simulateur";
import { reglesSimulateur } from "@/modules/prets/regles";

export const metadata = { title: "Simuler un prêt" };

export default async function Page() {
  const regles = await reglesSimulateur();
  return (
    <div className="conteneur py-10 lg:py-16">
      <h1 className="text-3xl sm:text-4xl">Estimez votre prêt</h1>
      <p className="mt-3 mb-8 max-w-2xl text-lg">Déplacez les curseurs. Le coût total et les dates de remboursement se mettent à jour.</p>
      {regles ? <Simulateur regles={regles} aujourdHui={new Date().toISOString()} suite="/inscription" detail /> : <p className="carte">Le simulateur est momentanément indisponible.</p>}
    </div>
  );
}
