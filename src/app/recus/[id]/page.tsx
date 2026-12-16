import { notFound } from "next/navigation";
import { Logo } from "@/components/marque/logo";
import { Papier } from "@/components/papier";
import { Bandeau } from "@/components/ui/bandeau";
import { Donnees } from "@/components/ui/page";
import { enDateHeure } from "@/lib/format";
import { exigerCompte } from "@/modules/auth/session";
import { recuPour } from "@/modules/documents/recu";

export const metadata = { title: "Reçu", robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await recuPour(await exigerCompte(), id);
  if (!r) notFound();
  return (
    <Papier pdf={`/recus/${id}/pdf`}>
      <Logo />
      {r.annule && <div className="mt-6"><Bandeau ton="erreur">{r.annule}</Bandeau></div>}
      <h1 className="mt-8 text-3xl">{r.titre}</h1><p className="mt-1 text-sourdine">{r.reference}, établi le {enDateHeure(r.creeLe)} (UTC)</p>
      {r.montant && <p className="mt-6 rounded-lg bg-menthe p-5"><span className="montant block text-3xl font-extrabold text-foret">{r.montant.chiffres}</span>{r.montant.lettres}</p>}
      <div className="mt-6"><Donnees lignes={r.lignes} /></div>
      {r.note && <p className="mt-5">{r.note}</p>}
      <footer className="mt-9 border-t border-trait pt-5 text-sm text-sourdine">{r.pied}</footer>
    </Papier>
  );
}
