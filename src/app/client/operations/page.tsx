import Link from "next/link";
import { EnTete, Vide } from "@/components/ui/page";
import { enDateCourte, fcfa } from "@/lib/format";
import { clientCourant } from "@/modules/auth/client";
import { operationsDe, TYPES_OPERATION } from "@/modules/prets/operations";

export const metadata = { title: "Mes opérations" };
const enJour = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? new Date(v) : undefined);

export default async function Page({ searchParams }: { searchParams: Promise<{ type?: string; du?: string; au?: string }> }) {
  const { borrower } = await clientCourant();
  const f = await searchParams;
  const type = f.type && f.type in TYPES_OPERATION ? f.type : undefined;
  const lignes = await operationsDe(borrower.id, { type, du: enJour(f.du), au: enJour(f.au) });
  return (
    <>
      <EnTete titre="Mes opérations" intro="Tout ce qui a été enregistré sur vos prêts, du plus récent au plus ancien." />
      <form className="carte mb-6 grid items-end gap-4 sm:grid-cols-[1.3fr_1fr_1fr_auto]">
        <label className="font-bold">Type<select name="type" defaultValue={type ?? ""} className="champ mt-1.5 font-normal"><option value="">Toutes les opérations</option>{Object.entries(TYPES_OPERATION).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="font-bold">Du<input type="date" name="du" defaultValue={f.du} className="champ mt-1.5 font-normal" /></label>
        <label className="font-bold">Au<input type="date" name="au" defaultValue={f.au} className="champ mt-1.5 font-normal" /></label>
        <button type="submit" className="btn-secondaire">Filtrer</button>
      </form>
      {lignes.length === 0 ? <Vide titre="Aucune opération"><p>Rien ne correspond à cette recherche.</p></Vide> : <ul className="carte divide-y divide-trait py-1! sm:py-2!">{lignes.map((l) => <li key={l.id} className="flex items-center justify-between gap-4 py-4"><div><p className="font-bold">{l.libelle}</p><p className="text-sm text-sourdine">{enDateCourte(l.date)}, {l.reference}{l.recu && <>. <Link href={`/recus/${l.recu}`} className="lien">Reçu</Link></>}</p></div>{l.montant && <p className={`montant font-extrabold ${l.entrant ? "text-emeraude-fonce" : ""}`}>{l.entrant === true ? "+ " : l.entrant === false ? "− " : ""}{fcfa(l.montant)}</p>}</li>)}</ul>}
    </>
  );
}
