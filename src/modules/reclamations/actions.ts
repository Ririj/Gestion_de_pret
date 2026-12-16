"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ComplaintCategory } from "@/generated/prisma/client";
import { identifiant, texte, traiter, type Etat } from "@/lib/action";
import { db, type Tx } from "@/lib/db";
import { clientCourant } from "@/modules/auth/client";
import { exiger } from "@/modules/auth/session";
import { CATEGORIES_RECLAMATION } from "@/modules/contenus/libelles";
import { deposer } from "@/modules/fichiers/stockage";
import { completerReclamation, confierReclamation, deposerReclamation, repondreReclamation } from "./reclamations";

const CATEGORIES = Object.keys(CATEGORIES_RECLAMATION) as [ComplaintCategory, ...ComplaintCategory[]];
const actualiser = () => { for (const x of ["/client", "/admin"]) revalidatePath(x, "layout"); };
async function avecPiece<T>(userId: string, f: FormData, suite: (tx: Tx, fileId?: string) => Promise<T>): Promise<T> {
  const p = f.get("piece");
  return p instanceof File && p.size > 0 ? deposer(userId, p, "piece", suite) : db.$transaction((tx) => suite(tx));
}

export async function nouvelleReclamation(_: Etat, f: FormData): Promise<Etat> {
  const s = await clientCourant();
  return traiter(f, z.object({ categorie: z.enum(CATEGORIES, "Choisissez ce que vous contestez."), pret: z.union([z.literal("").transform(() => undefined), identifiant]).optional(), description: texte(10, 2000, "Expliquez le problème en une phrase au moins.") }), async (v) => {
    const c = await avecPiece(s.user.id, f, (tx, fileId) => deposerReclamation(tx, { ...v, borrowerId: s.borrower.id, userId: s.user.id, fileId }));
    actualiser();
    redirect(`/client/reclamations/${c.id}?envoi=1`);
  });
}

export async function completer(_: Etat, f: FormData): Promise<Etat> {
  const s = await clientCourant();
  return traiter(f, z.object({ id: identifiant, note: texte(3, 2000, "Écrivez votre précision.") }), async (v) => {
    await avecPiece(s.user.id, f, (tx, fileId) => completerReclamation(tx, { ...v, borrowerId: s.borrower.id, userId: s.user.id, fileId }));
    actualiser();
    return "Votre précision est envoyée.";
  });
}

export async function confier(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("reclamations.traiter");
  return traiter(f, z.object({ id: identifiant, responsable: z.uuid("Choisissez un responsable.") }), async (v) => {
    await db.$transaction((tx) => confierReclamation(tx, v.id, v.responsable, s.user.id));
    actualiser();
  });
}

export async function repondreAuClient(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("reclamations.traiter");
  return traiter(f, z.object({ id: identifiant, suite: z.enum(["ATTENTE_CLIENT", "RESOLUE", "REJETEE"], "Choisissez une suite."), reponse: texte(10, 2000, "Écrivez une réponse claire.") }), async (v) => {
    await db.$transaction((tx) => repondreReclamation(tx, v, s.user.id));
    actualiser();
    return "Réponse envoyée au client.";
  });
}
