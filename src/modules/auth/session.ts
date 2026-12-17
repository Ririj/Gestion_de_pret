import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/lib/db";
import { lireParametres } from "@/modules/parametres/parametres";
import { EQUIPE, type Permission } from "./permissions";

const PRODUCTION = process.env.NODE_ENV === "production" && process.env.APP_URL?.startsWith("https://");
const COOKIE = PRODUCTION ? "__Host-session" : "session";
const empreinte = (jeton: string) => createHash("sha256").update(jeton).digest("hex");

export async function origineRequete() {
  const h = await headers();
  return { ipAddress: h.get("x-forwarded-for")?.split(",")[0]?.trim().slice(0, 64) ?? null, userAgent: h.get("user-agent")?.slice(0, 300) ?? null };
}

export async function ouvrirSession(userId: string, { mfa = false } = {}) {
  // Un nouveau jeton à chaque connexion : un ancien jeton ne peut pas être réutilisé.
  const ancien = (await cookies()).get(COOKIE)?.value;
  if (ancien) await revoquer(ancien, "remplacee");
  const jeton = randomBytes(32).toString("base64url");
  await db.session.create({ data: { userId, tokenHash: empreinte(jeton), mfaVerifiedAt: mfa ? new Date() : null, ...(await origineRequete()) } });
  (await cookies()).set(COOKIE, jeton, { httpOnly: true, sameSite: "lax", secure: Boolean(PRODUCTION), path: "/" });
}

async function revoquer(jeton: string, raison: string) {
  await db.session.updateMany({ where: { tokenHash: empreinte(jeton), revokedAt: null }, data: { revokedAt: new Date(), revokedReason: raison } });
}

/** Lit la session sans la prolonger : afficher une page ne compte pas comme une activité. */
export const sessionCourante = cache(async () => {
  const jeton = (await cookies()).get(COOKIE)?.value;
  if (!jeton) return null;
  const s = await db.session.findUnique({
    where: { tokenHash: empreinte(jeton) },
    include: { user: { include: { powers: true, roles: { include: { role: { include: { permissions: true } } } } } } },
  });
  if (!s || s.revokedAt || s.user.status !== "ACTIF") return null;
  const duree = (await lireParametres())["session.inactivite_minutes"] * 60_000;
  const resteMs = s.lastActivityAt.getTime() + duree - Date.now();
  if (resteMs <= 0) {
    await revoquer(jeton, "inactivite");
    return null;
  }
  const { passwordHash: _mdp, totpSecretEnc: _totp, roles, powers, ...user } = s.user;
  return {
    id: s.id, resteMs, user,
    equipe: roles.some((r) => EQUIPE.includes(r.roleCode)),
    mfaOk: s.mfaVerifiedAt !== null && s.user.totpEnabledAt !== null,
    roles: roles.map((r) => r.roleCode),
    permissions: new Set([...roles.flatMap((r) => r.role.permissions), ...powers].map((p) => p.permissionCode)),
  };
});
export type SessionActive = NonNullable<Awaited<ReturnType<typeof sessionCourante>>>;

/** Prolonge la session après une action réelle. Renvoie le temps restant, ou null si elle a expiré. */
export async function prolongerSession(): Promise<number | null> {
  const s = await sessionCourante();
  if (!s) return null;
  const duree = (await lireParametres())["session.inactivite_minutes"] * 60_000;
  const limite = new Date(Date.now() - duree);
  // La condition est revérifiée en base : une session expirée ne peut pas être ranimée.
  const { count } = await db.session.updateMany({ where: { id: s.id, revokedAt: null, lastActivityAt: { gt: limite } }, data: { lastActivityAt: new Date() } });
  return count === 1 ? duree : null;
}

export async function fermerSession(raison: string) {
  const magasin = await cookies();
  const jeton = magasin.get(COOKIE)?.value;
  if (jeton) await revoquer(jeton, raison);
  magasin.delete(COOKIE);
}

/** Mot de passe validé, second facteur peut-être encore attendu. Réservé à la page de double vérification. */
export async function exigerConnexion(): Promise<SessionActive> {
  return (await sessionCourante()) ?? redirect("/connexion?motif=session");
}

/** Compte entièrement authentifié, quel que soit son rôle. */
export async function exigerCompte(): Promise<SessionActive> {
  const s = await exigerConnexion();
  if (s.equipe && !s.mfaOk) redirect("/double-verification");
  return s;
}

/** À appeler dans chaque page et chaque action protégée. */
export async function exiger(permission: Permission): Promise<SessionActive> {
  const s = await exigerCompte();
  if (!s.permissions.has(permission)) redirect(accueilPour(s));
  return s;
}

export function accueilPour(s: Pick<SessionActive, "permissions">): string {
  if (s.permissions.has("espace.admin")) return "/admin";
  if (s.permissions.has("espace.agent")) return "/agent";
  if (s.permissions.has("espace.client")) return "/client";
  if (s.permissions.has("espace.parrain")) return "/parrain";
  return "/";
}
