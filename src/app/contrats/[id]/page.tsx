import { notFound } from "next/navigation";
import { Logo } from "@/components/marque/logo";
import { Papier } from "@/components/papier";
import { Donnees } from "@/components/ui/page";
import { exigerCompte } from "@/modules/auth/session";
import { documentLegal } from "@/modules/documents/legal";

export const metadata = { title: "Document du prêt", robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const x = await documentLegal(await exigerCompte(), id);
  if (!x) notFound();
  const d = x.texte;
  return (
    <Papier pdf={`/contrats/${id}/pdf`}>
      <Logo />
      <h1 className="mt-8 text-3xl">{d.titre}</h1><p className="mt-1 text-sourdine">{d.reference}, établi le {d.date}</p>
      <div className="mt-7 grid gap-6 sm:grid-cols-2">{([["Le prêteur", d.preteur], ["L'emprunteur", d.emprunteur]] as const).map(([t, l]) => <section key={t}><h2 className="text-lg">{t}</h2>{l.map((y) => <p key={y}>{y}</p>)}</section>)}</div>
      <section className="mt-7"><h2 className="mb-1 text-lg">Conditions</h2><Donnees lignes={d.donnees} /></section>
      <section className="mt-7"><h2 className="mb-2 text-lg">Échéancier</h2><table className="w-full text-left text-sm sm:text-base"><thead><tr className="border-b border-trait"><th className="py-2 pr-2">Échéance</th><th className="pr-2 text-right max-sm:hidden">Capital</th><th className="pr-2 text-right max-sm:hidden">Intérêts</th><th className="text-right">À payer</th></tr></thead><tbody>{d.echeances.map((e) => <tr key={e.terme} className="border-b border-trait"><td className="py-2 pr-2">{e.terme}</td><td className="montant pr-2 text-right max-sm:hidden">{e.capital}</td><td className="montant pr-2 text-right max-sm:hidden">{e.interet}</td><td className="montant text-right font-bold">{e.total}</td></tr>)}</tbody></table></section>
      {d.articles.map((a, i) => <section key={a.titre} className="mt-6"><h2 className="text-lg">{i + 1}. {a.titre}</h2><p className="mt-1">{a.texte}</p></section>)}
      <footer className="mt-9 border-t border-trait pt-5 text-sm"><p className="font-bold">{x.etat}</p><p className="mt-1 break-all text-sourdine">Empreinte du texte : {x.empreinte}</p>{!x.intact && <p className="mt-2 font-bold text-alerte">Attention : ce texte ne correspond plus à son empreinte.</p>}</footer>
    </Papier>
  );
}
