import "server-only";
import { db } from "@/lib/db";
import type { AudienceGroup, Prisma, PublicationStatus } from "@/generated/prisma/client";
import { fideliteDe } from "@/modules/fidelite/fidelite";

/** Une publication programmée devient visible à sa date, sans autre action. */
export const etatPublication = (p: { status: PublicationStatus; publishAt: Date | null }): PublicationStatus => (p.status === "PROGRAMMEE" && p.publishAt && p.publishAt <= new Date() ? "PUBLIEE" : p.status);
const enLigne = (): Prisma.PublicationWhereInput => ({ status: { in: ["PUBLIEE", "PROGRAMMEE"] }, publishAt: { lte: new Date() } });

export async function publicationsPour(borrowerId: string) {
  const [prets, actifs, { fidele }] = await Promise.all([db.loan.count({ where: { borrowerId, status: { in: ["ACTIF", "SOLDE"] } } }), db.loan.count({ where: { borrowerId, status: "ACTIF" } }), fideliteDe(db, borrowerId)]);
  const groupes: AudienceGroup[] = ["TOUS"];
  if (prets === 0) groupes.push("NOUVEAUX_CLIENTS");
  if (actifs > 0) groupes.push("PRET_ACTIF");
  if (fidele) groupes.push("CLIENTS_FIDELES");
  return db.publication.findMany({ where: { ...enLigne(), audience: { in: groupes } }, include: { media: { select: { id: true, mimeType: true } } }, orderBy: [{ pinned: "desc" }, { publishAt: "desc" }], take: 30 });
}
export type PublicationVisible = Awaited<ReturnType<typeof publicationsPour>>[number];
