import type { ComplaintCategory, ComplaintStatus } from "@/generated/prisma/client";
import { Refus } from "@/lib/action";
import { auditer } from "@/lib/audit";
import { db, type Tx } from "@/lib/db";
import { nouvelleReference } from "@/modules/comptabilite/grand-livre";
import { refuserSonDossier } from "@/modules/demandes/statuts";
import { notifierEquipe, notifierUneFois } from "@/modules/notifications/notifier";

export const FINIES: ComplaintStatus[] = ["RESOLUE", "REJETEE"];
const OUVERTES_MAX = 5;

export async function verrouillerReclamation(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT 1 FROM "Complaint" WHERE "id" = ${id}::uuid FOR UPDATE`;
  const c = await tx.complaint.findUnique({ where: { id }, include: { borrower: true } });
  if (!c) throw new Refus("Cette réclamation n'existe pas.");
  return c;
}
const suivre = (tx: Tx, complaintId: string, authorId: string, status: ComplaintStatus, note?: string) => tx.complaintEvent.create({ data: { complaintId, authorId, status, note } });

export async function deposerReclamation(tx: Tx, v: { borrowerId: string; userId: string; categorie: ComplaintCategory; pret?: string; description: string; fileId?: string }) {
  await tx.$queryRaw`SELECT 1 FROM "Borrower" WHERE "id" = ${v.borrowerId}::uuid FOR UPDATE`;
  if (v.pret && !(await tx.loan.count({ where: { id: v.pret, borrowerId: v.borrowerId } }))) throw new Refus("Ce prêt n'existe pas.", "pret");
  if ((await tx.complaint.count({ where: { borrowerId: v.borrowerId, status: { notIn: FINIES } } })) >= OUVERTES_MAX) throw new Refus(`Vous avez déjà ${OUVERTES_MAX} réclamations en cours. Attendez notre réponse ou complétez l'une d'elles.`);
  const c = await tx.complaint.create({ data: { reference: await nouvelleReference(tx, "RL"), borrowerId: v.borrowerId, loanId: v.pret, category: v.categorie, description: v.description, attachments: v.fileId ? { create: { fileId: v.fileId } } : undefined } });
  await suivre(tx, c.id, v.userId, "OUVERTE");
  await notifierEquipe(tx, "reclamations.traiter", "Nouvelle réclamation", "Un client conteste une opération ou une décision.", `/admin/reclamations/${c.id}`, v.userId);
  return c;
}

/** Précision du client. Elle relance le traitement si nous attendions sa réponse. */
export async function completerReclamation(tx: Tx, v: { id: string; borrowerId: string; userId: string; note: string; fileId?: string }) {
  const c = await verrouillerReclamation(tx, v.id);
  if (c.borrowerId !== v.borrowerId) throw new Refus("Cette réclamation n'existe pas.");
  if (FINIES.includes(c.status)) throw new Refus("Cette réclamation est terminée. Déposez-en une nouvelle si nécessaire.");
  if ((await tx.complaintEvent.count({ where: { complaintId: c.id, authorId: v.userId } })) >= 20) throw new Refus("Vous avez déjà envoyé beaucoup de précisions. Attendez notre réponse.");
  if (v.fileId) await tx.complaintAttachment.create({ data: { complaintId: c.id, fileId: v.fileId } });
  const status = c.status === "ATTENTE_CLIENT" ? "EN_TRAITEMENT" : c.status;
  await tx.complaint.update({ where: { id: c.id }, data: { status } });
  await suivre(tx, c.id, v.userId, status, v.note);
  const texte = ["Réclamation complétée", "Un client a ajouté une précision.", `/admin/reclamations/${c.id}`] as const;
  if (c.handlerId) await notifierUneFois(tx, c.handlerId, ...texte); else await notifierEquipe(tx, "reclamations.traiter", ...texte, v.userId);
}

const traitants = { status: "ACTIF" as const, roles: { some: { role: { permissions: { some: { permissionCode: "reclamations.traiter" } } } } } };
export const responsables = async (): Promise<[string, string][]> => (await db.user.findMany({ where: traitants, orderBy: { firstName: "asc" } })).map((u) => [u.id, `${u.firstName} ${u.lastName}`]);

export async function confierReclamation(tx: Tx, id: string, responsable: string, acteurId: string) {
  const c = await verrouillerReclamation(tx, id);
  refuserSonDossier(c.borrower.userId, acteurId);
  if (FINIES.includes(c.status)) throw new Refus("Cette réclamation est terminée.");
  if (!(await tx.user.count({ where: { id: responsable, ...traitants } }))) throw new Refus("Choisissez un responsable.", "responsable");
  refuserSonDossier(c.borrower.userId, responsable);
  const status = c.status === "OUVERTE" ? "EN_TRAITEMENT" : c.status;
  await tx.complaint.update({ where: { id }, data: { handlerId: responsable, status } });
  if (status !== c.status) await suivre(tx, id, acteurId, status);
  await auditer({ auteur: acteurId, action: "reclamation.confiee", type: "Complaint", id, details: { responsable } }, tx);
  if (responsable !== acteurId) await notifierUneFois(tx, responsable, "Une réclamation vous est confiée", "Un client attend votre réponse.", `/admin/reclamations/${id}`);
}

/** Question au client, ou réponse finale. Elle ne change aucun solde : une correction passe par son opération dédiée. */
export async function repondreReclamation(tx: Tx, v: { id: string; suite: "ATTENTE_CLIENT" | "RESOLUE" | "REJETEE"; reponse: string }, acteurId: string) {
  const c = await verrouillerReclamation(tx, v.id);
  refuserSonDossier(c.borrower.userId, acteurId);
  if (FINIES.includes(c.status)) throw new Refus("Une réponse finale a déjà été donnée.");
  const fin = v.suite !== "ATTENTE_CLIENT";
  await tx.complaint.update({ where: { id: c.id }, data: { status: v.suite, handlerId: c.handlerId ?? acteurId, ...(fin && { response: v.reponse, respondedAt: new Date() }) } });
  await suivre(tx, c.id, acteurId, v.suite, v.reponse);
  await auditer({ auteur: acteurId, action: `reclamation.${v.suite.toLowerCase()}`, type: "Complaint", id: c.id }, tx);
  await notifierUneFois(tx, c.borrower.userId, fin ? "Réponse à votre réclamation" : "Nous avons besoin d'une précision", "Ouvrez votre réclamation pour lire notre message.", `/client/reclamations/${c.id}`);
}
