import "server-only";
import { randomInt } from "node:crypto";
import { auditer } from "@/lib/audit";
import { empreinteCode } from "@/lib/chiffrement";
import { db } from "@/lib/db";
import { lireParametres } from "@/modules/parametres/parametres";

/** Sans 0/O ni 1/I/L, pour être dicté ou recopié sans erreur. 31^8 combinaisons. */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const ESSAIS_PAR_HEURE = 5;
const empreinte = (code: string) => empreinteCode(code, "parrainage");

type Resultat<T> = ({ ok: true } & T) | { ok: false; message: string };

export async function genererCode(userId: string): Promise<Resultat<{ code: string; minutes: number }>> {
  const p = await lireParametres();
  const minutes = p["otp.parrainage_minutes"], maximum = p["parrainage.codes_par_jour"];
  const code = Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Referrer" WHERE "userId" = ${userId}::uuid FOR UPDATE`;
    const r = await tx.referrer.findUnique({ where: { userId } });
    if (!r?.active) return { ok: false as const, message: "Votre compte de recommandeur n'est pas actif." };
    const n = await tx.referralOtp.count({ where: { referrerId: r.id, createdAt: { gt: new Date(Date.now() - 86_400_000) } } });
    if (n >= maximum) return { ok: false as const, message: `Vous avez atteint la limite de ${maximum} codes par jour.` };
    const c = await tx.referralOtp.create({ data: { referrerId: r.id, codeHash: empreinte(code), expiresAt: new Date(Date.now() + minutes * 60_000) } });
    await auditer({ auteur: userId, action: "parrainage.code_cree", type: "ReferralOtp", id: c.id }, tx);
    return { ok: true as const, code: `${code.slice(0, 4)}-${code.slice(4)}`, minutes };
  });
}

export async function revoquerCode(userId: string, id: string) {
  const { count } = await db.referralOtp.updateMany({ where: { id, referrer: { userId }, usedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
  if (count) await auditer({ auteur: userId, action: "parrainage.code_revoque", type: "ReferralOtp", id });
}

export const parrainageDe = (borrowerId: string) =>
  db.referralOtp.findFirst({ where: { usedByBorrowerId: borrowerId }, orderBy: { usedAt: "desc" }, include: { referrer: { include: { user: { select: { firstName: true, lastName: true } } } } } });

/** Authentifie la recommandation. N'accorde aucun droit au crédit. */
export async function utiliserCode(client: { borrowerId: string; userId: string }, saisie: string): Promise<Resultat<object>> {
  const code = saisie.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Borrower" WHERE "id" = ${client.borrowerId}::uuid FOR UPDATE`;
    if (await tx.referralOtp.findFirst({ where: { usedByBorrowerId: client.borrowerId } })) return { ok: false as const, message: "Votre recommandation est déjà enregistrée." };
    const echecs = await tx.referralAttempt.count({ where: { borrowerId: client.borrowerId, success: false, createdAt: { gt: new Date(Date.now() - 3_600_000) } } });
    if (echecs >= ESSAIS_PAR_HEURE) return { ok: false as const, message: "Trop d'essais. Réessayez dans une heure avec un nouveau code." };
    const maintenant = new Date();
    // Une seule requête vérifie et consomme le code : deux clients ne peuvent pas l'utiliser en même temps.
    const { count } = await tx.referralOtp.updateMany({
      where: { codeHash: empreinte(code), usedAt: null, revokedAt: null, expiresAt: { gt: maintenant }, referrer: { active: true, userId: { not: client.userId }, user: { status: "ACTIF" } } },
      data: { usedAt: maintenant, usedByBorrowerId: client.borrowerId },
    });
    await tx.referralAttempt.create({ data: { borrowerId: client.borrowerId, success: count === 1 } });
    if (count === 0) return { ok: false as const, message: "Ce code n'est pas valable. Il a peut-être expiré ou déjà servi : demandez-en un nouveau à votre recommandeur." };
    await auditer({ auteur: client.userId, action: "parrainage.code_utilise", type: "Borrower", id: client.borrowerId }, tx);
    return { ok: true as const };
  });
}
