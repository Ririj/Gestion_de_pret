"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { calculerEcheancier, type ModeRemboursement } from "@/finance";
import { enDateCourte, fcfa, pourcent } from "@/lib/format";
import type { ReglesSimulateur } from "@/modules/prets/regles";

const MODES: Record<ModeRemboursement, string> = { MENSUALITES: "Chaque mois", IN_FINE: "En une fois, à la fin" };
const part = (v: number, min: number, max: number) => ({ "--part": `${max === min ? 100 : ((v - min) / (max - min)) * 100}%` }) as CSSProperties;

/** Affiche uniquement : tous les calculs viennent du moteur `@/finance`, commun aux contrats. */
export function Simulateur({ regles: r, aujourdHui, suite, detail = false }: { regles: ReglesSimulateur; aujourdHui: string; suite: string; detail?: boolean }) {
  const [montant, setMontant] = useState(Math.min(Math.max(100000, r.montantMin), r.montantMax));
  const [duree, setDuree] = useState(Math.min(Math.max(3, r.dureeMin), r.dureeMax));
  const [mode, setMode] = useState<ModeRemboursement>(r.modesRemboursement[0] ?? "MENSUALITES");
  const e = useMemo(
    () => calculerEcheancier({ capital: montant, taux: r.taux, modeInteret: r.modeInteret, modeRemboursement: mode, dureeMois: duree, dateDepart: new Date(aujourdHui), tauxRemise: r.tauxRemise }),
    [montant, duree, mode, r, aujourdHui],
  );
  // Une simulation est comptée une fois par visite, quand la personne change une valeur.
  const depart = useRef(`${montant}-${duree}-${mode}`), choix = `${montant}-${duree}-${mode}`;
  useEffect(() => {
    if (depart.current === "" || choix === depart.current) return;
    const t = setTimeout(() => { depart.current = ""; void fetch("/api/usage/simulation", { method: "POST" }).catch(() => {}); }, 1000);
    return () => clearTimeout(t);
  }, [choix]);
  const premiere = e.echeances[0]!;
  const lignes = [
    ["Capital", fcfa(e.capital)],
    [`Intérêts estimés (${pourcent(r.taux)}${r.modeInteret === "FORFAITAIRE" ? " pour toute la durée" : " par mois"})`, fcfa(e.interetsAvantRemise)],
    ...(e.remise.gt(0) ? [[`Réduction client fidèle (${pourcent(r.tauxRemise)})`, `− ${fcfa(e.remise)}`]] as const : []),
    ["Total estimé", fcfa(e.total)],
    ["Équivalent en taux annuel", pourcent(e.tauxAnnuel)],
  ] as const;

  return (
    <div className={detail ? "grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]" : ""}>
      <section aria-label="Simulateur de prêt" className="carte self-start">
        <label htmlFor="montant" className="flex flex-wrap items-baseline justify-between gap-x-4 font-bold">
          Montant souhaité
          <output htmlFor="montant" className="montant text-2xl font-extrabold text-foret">{fcfa(montant)}</output>
        </label>
        <input id="montant" type="range" min={r.montantMin} max={r.montantMax} step={5000} value={montant} aria-valuetext={fcfa(montant)} style={part(montant, r.montantMin, r.montantMax)} onChange={(x) => setMontant(Number(x.target.value))} />
        <div className="flex justify-between text-sm text-sourdine"><span>{fcfa(r.montantMin)}</span><span>{fcfa(r.montantMax)}</span></div>

        <label htmlFor="duree" className="mt-5 flex flex-wrap items-baseline justify-between gap-x-4 font-bold">
          Durée
          <output htmlFor="duree" className="montant text-2xl font-extrabold text-foret">{duree} mois</output>
        </label>
        <input id="duree" type="range" min={r.dureeMin} max={r.dureeMax} value={duree} aria-valuetext={`${duree} mois`} style={part(duree, r.dureeMin, r.dureeMax)} onChange={(x) => setDuree(Number(x.target.value))} />

        {r.modesRemboursement.length > 1 ? (
          <fieldset className="mt-4">
            <legend className="mb-2 font-bold">Remboursement</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {r.modesRemboursement.map((x) => (
                <label key={x} className="flex min-h-12 items-center gap-3 rounded-lg border border-trait px-4 has-checked:border-emeraude has-checked:bg-menthe">
                  <input type="radio" name="mode" checked={mode === x} onChange={() => setMode(x)} className="size-5 accent-emeraude" /> {MODES[x]}
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <p className="mt-3 flex justify-between gap-4"><span className="font-bold">Remboursement</span><span>{MODES[mode]}</span></p>
        )}

        <div className="mt-5 rounded-lg bg-menthe p-4" aria-live="polite">
          <p className="text-sm text-sourdine">{e.echeances.length > 1 ? "Vous rembourseriez environ, chaque mois" : "Vous rembourseriez, en une fois"}</p>
          <p className="montant text-3xl font-extrabold text-foret">{fcfa(premiere.total)}</p>
          <dl className="mt-3 space-y-1">
            {lignes.map(([k, v], i) => <div key={i} className={`flex justify-between gap-4 ${i === 2 ? "font-bold text-foret" : ""}`}><dt>{k}</dt><dd className="montant">{v}</dd></div>)}
          </dl>
        </div>
        <Link href={suite} className="btn-principal mt-5 w-full">Continuer et faire ma demande <ArrowRight className="size-5 shrink-0" aria-hidden /></Link>
        <p className="mt-3 text-sm text-sourdine">Estimation indicative. Chaque demande est étudiée avant une décision.</p>
      </section>

      {detail && (
        <section className="carte self-start" aria-labelledby="titre-echeancier">
          <h2 id="titre-echeancier" className="text-xl">Échéancier prévisionnel</h2>
          <p className="mt-1 text-sourdine">Si vous receviez l'argent aujourd'hui.</p>
          <ol className="mt-4 divide-y divide-trait">
            {e.echeances.map((x) => (
              <li key={x.numero} className="flex items-center justify-between gap-4 py-3">
                <div><p className="font-bold">{enDateCourte(x.date)}</p><p className="text-sm text-sourdine">Capital {fcfa(x.capital)}, intérêts {fcfa(x.interet)}</p></div>
                <div className="text-right"><p className="montant font-extrabold text-foret">{fcfa(x.total)}</p><p className="montant text-sm text-sourdine">Reste {fcfa(x.capitalRestant)}</p></div>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
