import Link from "next/link";
import { EnTete } from "@/components/ui/page";
import { Statut } from "@/components/ui/statut";
import { db } from "@/lib/db";
import { enDate, fcfa } from "@/lib/format";
import { clientCourant } from "@/modules/auth/client";
import { commencerDemande } from "@/modules/demandes/actions";
import { ETAPES } from "@/modules/demandes/etapes";
import { reglesActives } from "@/modules/prets/regles";

export const metadata = { title: "Faire une demande" };

export default async function Page() {
  const { borrower } = await clientCourant();
  const [demandes, { tranches }] = await Promise.all([db.loanApplication.findMany({ where: { borrowerId: borrower.id }, orderBy: { createdAt: "desc" } }), reglesActives()]);
  const enCours = demandes.find((d) => !["REFUSE", "DECAISSE", "ANNULE"].includes(d.status));
  const brouillon = enCours?.status === "BROUILLON";
  return (
    <>
      <EnTete titre="Faire une demande de prêt" intro="Dix courtes étapes. Vos réponses sont enregistrées au fur et à mesure. Une personne étudie ensuite votre dossier." />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="carte">
          <h2 className="text-xl">{brouillon ? "Votre brouillon vous attend" : enCours ? "Une demande est déjà en cours" : "À préparer"}</h2>
          {brouillon ? <p className="mt-3">Reprenez à l&apos;étape {Math.min(enCours.currentStep, 10)} : {ETAPES[Math.min(enCours.currentStep, 10) - 1]!.toLowerCase()}.</p>
            : enCours ? <p className="mt-3">Vous pourrez en faire une nouvelle lorsqu&apos;elle sera terminée.</p>
              : <ul className="mt-4 list-disc space-y-2 pl-5 marker:text-emeraude"><li>Votre carte nationale d&apos;identité, recto et verso</li><li>Le montant de vos revenus et de vos dépenses du mois</li>{tranches.map((t) => (t.requiresReferral || t.requiresGuarantee) && <li key={t.id}>{t.maxAmount ? `Jusqu'à ${fcfa(t.maxAmount)}` : `À partir de ${fcfa(t.minAmount)}`} de dette totale : {[t.requiresReferral && "le code de votre recommandeur", t.requiresGuarantee && "une garantie", t.requiresDebtAcknowledgment && "une reconnaissance de dette"].filter(Boolean).join(", ")}</li>)}</ul>}
          {enCours && !brouillon ? <Link href={`/client/demandes/${enCours.id}`} className="btn-principal mt-6 w-full">Suivre ma demande</Link>
            : <form action={commencerDemande}><button type="submit" className="btn-principal mt-6 w-full">{brouillon ? "Reprendre ma demande" : "Commencer ma demande"}</button></form>}
          {!enCours && <Link href="/client/simuler" className="btn-secondaire mt-3 w-full">Simuler d&apos;abord mon prêt</Link>}
        </section>
        <section className="carte"><h2 className="text-xl">Les étapes</h2><ol className="mt-4 space-y-2">{ETAPES.map((x, i) => <li key={x} className="flex gap-3"><span className="montant w-7 font-extrabold text-emeraude-fonce">{i + 1}.</span>{x}</li>)}</ol></section>
      </div>
      {demandes.length > 0 && <section className="mt-8"><h2 className="mb-3 text-xl">Mes demandes</h2><ul className="carte divide-y divide-trait py-1! sm:py-2!">{demandes.map((d) => <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><Link href={d.status === "BROUILLON" ? `/client/demande/etape/${Math.min(d.currentStep, 10)}` : `/client/demandes/${d.id}`} className="lien">{d.purpose ?? "Demande"}, <span className="montant">{d.requestedAmount ? fcfa(d.requestedAmount) : "à compléter"}</span></Link><p className="text-sm text-sourdine">{d.reference}, {enDate(d.submittedAt ?? d.createdAt)}</p></div><Statut code={d.status} /></li>)}</ul></section>}
    </>
  );
}
