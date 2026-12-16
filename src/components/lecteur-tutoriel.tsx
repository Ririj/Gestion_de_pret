"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowBigDown, ArrowBigUp, ArrowLeft, ArrowRight, CircleCheck } from "lucide-react";
import { noterProgression } from "@/modules/contenus/actions-tutoriels";

/** Position du repère en pourcentage de la capture. */
export type Capture = { fichier: string; largeur: number; hauteur: number; x: number; y: number; l: number; h: number };
type Props = { slug: string; etapes: string[]; captures: Capture[]; debut: number; suivre: boolean; essayer?: [string, string]; suivant?: [string, string]; liste: string };

/** Tutoriel pas à pas : toucher la zone entourée passe à l'étape suivante, comme dans l'application. */
export function LecteurTutoriel({ slug, etapes, captures, debut, suivre, essayer, suivant, liste }: Props) {
  const [n, setN] = useState(debut);
  const titre = useRef<HTMLParagraphElement>(null), premier = useRef(true);
  const fini = n >= etapes.length, c = captures[n];
  useEffect(() => {
    if (suivre) void noterProgression(slug, n).catch(() => {});
    if (premier.current) premier.current = false; else titre.current?.focus();
  }, [n, slug, suivre]);

  if (fini || !c) return (
    <section className="carte max-w-xl text-center"><CircleCheck className="mx-auto size-14 text-emeraude" aria-hidden /><p ref={titre} tabIndex={-1} role="status" className="mt-3 text-2xl font-bold text-foret outline-none">Vous avez terminé.</p>
      <div className="mt-6 flex flex-col gap-3">{essayer && <Link href={essayer[0]} className="btn-principal">{essayer[1]}</Link>}{suivant && <Link href={suivant[0]} className="btn-secondaire">Suivant : {suivant[1]}</Link>}<button type="button" onClick={() => setN(0)} className="btn-secondaire">Revoir depuis le début</button><Link href={liste} className="lien py-3">Tous les tutoriels</Link></div></section>
  );
  // La flèche se place du côté où il y a de la place.
  const dessus = c.y > 14, Fleche = dessus ? ArrowBigDown : ArrowBigUp, centre = Math.min(90, Math.max(10, c.x + c.l / 2));
  return (
    <section aria-label="Tutoriel" className="grid items-start gap-6 lg:grid-cols-[22rem_1fr] lg:gap-10">
      <div className="order-2 lg:order-1">
        <div className="relative overflow-hidden rounded-xl border-4 border-foret bg-white">
          <Image key={c.fichier} src={c.fichier} width={c.largeur} height={c.hauteur} alt={`Capture de l'application. ${etapes[n]}`} priority unoptimized className="h-auto w-full" />
          <button type="button" onClick={() => setN(n + 1)} aria-label="Zone à toucher : étape suivante" className="absolute min-h-6 min-w-6 rounded-lg border-4 border-or bg-or/10 outline-2 outline-foret" style={{ left: `${c.x}%`, top: `${c.y}%`, width: `${c.l}%`, height: `${c.h}%` }} />
          <Fleche className="repere pointer-events-none absolute size-14 fill-or text-foret" strokeWidth={1.5} style={{ left: `calc(${centre}% - 1.75rem)`, top: dessus ? `calc(${c.y}% - 3.6rem)` : `calc(${c.y + c.h}% + 0.1rem)` }} aria-hidden />
        </div>
      </div>
      <div className="order-1 lg:sticky lg:top-28 lg:order-2">
        <p className="font-bold text-emeraude-fonce">Étape {n + 1} sur {etapes.length}</p>
        <div className="mt-2 flex gap-1.5" aria-hidden>{etapes.map((_, i) => <span key={i} className={`h-2 flex-1 rounded-full ${i <= n ? "bg-emeraude" : "bg-trait"}`} />)}</div>
        <p ref={titre} tabIndex={-1} className="mt-4 flex gap-4 text-xl leading-snug font-semibold outline-none"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-foret font-extrabold text-white" aria-hidden>{n + 1}</span>{etapes[n]}</p>
        <div className="mt-6 grid grid-cols-2 gap-3 sm:max-w-md"><button type="button" disabled={n === 0} onClick={() => setN(n - 1)} className="btn-secondaire disabled:invisible"><ArrowLeft className="size-5" aria-hidden />Précédent</button><button type="button" onClick={() => setN(n + 1)} className="btn-principal">{n === etapes.length - 1 ? "Terminer" : "Suivant"}<ArrowRight className="size-5" aria-hidden /></button></div>
      </div>
    </section>
  );
}
