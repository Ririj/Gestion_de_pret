import type { Prisma } from "@/generated/prisma/client";
import { db, type Tx } from "./db";

type Entree = { auteur?: string | null; action: string; type?: string; id?: string; details?: Prisma.InputJsonObject; ip?: string | null };

/** Ne jamais y placer de mot de passe, de code ou de jeton. */
export const auditer = (e: Entree, tx: Tx | typeof db = db) =>
  tx.auditLog.create({ data: { actorId: e.auteur, action: e.action, entityType: e.type, entityId: e.id, details: e.details ?? {}, ipAddress: e.ip } });
