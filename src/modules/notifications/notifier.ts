import { db, type Tx } from "@/lib/db";
import type { Permission } from "@/modules/auth/permissions";

/** Jamais de montant ni de détail financier : une notification peut être lue par quelqu'un d'autre. */
export const notifier = (tx: Tx | typeof db, userId: string, title: string, body: string, href: string) =>
  tx.notification.create({ data: { userId, title, body, href } });

/** Plusieurs messages à la suite ne donnent qu'une notification, tant qu'elle n'est pas lue. */
export async function notifierUneFois(tx: Tx | typeof db, userId: string, title: string, body: string, href: string) {
  if ((await tx.notification.count({ where: { userId, href, title, readAt: null } })) === 0) await notifier(tx, userId, title, body, href);
}

/** Prévient les membres de l'équipe qui ont ce droit, sauf le client concerné. */
export async function notifierEquipe(tx: Tx, permissionCode: Permission, title: string, body: string, href: string, sauf?: string) {
  const equipe = await tx.user.findMany({ where: { status: "ACTIF", id: { not: sauf }, OR: [{ roles: { some: { role: { permissions: { some: { permissionCode } } } } } }, { powers: { some: { permissionCode } } }] }, select: { id: true } });
  for (const u of equipe) await notifierUneFois(tx, u.id, title, body, href);
}
