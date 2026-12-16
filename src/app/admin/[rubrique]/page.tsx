import Link from "next/link";
import { notFound } from "next/navigation";
import { EnTete, Vide } from "@/components/ui/page";
import { propre } from "@/lib/texte";
import { PAR_PAGE, RUBRIQUES } from "@/modules/admin/rubriques";
import { exiger } from "@/modules/auth/session";

type Props = { params: Promise<{ rubrique: string }>; searchParams: Promise<{ q?: string; page?: string; filtre?: string }> };
const trouver = (slug: string) => (Object.hasOwn(RUBRIQUES, slug) ? RUBRIQUES[slug] : undefined);

export async function generateMetadata({ params }: Props) {
  return { title: trouver((await params).rubrique)?.titre ?? "Administration" };
}

export default async function Page({ params, searchParams }: Props) {
  const s = await exiger("dossiers.consulter");
  const { rubrique } = await params;
  const r = trouver(rubrique);
  if (!r) notFound();
  if (r.permission) await exiger(r.permission);
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? propre(sp.q).trim().slice(0, 80) : "";
  const page = Math.min(10_000, Math.max(1, Math.floor(Number(sp.page)) || 1));
  const filtre = r.filtres && typeof sp.filtre === "string" && Object.hasOwn(r.filtres, sp.filtre) ? sp.filtre : "";
  const [{ total, lignes }, resume] = await Promise.all([r.charger(q, { take: PAR_PAGE, skip: (page - 1) * PAR_PAGE }, { filtre, moi: s.user.id }), r.resume?.()]);
  const pages = Math.max(1, Math.ceil(total / PAR_PAGE));
  const lien = (n: number) => `/admin/${rubrique}?${new URLSearchParams({ ...(q && { q }), ...(filtre && { filtre }), page: String(n) })}`;
  return (
    <>
      <EnTete titre={r.titre} intro={r.intro} action={<div className="flex items-center gap-4"><p className="montant font-bold text-sourdine">{total} au total</p>{r.action && <Link href={r.action[0]} className="btn-principal">{r.action[1]}</Link>}</div>} />
      {resume && <dl className="mb-6 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-trait py-4 md:grid-cols-5">{resume.map(([k, v]) => <div key={k} className="flex flex-col-reverse justify-end"><dt className="text-sm text-sourdine">{k}</dt><dd className="montant text-2xl font-extrabold text-foret">{v}</dd></div>)}</dl>}
      {r.filtres && <nav aria-label="Filtres" className="mb-5 flex flex-wrap gap-2">{Object.entries(r.filtres).map(([k, t]) => <Link key={k} href={`/admin/${rubrique}${k ? `?filtre=${k}` : ""}`} aria-current={filtre === k ? "page" : undefined} className={`flex min-h-11 items-center rounded-lg border px-4 font-bold ${filtre === k ? "border-foret bg-foret text-white" : "border-trait bg-white text-foret hover:bg-menthe"}`}>{t}</Link>)}</nav>}
      {r.recherche && <form role="search" className="mb-5 flex max-w-xl gap-3">{filtre && <input type="hidden" name="filtre" value={filtre} />}<label className="grow"><span className="sr-only">{r.recherche}</span><input type="search" name="q" defaultValue={q} placeholder={r.recherche} className="champ" /></label><button type="submit" className="btn-secondaire">Rechercher</button></form>}
      {lignes.length === 0 ? <Vide titre={q ? "Aucun résultat" : r.vide}>{q && <p>Vérifiez l'orthographe ou essayez une partie du nom.</p>}</Vide> : (
        <div tabIndex={0} role="region" aria-label={`Tableau : ${r.titre}`} className="overflow-x-auto rounded-xl border border-trait bg-white">
          <table className="w-full border-collapse text-left max-md:block">
            <thead className="max-md:sr-only"><tr className="bg-brume">{r.colonnes.map((c) => <th key={c} scope="col" className="px-4 py-3 text-sm font-bold whitespace-nowrap text-foret">{c}</th>)}</tr></thead>
            <tbody className="max-md:block">{lignes.map((l) => (
              <tr key={l.id} className="border-t border-trait max-md:block max-md:px-4 max-md:py-3 md:hover:bg-ivoire">{l.cellules.map((c, i) => (
                <td key={i} className="px-4 py-3 align-middle max-md:flex max-md:items-baseline max-md:justify-between max-md:gap-6 max-md:px-0 max-md:py-1.5 max-md:text-right"><span className="shrink-0 text-left text-sm text-sourdine md:hidden" aria-hidden>{r.colonnes[i]}</span><span>{c}</span></td>
              ))}</tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {pages > 1 && <nav aria-label="Pages" className="mt-5 flex items-center justify-between gap-4">{page > 1 ? <Link href={lien(page - 1)} className="btn-secondaire">Page précédente</Link> : <span />}<p>Page {page} sur {pages}</p>{page < pages ? <Link href={lien(page + 1)} className="btn-secondaire">Page suivante</Link> : <span />}</nav>}
    </>
  );
}
