"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { AudienceGroup, Prisma, PublicationType } from "@/generated/prisma/client";
import { identifiant, Refus, texte, traiter, type Etat } from "@/lib/action";
import { auditer } from "@/lib/audit";
import { db, type Tx } from "@/lib/db";
import { exiger } from "@/modules/auth/session";
import { deposer } from "@/modules/fichiers/stockage";
import { DESTINATIONS, PUBLICS, TYPES_PUBLICATION } from "./libelles";

const cles = <T extends string>(o: Record<string, string>) => Object.keys(o) as [T, ...T[]];
const actualiser = () => { revalidatePath("/client", "layout"); revalidatePath("/admin", "layout"); };
const coche = z.literal("oui").optional();

const schema = z.object({
  id: identifiant.optional(), type: z.enum(cles<PublicationType>(TYPES_PUBLICATION), "Choisissez un type."), titre: texte(3, 120, "Donnez un titre."), texte: texte(10, 3000, "Écrivez le contenu."), public: z.enum(cles<AudienceGroup>(PUBLICS), "Choisissez un public."),
  description: z.string().trim().max(200).optional(), banniere: coche, retirer: coche, destination: z.union([z.literal(""), z.enum(cles<string>(DESTINATIONS))]).optional(), bouton: z.string().trim().max(40).optional(), epingler: coche,
  suite: z.enum(["BROUILLON", "PUBLIEE", "PROGRAMMEE"], "Choisissez quand publier."), quand: z.string().optional(),
});

export async function enregistrerPublication(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("contenus.gerer");
  return traiter(f, schema, async (v) => {
    const media = f.get("media"), nouveau = media instanceof File && media.size > 0;
    if (v.destination && !v.bouton) throw new Refus("Écrivez le texte du bouton.", "bouton");
    if (v.bouton && !v.destination) throw new Refus("Choisissez la page ouverte par le bouton.", "destination");
    if (nouveau && !v.description) throw new Refus("Décrivez l'image ou la vidéo pour les personnes qui ne la voient pas.", "description");
    const quand = v.suite === "PROGRAMMEE" ? new Date(`${v.quand}:00Z`) : null;
    if (quand && (Number.isNaN(quand.getTime()) || quand <= new Date())) throw new Refus("Choisissez une date à venir.", "quand");
    const enregistrer = async (tx: Tx, fileId?: string) => {
      const avant = v.id ? await tx.publication.findUnique({ where: { id: v.id } }) : null;
      if (v.id && !avant) throw new Refus("Cette publication n'existe plus.");
      if (avant?.status === "ARCHIVEE") throw new Refus("Une publication archivée ne se modifie plus.");
      const data: Prisma.PublicationUncheckedCreateInput = {
        type: v.type, title: v.titre, body: v.texte, audience: v.public, pinned: v.epingler === "oui", ctaHref: v.destination || null, ctaLabel: v.bouton || null, status: v.suite,
        publishAt: v.suite === "PROGRAMMEE" ? quand : v.suite === "PUBLIEE" ? (avant?.publishAt && avant.publishAt <= new Date() ? avant.publishAt : new Date()) : null,
        mediaAlt: v.description || null, banner: v.banniere === "oui", ...(fileId ? { mediaFileId: fileId } : v.retirer ? { mediaFileId: null, mediaAlt: null } : {}),
      };
      const p = avant ? await tx.publication.update({ where: { id: avant.id }, data }) : await tx.publication.create({ data: { ...data, authorId: s.user.id } });
      await auditer({ auteur: s.user.id, action: avant ? "publication.modifiee" : "publication.creee", type: "Publication", id: p.id, details: { statut: v.suite } }, tx);
    };
    if (nouveau) await deposer(s.user.id, media, "media", enregistrer, "publication"); else await db.$transaction((tx) => enregistrer(tx));
    actualiser();
    redirect("/admin/publications");
  });
}

const ETATS = { desactiver: "DESACTIVEE", archiver: "ARCHIVEE", reactiver: "PUBLIEE" } as const;
export async function changerPublication(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("contenus.gerer");
  return traiter(f, z.object({ id: identifiant, geste: z.enum(["desactiver", "archiver", "reactiver"]) }), async (v) => {
    await db.$transaction(async (tx) => {
      const { count } = await tx.publication.updateMany({ where: { id: v.id, status: { not: "ARCHIVEE" } }, data: { status: ETATS[v.geste], ...(v.geste === "reactiver" ? { publishAt: new Date() } : { pinned: false }) } });
      if (!count) throw new Refus("Une publication archivée ne se modifie plus.");
      await auditer({ auteur: s.user.id, action: `publication.${v.geste}`, type: "Publication", id: v.id }, tx);
    });
    actualiser();
  });
}
