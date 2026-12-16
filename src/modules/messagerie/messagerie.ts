import type { ConversationCategory, ConversationStatus } from "@/generated/prisma/client";
import { Refus } from "@/lib/action";
import { auditer } from "@/lib/audit";
import { db, type Tx } from "@/lib/db";
import { nouvelleReference } from "@/modules/comptabilite/grand-livre";
import { refuserSonDossier } from "@/modules/demandes/statuts";
import { notifierEquipe, notifierUneFois } from "@/modules/notifications/notifier";

type Membre = { id: string; permissions: Set<string> };
const OUVERTES_MAX = 5, PAR_HEURE = 30;

/** Filtre d'accès de l'équipe : tout pour la supervision, sinon uniquement les conversations affectées. Jamais son propre dossier. */
export const visiblesPar = (m: Membre) => ({
  borrower: { userId: { not: m.id } },
  ...(m.permissions.has("messagerie.superviser") ? {} : { assignments: { some: { agentId: m.permissions.has("messagerie.repondre") ? m.id : "00000000-0000-0000-0000-000000000000", endedAt: null } } }),
});

export async function verrouillerConversation(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT 1 FROM "Conversation" WHERE "id" = ${id}::uuid FOR UPDATE`;
  const c = await tx.conversation.findUnique({ where: { id }, include: { borrower: true, assignments: { where: { endedAt: null } } } });
  if (!c) throw new Refus("Cette conversation n'existe pas.");
  return c;
}

async function limiter(tx: Tx, userId: string) {
  if ((await tx.message.count({ where: { authorId: userId, createdAt: { gt: new Date(Date.now() - 3_600_000) } } })) >= PAR_HEURE) throw new Refus("Vous avez envoyé beaucoup de messages. Réessayez dans une heure.");
}
const joindre = (fileId?: string) => (fileId ? { attachments: { create: { fileId } } } : {});

export async function ouvrirConversation(tx: Tx, v: { borrowerId: string; userId: string; categorie: ConversationCategory; sujet: string; message: string; fileId?: string }) {
  await tx.$queryRaw`SELECT 1 FROM "Borrower" WHERE "id" = ${v.borrowerId}::uuid FOR UPDATE`;
  if ((await tx.conversation.count({ where: { borrowerId: v.borrowerId, status: { notIn: ["RESOLU", "CLOTURE"] } } })) >= OUVERTES_MAX) throw new Refus(`Vous avez déjà ${OUVERTES_MAX} conversations ouvertes. Continuez dans l'une d'elles.`);
  await limiter(tx, v.userId);
  const c = await tx.conversation.create({ data: { reference: await nouvelleReference(tx, "MS"), borrowerId: v.borrowerId, category: v.categorie, subject: v.sujet, waitingSince: new Date(), messages: { create: { authorId: v.userId, body: v.message, ...joindre(v.fileId) } } } });
  await notifierEquipe(tx, "messagerie.superviser", "Nouvelle conversation", "Un client attend une réponse. Affectez un agent ou répondez.", `/admin/messagerie/${c.id}`, v.userId);
  return c;
}

/** Message d'un client dans sa propre conversation. */
export async function ecrireClient(tx: Tx, v: { id: string; borrowerId: string; userId: string; message: string; fileId?: string }) {
  const c = await verrouillerConversation(tx, v.id);
  if (c.borrowerId !== v.borrowerId) throw new Refus("Cette conversation n'existe pas.");
  if (c.status === "CLOTURE") throw new Refus("Cette conversation est clôturée. Ouvrez-en une nouvelle.");
  await limiter(tx, v.userId);
  await tx.message.create({ data: { conversationId: c.id, authorId: v.userId, body: v.message, ...joindre(v.fileId) } });
  const agent = c.assignments[0]?.agentId;
  const status: ConversationStatus = ["ATTENTE_CLIENT", "RESOLU"].includes(c.status) ? (c.firstResponseAt ? "EN_COURS" : "NOUVEAU") : c.status;
  await tx.conversation.update({ where: { id: c.id }, data: { status, waitingSince: c.waitingSince ?? new Date() } });
  if (agent) await notifierUneFois(tx, agent, "Nouveau message d'un client", "Une conversation qui vous est affectée attend une réponse.", `/agent/messages/${c.id}`);
  if (!agent || c.status === "TRANSMIS_ADMINISTRATION") await notifierEquipe(tx, "messagerie.superviser", "Nouveau message d'un client", "Une conversation attend une réponse.", `/admin/messagerie/${c.id}`, v.userId);
}

async function conversationDe(tx: Tx, id: string, m: Membre) {
  const c = await verrouillerConversation(tx, id);
  refuserSonDossier(c.borrower.userId, m.id);
  if (!(await tx.conversation.count({ where: { id, ...visiblesPar(m) } }))) throw new Refus("Cette conversation ne vous est pas affectée.");
  return c;
}

/** Réponse de l'équipe, ou note interne que le client ne verra jamais. */
export async function ecrireEquipe(tx: Tx, v: { id: string; message: string; interne: boolean; etat: "EN_COURS" | "ATTENTE_CLIENT" | "RESOLU"; fileId?: string }, m: Membre) {
  const c = await conversationDe(tx, v.id, m);
  if (c.status === "CLOTURE") throw new Refus("Cette conversation est clôturée. Rouvrez-la pour répondre.");
  await tx.message.create({ data: { conversationId: c.id, authorId: m.id, body: v.message, isInternalNote: v.interne, ...joindre(v.fileId) } });
  if (v.interne) return tx.conversation.update({ where: { id: c.id }, data: { updatedAt: new Date() } });
  await tx.conversation.update({ where: { id: c.id }, data: { status: v.etat, waitingSince: null, firstResponseAt: c.firstResponseAt ?? new Date() } });
  await notifierUneFois(tx, c.borrower.userId, "Vous avez une réponse", "Le service clientèle vous a écrit. Ouvrez la conversation pour lire le message.", `/client/messages/${c.id}`);
}

const equipeAffectable = { status: "ACTIF" as const, roles: { some: { role: { permissions: { some: { permissionCode: "messagerie.repondre" } } } } } };
export const membresAffectables = async (): Promise<[string, string][]> => (await db.user.findMany({ where: equipeAffectable, orderBy: { firstName: "asc" }, include: { roles: { include: { role: true } } } })).map((u) => [u.id, `${u.firstName} ${u.lastName}, ${u.roles.map((r) => r.role.label.toLowerCase()).join(" et ")}`]);

/** Affecte la conversation à une seule personne. L'agent précédent n'y a plus accès. */
export async function affecter(tx: Tx, id: string, agentId: string, m: Membre) {
  const c = await conversationDe(tx, id, m);
  if (c.status === "CLOTURE") throw new Refus("Cette conversation est clôturée.");
  const a = await tx.user.findFirst({ where: { id: agentId, ...equipeAffectable }, include: { roles: { include: { role: { include: { permissions: true } } } } } });
  if (!a) throw new Refus("Choisissez une personne de l'équipe.", "agent");
  refuserSonDossier(c.borrower.userId, a.id);
  if (c.assignments[0]?.agentId === agentId) throw new Refus("Cette personne suit déjà la conversation.", "agent");
  await tx.conversationAssignment.updateMany({ where: { conversationId: id, endedAt: null }, data: { endedAt: new Date() } });
  await tx.conversationAssignment.create({ data: { conversationId: id, agentId } });
  await tx.conversation.update({ where: { id }, data: { status: c.status === "TRANSMIS_ADMINISTRATION" ? "EN_COURS" : c.status } });
  await auditer({ auteur: m.id, action: "conversation.affectee", type: "Conversation", id, details: { agentId } }, tx);
  const admin = a.roles.some((r) => r.role.permissions.some((p) => p.permissionCode === "messagerie.superviser"));
  if (agentId !== m.id) await notifierUneFois(tx, agentId, "Une conversation vous est affectée", "Un client attend votre aide.", `${admin ? "/admin/messagerie" : "/agent/messages"}/${id}`);
}

/** Passe le relais à l'administration, avec une note interne qui explique pourquoi. */
export async function transmettre(tx: Tx, id: string, note: string, m: Membre) {
  const c = await conversationDe(tx, id, m);
  if (["CLOTURE", "TRANSMIS_ADMINISTRATION"].includes(c.status)) throw new Refus("Cette conversation est déjà transmise ou clôturée.");
  await tx.message.create({ data: { conversationId: id, authorId: m.id, body: note, isInternalNote: true } });
  await tx.conversation.update({ where: { id }, data: { status: "TRANSMIS_ADMINISTRATION" } });
  await auditer({ auteur: m.id, action: "conversation.transmise", type: "Conversation", id }, tx);
  await notifierEquipe(tx, "messagerie.superviser", "Conversation transmise par un agent", "Un agent demande l'aide de l'administration.", `/admin/messagerie/${id}`, c.borrower.userId);
}

export async function cloturer(tx: Tx, id: string, m: Membre, rouvrir = false) {
  const c = await conversationDe(tx, id, m);
  if ((c.status === "CLOTURE") !== rouvrir) throw new Refus("Cette conversation a changé d'état. Actualisez la page.");
  await tx.conversation.update({ where: { id }, data: rouvrir ? { status: "EN_COURS", closedAt: null } : { status: "CLOTURE", closedAt: new Date(), waitingSince: null } });
  await auditer({ auteur: m.id, action: rouvrir ? "conversation.rouverte" : "conversation.cloturee", type: "Conversation", id }, tx);
}

/** Marque lus les messages de l'autre partie, et renvoie un repère qui change dès qu'il y a du nouveau. */
export async function consulter(id: string, lecteur: "client" | "equipe", clientId: string) {
  const deClient = { conversationId: id, isInternalNote: false, authorId: lecteur === "client" ? { not: clientId } : clientId };
  await db.message.updateMany({ where: { ...deClient, readAt: null }, data: { readAt: new Date() } });
  const visibles = { conversationId: id, ...(lecteur === "client" && { isInternalNote: false }) };
  const [total, lus, c] = await Promise.all([db.message.count({ where: visibles }), db.message.count({ where: { ...visibles, readAt: { not: null } } }), db.conversation.findUniqueOrThrow({ where: { id }, include: { assignments: { where: { endedAt: null } } } })]);
  return `${total}.${lus}.${c.status}${lecteur === "equipe" ? `.${c.assignments[0]?.agentId ?? ""}` : ""}`;
}

/** Suivi des délais de réponse sur 30 jours, calculé à partir des messages réels. */
export async function statistiquesMessagerie() {
  const depuis = new Date(Date.now() - 30 * 86_400_000), ouvertes = { status: { notIn: ["RESOLU", "CLOTURE"] as ConversationStatus[] } };
  const [ouvertesN, sansAgent, enAttente, ancienne, repondues] = await Promise.all([
    db.conversation.count({ where: ouvertes }), db.conversation.count({ where: { ...ouvertes, assignments: { none: { endedAt: null } } } }), db.conversation.count({ where: { waitingSince: { not: null } } }),
    db.conversation.findFirst({ where: { waitingSince: { not: null } }, orderBy: { waitingSince: "asc" } }), db.conversation.findMany({ where: { createdAt: { gt: depuis }, firstResponseAt: { not: null } }, select: { createdAt: true, firstResponseAt: true } }),
  ]);
  const delais = repondues.map((c) => c.firstResponseAt!.getTime() - c.createdAt.getTime()).sort((a, b) => a - b);
  return { ouvertes: ouvertesN, sansAgent, enAttente, attenteMaxMs: ancienne ? Date.now() - ancienne.waitingSince!.getTime() : null, delaiMedianMs: delais.length ? delais[Math.floor((delais.length - 1) / 2)]! : null };
}
