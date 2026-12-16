import Link from "next/link";
import { CircleCheck, Download, PlayCircle } from "lucide-react";
import { notFound } from "next/navigation";
import { EnTete, Vide } from "@/components/ui/page";
import { LecteurTutoriel, type Capture } from "@/components/lecteur-tutoriel";
import captures from "@/modules/contenus/captures-tutoriels.json";
import { QUESTIONS } from "@/modules/contenus/questions";
import { TUTORIELS, trouverTutoriel } from "@/modules/contenus/tutoriels";

const simple = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
type Suivi = Map<string, { currentStep: number; completedAt: Date | null }>;

/** Sans `suivi`, seuls les tutoriels utiles avant la connexion sont proposés. */
export function CentreAide({ base, q, suivi }: { base: string; q: string; suivi?: Suivi }) {
  const mots = simple(q).split(/\s+/).filter(Boolean), trouve = (s: string) => mots.every((x) => simple(s).includes(x));
  const tutoriels = TUTORIELS.filter((t) => (suivi || t.public) && trouve([t.titre, t.resume, ...t.etapes].join(" "))), questions = QUESTIONS.filter((x) => trouve(x.join(" ")));
  return (
    <div className="max-w-3xl">
      <EnTete titre="Comment utiliser la plateforme ?" />
      <a href="/guides/client" download className="btn-secondaire mb-6"><Download className="size-5" aria-hidden />Guide illustré à garder (PDF)</a>
      <form role="search" className="mb-8 flex gap-3"><label className="grow"><span className="sr-only">Rechercher dans l'aide</span><input name="q" type="search" defaultValue={q} placeholder="Exemple : retard, reçu, garantie" className="champ" /></label><button type="submit" className="btn-principal">Rechercher</button></form>
      {tutoriels.length + questions.length === 0 && <Vide titre="Aucune réponse trouvée"><p>Essayez avec un mot plus simple.{suivi && " Vous pouvez aussi nous écrire."}</p>{suivi && <Link href="/client/messages/nouvelle" className="btn-secondaire">Écrire au service clientèle</Link>}</Vide>}
      {tutoriels.length > 0 && <section className="mb-9"><h2 className="mb-3 text-xl">Pas à pas, en images</h2><ul className="carte divide-y divide-trait py-1! sm:py-2!">{tutoriels.map((t) => { const s = suivi?.get(t.slug); return <li key={t.slug}><Link href={`${base}/${t.slug}`} className="flex items-center gap-4 py-4 hover:text-emeraude-fonce">{s?.completedAt ? <CircleCheck className="size-7 shrink-0 text-emeraude" aria-label="Déjà vu" /> : <PlayCircle className="size-7 shrink-0 text-foret" aria-hidden />}<span><strong className="block">{t.titre}</strong><span className="text-sourdine">{t.resume}</span></span></Link></li>; })}</ul></section>}
      {questions.length > 0 && <section><h2 className="mb-3 text-xl">Questions fréquentes</h2><div className="divide-y divide-trait border-y border-trait">{questions.map(([t, r]) => <details key={t} open={q !== ""}><summary className="flex min-h-14 items-center py-3 text-lg font-bold text-foret">{t}</summary><p className="pb-5">{r}</p></details>)}</div></section>}
    </div>
  );
}

export function PageTutoriel({ slug, base, debut = 0, connecte }: { slug: string; base: string; debut?: number; connecte: boolean }) {
  const t = trouverTutoriel(slug), images = (captures as Record<string, Capture[]>)[slug];
  if (!t || (!connecte && !t.public) || !images || images.length !== t.etapes.length) notFound();
  const visibles = TUTORIELS.filter((x) => connecte || x.public), apres = visibles[visibles.indexOf(t) + 1];
  return <><EnTete titre={t.titre} intro={t.resume} retour={[base, "Centre d'aide"]} /><LecteurTutoriel slug={slug} etapes={t.etapes} captures={images} debut={Math.min(debut, t.etapes.length - 1)} suivre={connecte} essayer={connecte ? t.essayer : slug === "creer-son-compte" ? ["/inscription", "Créer mon compte"] : ["/connexion", "Me connecter"]} suivant={apres && [`${base}/${apres.slug}`, apres.titre]} liste={base} /></>;
}
