"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { sessionCourante } from "@/modules/auth/session";
import { trouverTutoriel } from "./tutoriels";

/** Retient l'étape atteinte. Un tutoriel terminé le reste si on le relit. */
export async function noterProgression(slug: string, etape: number) {
  await noter(slug, etape, true);
}

async function noter(slug: string, etape: number, ouvert: boolean) {
  const s = await sessionCourante(), t = trouverTutoriel(String(slug));
  if (!s?.permissions.has("espace.client") || !t || !Number.isInteger(etape) || etape < 0 || etape > t.etapes.length) return;
  const ligne = await db.tutorial.findUnique({ where: { slug: t.slug } });
  if (!ligne) return;
  const fin = etape >= t.etapes.length, currentStep = fin ? 0 : etape;
  const startedAt = ouvert ? new Date() : null;
  await db.tutorialProgress.upsert({ where: { userId_tutorialId: { userId: s.user.id, tutorialId: ligne.id } }, create: { userId: s.user.id, tutorialId: ligne.id, currentStep, completedAt: fin ? new Date() : null, startedAt }, update: { currentStep, ...(fin && { completedAt: new Date() }) } });
  if (startedAt) await db.tutorialProgress.updateMany({ where: { userId: s.user.id, tutorialId: ligne.id, startedAt: null }, data: { startedAt } });
}

export async function passerBienvenue() {
  await noter("bienvenue", 0, false);
  revalidatePath("/client");
}
