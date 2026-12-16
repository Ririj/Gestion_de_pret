import Link from "next/link";
import { Pin } from "lucide-react";
import { enDate } from "@/lib/format";
import { DESTINATIONS, TYPES_PUBLICATION } from "@/modules/contenus/libelles";

type P = { type: string; title: string; body: string; pinned: boolean; banner: boolean; publishAt: Date | null; ctaLabel: string | null; ctaHref: string | null; mediaAlt: string | null; media: { id: string; mimeType: string } | null };

function Media({ p }: { p: P }) {
  if (!p.media) return null;
  const src = `/api/fichiers/${p.media.id}`, classes = p.banner ? "-mx-5 -mt-5 mb-5 max-h-80 w-[calc(100%+2.5rem)] max-w-none rounded-t-xl object-cover sm:-mx-6 sm:-mt-6 sm:w-[calc(100%+3rem)]" : "mt-4 max-h-[28rem] w-full rounded-lg object-contain";
  // Fichier privé servi après contrôle : il ne passe pas par l'optimiseur public d'images.
  // eslint-disable-next-line @next/next/no-img-element
  return p.media.mimeType.startsWith("video/") ? <video src={src} controls playsInline preload="metadata" aria-label={p.mediaAlt ?? "Vidéo"} className={classes} /> : <img src={src} alt={p.mediaAlt ?? ""} loading="lazy" className={classes} />;
}

export function CartePublication({ p }: { p: P }) {
  return (
    <article className={`carte overflow-hidden ${p.pinned ? "border-or bg-or-pale/50" : ""}`}>
      {p.banner && <Media p={p} />}
      <p className="flex flex-wrap items-center gap-2 text-sm text-sourdine">{p.pinned && <Pin className="size-4" aria-label="Épinglé" />}{TYPES_PUBLICATION[p.type]}, {enDate(p.publishAt)}</p>
      <h2 className="mt-2 text-xl">{p.title}</h2>
      {!p.banner && <Media p={p} />}
      <p className="mt-2 break-words whitespace-pre-line">{p.body}</p>
      {p.ctaHref && p.ctaLabel && Object.hasOwn(DESTINATIONS, p.ctaHref) && <Link href={p.ctaHref} className="btn-secondaire mt-5">{p.ctaLabel}</Link>}
    </article>
  );
}
