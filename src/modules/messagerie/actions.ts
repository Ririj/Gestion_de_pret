"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ConversationCategory } from "@/generated/prisma/client";
import { identifiant, texte, traiter, type Etat } from "@/lib/action";
import { db, type Tx } from "@/lib/db";
import { clientCourant } from "@/modules/auth/client";
import { exiger } from "@/modules/auth/session";
import { CATEGORIES_MESSAGE } from "@/modules/contenus/libelles";
import { deposer } from "@/modules/fichiers/stockage";
import { affecter, cloturer, ecrireClient, ecrireEquipe, ouvrirConversation, transmettre } from "./messagerie";

const CATEGORIES = Object.keys(CATEGORIES_MESSAGE) as [ConversationCategory, ...ConversationCategory[]];
const message = texte(1, 2000, "Écrivez votre message.");
const actualiser = () => { for (const x of ["/client", "/agent", "/admin"]) revalidatePath(x, "layout"); };

/** Enregistre le message, avec sa pièce jointe s'il y en a une, en une seule transaction. */
async function avecPiece<T>(userId: string, f: FormData, suite: (tx: Tx, fileId?: string) => Promise<T>): Promise<T> {
  const p = f.get("piece");
  return p instanceof File && p.size > 0 ? deposer(userId, p, "piece", suite) : db.$transaction((tx) => suite(tx));
}

export async function nouvelleConversation(_: Etat, f: FormData): Promise<Etat> {
  const s = await clientCourant();
  return traiter(f, z.object({ categorie: z.enum(CATEGORIES, "Choisissez un sujet."), sujet: texte(3, 120, "Résumez votre question en quelques mots."), message }), async (v) => {
    const c = await avecPiece(s.user.id, f, (tx, fileId) => ouvrirConversation(tx, { ...v, borrowerId: s.borrower.id, userId: s.user.id, fileId }));
    actualiser();
    redirect(`/client/messages/${c.id}`);
  });
}

export async function envoyerMessage(_: Etat, f: FormData): Promise<Etat> {
  const s = await clientCourant();
  return traiter(f, z.object({ id: identifiant, message }), async (v) => {
    await avecPiece(s.user.id, f, (tx, fileId) => ecrireClient(tx, { ...v, borrowerId: s.borrower.id, userId: s.user.id, fileId }));
    actualiser();
    return "Message envoyé.";
  });
}

export async function repondre(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("messagerie.repondre");
  return traiter(f, z.object({ id: identifiant, message, interne: z.literal("oui").optional(), etat: z.enum(["EN_COURS", "ATTENTE_CLIENT", "RESOLU"]).default("EN_COURS") }), async (v) => {
    await avecPiece(s.user.id, f, (tx, fileId) => ecrireEquipe(tx, { ...v, interne: v.interne === "oui", fileId }, { id: s.user.id, permissions: s.permissions }));
    actualiser();
    return v.interne ? "Note interne ajoutée." : "Réponse envoyée.";
  });
}

export async function affecterConversation(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("messagerie.repondre");
  return traiter(f, z.object({ id: identifiant, agent: z.uuid("Choisissez une personne.") }), async (v) => {
    await db.$transaction((tx) => affecter(tx, v.id, v.agent, { id: s.user.id, permissions: s.permissions }));
    actualiser();
    if (!s.permissions.has("messagerie.superviser")) redirect("/agent/messages");
    return "Conversation affectée.";
  });
}

export async function transmettreConversation(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("messagerie.repondre");
  return traiter(f, z.object({ id: identifiant, note: texte(5, 500, "Expliquez la situation en quelques mots.") }), async (v) => {
    await db.$transaction((tx) => transmettre(tx, v.id, v.note, { id: s.user.id, permissions: s.permissions }));
    actualiser();
    return "Conversation transmise à l'administration.";
  });
}

export async function changerCloture(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("messagerie.repondre");
  return traiter(f, z.object({ id: identifiant, rouvrir: z.literal("oui").optional() }), async (v) => {
    await db.$transaction((tx) => cloturer(tx, v.id, { id: s.user.id, permissions: s.permissions }, v.rouvrir === "oui"));
    actualiser();
  });
}
