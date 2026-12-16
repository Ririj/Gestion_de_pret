import "server-only";
import { db } from "@/lib/db";

export const agentsActifs = async (): Promise<[string, string][]> =>
  (await db.user.findMany({ where: { status: "ACTIF", roles: { some: { roleCode: "AGENT" } } }, orderBy: { firstName: "asc" } })).map((u) => [u.id, `${u.firstName} ${u.lastName}`]);
/** Valeur d'un champ date et heure. */
export const champDateHeure = (d?: Date | null) => d?.toISOString().slice(0, 16) ?? "";
