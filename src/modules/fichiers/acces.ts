import "server-only";
import { db } from "@/lib/db";
import type { SessionActive } from "@/modules/auth/session";
import { publicationsPour } from "@/modules/contenus/publications";
import { visiblesPar } from "@/modules/messagerie/messagerie";

/** Qui peut ouvrir un fichier. `audit` : un membre de l'équipe consulte le document d'un client. */
export async function droitDeLecture(s: SessionActive, f: { id: string; ownerId: string }): Promise<{ audit: boolean } | null> {
  if (f.ownerId === s.user.id) return { audit: false };
  const p = await db.publication.findFirst({ where: { mediaFileId: f.id } });
  if (p) {
    if (s.permissions.has("contenus.gerer")) return { audit: false };
    const client = await db.borrower.findUnique({ where: { userId: s.user.id } });
    return client && (await publicationsPour(client.id)).some((x) => x.id === p.id) ? { audit: false } : null;
  }
  const piece = await db.messageAttachment.findFirst({ where: { fileId: f.id }, include: { message: { include: { conversation: { include: { borrower: true } } } } } });
  if (piece) {
    // Le client voit les pièces de ses conversations, jamais celles d'une note interne.
    if (piece.message.conversation.borrower.userId === s.user.id) return piece.message.isInternalNote ? null : { audit: false };
    const suivie = await db.conversation.count({ where: { id: piece.message.conversationId, ...visiblesPar({ id: s.user.id, permissions: s.permissions }) } });
    return suivie && s.permissions.has("messagerie.repondre") ? { audit: true } : null;
  }
  return s.permissions.has("dossiers.consulter") ? { audit: true } : null;
}
