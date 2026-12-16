"use client";
import { useState } from "react";
import { fcfa } from "@/lib/format";
import { echelle } from "@/modules/rapports/echelle";

type Serie = { nom: string; couleur: string; valeurs: number[] };
const court = new Intl.NumberFormat("fr-FR", { notation: "compact", maximumFractionDigits: 1 });

/** Colonnes par période. Survoler, toucher ou parcourir au clavier montre les montants ; le tableau les donne tous. */
export function Colonnes({ nom, libelles, series }: { nom: string; libelles: string[]; series: Serie[] }) {
  const [actif, setActif] = useState<number | null>(null);
  const { max, pas } = echelle(Math.max(0, ...series.flatMap((s) => s.valeurs))), lignes = Array.from({ length: Math.round(max / pas) + 1 }, (_, i) => i * pas), tous = Math.ceil(libelles.length / 6);
  if (series.every((s) => s.valeurs.every((v) => v === 0))) return <p className="mt-3 text-sourdine">Aucun mouvement sur cette période.</p>;
  return (
    <figure className="mt-3">
      {series.length > 1 && <ul className="flex flex-wrap gap-x-5 gap-y-1">{series.map((s) => <li key={s.nom} className="flex items-center gap-2 text-sm"><span className="size-3 rounded-sm" style={{ background: s.couleur }} aria-hidden />{s.nom}</li>)}</ul>}
      <p className="mt-2 min-h-12 text-sm" aria-live="polite">{actif === null ? <span className="text-sourdine">Touchez une colonne pour voir les montants.</span> : <><strong>{libelles[actif]}</strong><br />{series.map((s) => `${s.nom} : ${fcfa(s.valeurs[actif] ?? 0)}`).join(". ")}</>}</p>
      <div className="mt-2 flex gap-2">
        <div className="relative h-52 w-12 shrink-0 text-right text-xs text-sourdine" aria-hidden>{lignes.map((v) => <span key={v} className="montant absolute right-0 translate-y-1/2" style={{ bottom: `${(v / max) * 100}%` }}>{court.format(v)}</span>)}</div>
        <div className="min-w-0 grow">
          <div className="relative h-52">
            {lignes.map((v) => <span key={v} className={`absolute inset-x-0 border-t ${v ? "border-trait" : "border-sourdine"}`} style={{ bottom: `${(v / max) * 100}%` }} aria-hidden />)}
            <div role="group" aria-label={nom} className="absolute inset-0 flex" onMouseLeave={() => setActif(null)}>{libelles.map((t, i) => (
              <button key={t + i} type="button" onMouseEnter={() => setActif(i)} onFocus={() => setActif(i)} onClick={() => setActif(i)} aria-label={`${t}. ${series.map((s) => `${s.nom} : ${fcfa(s.valeurs[i] ?? 0)}`).join(". ")}`} className={`flex h-full min-w-0 flex-1 items-end justify-center gap-0.5 px-px ${actif === i ? "bg-menthe" : ""}`}>
                {series.map((s) => <span key={s.nom} className="block w-full max-w-5 rounded-t" style={{ height: `${((s.valeurs[i] ?? 0) / max) * 100}%`, background: s.couleur }} />)}
              </button>))}</div>
          </div>
          <div className="mt-1.5 flex h-5 text-xs text-sourdine" aria-hidden>{libelles.map((t, i) => <span key={t + i} className="relative flex-1">{i % tous === 0 && <span className={`absolute left-1/2 -translate-x-1/2 whitespace-nowrap ${i % (2 * tous) ? "max-sm:hidden" : ""}`}>{t}</span>}</span>)}</div>
        </div>
      </div>
      <details className="mt-3"><summary className="lien min-h-11 content-center">Voir les chiffres</summary><div tabIndex={0} role="region" aria-label={`Chiffres : ${series.map((s) => s.nom.toLowerCase()).join(", ")}`} className="max-h-80 overflow-auto"><table className="w-full text-sm"><thead><tr className="border-b border-trait"><th scope="col" className="py-2 text-left">Période</th>{series.map((s) => <th key={s.nom} scope="col" className="py-2 pl-3 text-right">{s.nom}</th>)}</tr></thead><tbody>{libelles.map((t, i) => <tr key={t + i} className="border-b border-trait"><th scope="row" className="py-2 text-left font-normal">{t}</th>{series.map((s) => <td key={s.nom} className="montant py-2 pl-3 text-right">{fcfa(s.valeurs[i] ?? 0)}</td>)}</tr>)}</tbody></table></div></details>
    </figure>
  );
}

/** Comparaison de quelques quantités : chaque barre porte sa valeur. */
export function Barres({ lignes }: { lignes: readonly (readonly [string, number])[] }) {
  const max = Math.max(1, ...lignes.map(([, n]) => n));
  return <dl className="mt-3 space-y-3">{lignes.map(([t, n]) => <div key={t} className="flex flex-wrap justify-between gap-x-4"><dt>{t}</dt><dd className="montant font-bold">{n}</dd><dd className="mt-1 h-2.5 basis-full" aria-hidden><div className="h-full rounded-r bg-emeraude" style={{ width: `${(n / max) * 100}%` }} /></dd></div>)}</dl>;
}
