import Link from "next/link";
import { notFound } from "next/navigation";
import { DocumentsEquipe } from "@/components/documents-equipe";
import { Donnees, EnTete } from "@/components/ui/page";
import { Statut } from "@/components/ui/statut";
import { db } from "@/lib/db";
import { enDate, enDateCourte, fcfa, pourcent, telephone } from "@/lib/format";
import { exiger } from "@/modules/auth/session";
import { categorieDe } from "@/modules/fidelite/calcul";
import { fideliteDe } from "@/modules/fidelite/fidelite";
import { pretsDe, statutAffiche } from "@/modules/prets/lecture";

export const metadata = { title: "Fiche emprunteur" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await exiger("dossiers.consulter");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [b, prets] = await Promise.all([
    db.borrower.findUnique({ where: { id }, include: { user: true, documents: { orderBy: { createdAt: "desc" }, include: { file: { select: { mimeType: true } } } }, guarantees: true, complaints: true, applications: { where: { status: { not: "BROUILLON" } }, orderBy: { createdAt: "desc" } }, referralUses: { include: { referrer: { include: { user: true } } } } } }),
    pretsDe(id),
  ]);
  if (!b) notFound();
  const fidelite = await fideliteDe(db, id);
  const liste = (titre: string, vide: string, lignes: { id: string; t: string; d: string; s: string; h?: string }[]) => (
    <section className="carte"><h2 className="text-xl">{titre}</h2>{lignes.length === 0 ? <p className="mt-2 text-sourdine">{vide}</p> : <ul className="mt-2 divide-y divide-trait">{lignes.map((l) => <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div>{l.h ? <Link href={l.h} className="lien">{l.t}</Link> : <p className="font-bold">{l.t}</p>}<p className="text-sm text-sourdine">{l.d}</p></div><Statut code={l.s} /></li>)}</ul>}</section>
  );
  return (
    <>
      <EnTete titre={`${b.user.firstName} ${b.user.lastName}`} intro={`${b.reference}, client depuis le ${enDate(b.createdAt)}`} retour={["/admin/emprunteurs", "Emprunteurs"]} action={<Statut code={b.user.status} />} />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.4fr]">
        <section className="carte"><h2 className="text-xl">Identité et activité</h2><div className="mt-2"><Donnees lignes={[["Téléphone", telephone(b.user.phone)], ["E-mail", b.user.email ?? "Non renseigné"], ["Adresse", `${b.user.city}, ${b.user.district}`], ["Profession", b.profession ?? "Non renseignée"], ["Revenu mensuel déclaré", b.monthlyIncome ? fcfa(b.monthlyIncome) : "Non renseigné"], ["Score de fiabilité", fidelite.score ? `${fidelite.score.total} / 100, ${categorieDe(fidelite.score.total).toLowerCase()}` : "Nouveau client, sans score"], ["Client fidèle", fidelite.fidele ? "Oui" : "Non"], ["Réduction", fidelite.tauxRemise.gt(0) ? `${pourcent(fidelite.tauxRemise)} des intérêts (${fidelite.motifRemise})` : "Aucune"], ["Recommandé par", b.referralUses.map((r) => `${r.referrer.user.firstName} ${r.referrer.user.lastName}`).join(", ") || "Personne"]]} /></div></section>
        <div className="space-y-6">
          {liste("Prêts", "Aucun prêt.", prets.map((p) => ({ id: p.id, t: `${p.objet ?? "Prêt"}, ${fcfa(p.capital)}`, d: `${p.reference}, reste ${fcfa(p.totalRestant)}`, s: statutAffiche(p), h: `/admin/prets/${p.id}` })))}
          {liste("Demandes", "Aucune demande.", b.applications.map((a) => ({ id: a.id, t: `${a.purpose ?? "Demande"}, ${a.requestedAmount ? fcfa(a.requestedAmount) : "montant non précisé"}`, d: `${a.reference}, ${enDateCourte(a.submittedAt)}`, s: a.status, h: `/admin/demandes/${a.id}` })))}
          <section className="carte"><h2 className="text-xl">Documents</h2><DocumentsEquipe documents={b.documents} modifiable={false} /></section>
          {liste("Garanties", "Aucune garantie.", b.guarantees.map((g) => ({ id: g.id, t: g.description, d: `${g.reference}, estimée à ${g.estimatedValue ? fcfa(g.estimatedValue) : "évaluer"}`, s: g.status, h: `/admin/garanties/${g.id}` })))}
          {liste("Réclamations", "Aucune réclamation.", b.complaints.map((c) => ({ id: c.id, t: c.description, d: `${c.reference}, ${enDateCourte(c.createdAt)}`, s: c.status, h: `/admin/reclamations/${c.id}` })))}
        </div>
      </div>
    </>
  );
}
