import Link from "next/link";
import { Donnees, EnTete, Vide } from "@/components/ui/page";
import { Statut } from "@/components/ui/statut";
import { enDate, fcfa, pourcent } from "@/lib/format";
import { clientCourant } from "@/modules/auth/client";
import { pretsDe, statutAffiche } from "@/modules/prets/lecture";

export const metadata = { title: "Mes prêts" };

export default async function Page() {
  const prets = await pretsDe((await clientCourant()).borrower.id);
  return (
    <>
      <EnTete titre="Mes prêts" />
      {prets.length === 0 && <Vide titre="Vous n'avez pas encore de prêt"><p>Vos prêts, en cours et terminés, apparaîtront ici.</p></Vide>}
      <div className="grid gap-5 lg:grid-cols-2">
        {prets.map((p) => (
          <article key={p.id} className="carte flex flex-col">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl">{p.objet ?? "Prêt"}</h2><p className="text-sm text-sourdine">{p.reference}</p></div><Statut code={statutAffiche(p)} /></div>
            <p className="mt-4 text-sourdine">{p.statut === "SOLDE" ? `Soldé le ${enDate(p.soldeLe)}` : "Total restant à payer"}</p>
            <p className="montant text-3xl font-extrabold text-foret">{fcfa(p.totalRestant)}</p>
            <div className="mt-3 mb-5"><Donnees lignes={[["Capital initial", fcfa(p.capital)], ["Intérêts du contrat", `${fcfa(p.interets)}${p.conditions ? ` (${pourcent(p.conditions.interestRate)})` : ""}`], ["Reçu le", enDate(p.decaisseLe)], ["Prochaine échéance", p.prochaine ? enDate(p.prochaine.date) : "Aucune"]]} /></div>
            <Link href={`/client/prets/${p.id}`} className="btn-secondaire mt-auto w-full">Voir le détail<span className="sr-only"> du prêt {p.reference}</span></Link>
          </article>
        ))}
      </div>
    </>
  );
}
