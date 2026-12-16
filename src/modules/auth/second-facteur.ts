import "server-only";
import { randomBytes } from "node:crypto";
import { Refus } from "@/lib/action";
import { auditer } from "@/lib/audit";
import { chiffrer, dechiffrer, empreinteCode } from "@/lib/chiffrement";
import { db } from "@/lib/db";
import { intervalleValide, nouveauSecret } from "./totp";
import { oublierEssai, reserverEssai } from "./tentatives";

const contexte = (userId: string) => `totp:${userId}`;

/** Secret à afficher tant que l'activation n'est pas confirmée. Renvoie null ensuite : il n'est plus jamais montré. */
export async function secretAActiver(userId: string): Promise<string | null> {
  const u = await db.user.findUniqueOrThrow({ where: { id: userId } });
  if (u.totpEnabledAt) return null;
  if (u.totpSecretEnc) return dechiffrer(u.totpSecretEnc, contexte(userId));
  await db.user.updateMany({ where: { id: userId, totpSecretEnc: null }, data: { totpSecretEnc: chiffrer(nouveauSecret(), contexte(userId)) } });
  return secretAActiver(userId);
}

export type Verification = { ok: true } | { ok: false; message: string };

/** Chaque code ne sert qu'une fois. Le verrou sur le compte sérialise les essais simultanés. */
export async function verifierSecondFacteur(user: { id: string; phone: string }, saisie: string, { secours = false, activation = false } = {}): Promise<Verification> {
  const essai = await reserverEssai(user.phone, "second_facteur", user.id);
  if ("bloque" in essai) return { ok: false, message: essai.bloque };
  const code = saisie.replace(/[\s-]/g, "").toUpperCase();
  const r = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${user.id}::uuid FOR UPDATE`;
    const u = await tx.user.findUniqueOrThrow({ where: { id: user.id } });
    if (!u.totpSecretEnc || Boolean(u.totpEnabledAt) === activation) return "invalide";
    const i = intervalleValide(dechiffrer(u.totpSecretEnc, contexte(u.id)), code);
    if (i !== null) {
      if (u.totpLastStep !== null && i <= u.totpLastStep) return "deja_utilise";
      await tx.user.update({ where: { id: u.id }, data: { totpLastStep: i, ...(activation && { totpEnabledAt: new Date() }) } });
      return "ok";
    }
    if (secours && !activation && /^[0-9A-F]{10}$/.test(code)) {
      const { count } = await tx.recoveryCode.updateMany({ where: { userId: u.id, usedAt: null, codeHash: empreinteCode(code, `secours:${u.id}`) }, data: { usedAt: new Date() } });
      if (count === 1) { await auditer({ auteur: u.id, action: "second_facteur.code_secours_utilise", type: "User", id: u.id }, tx); return "ok"; }
    }
    return "invalide";
  });
  if (r !== "invalide") await oublierEssai(essai.id);
  if (r === "ok") return { ok: true };
  if (r === "deja_utilise") return { ok: false, message: "Ce code a déjà servi. Attendez le prochain code de votre application, puis réessayez." };
  return { ok: false, message: "Ce code n'est pas correct. Vérifiez aussi que l'heure de votre téléphone est réglée automatiquement." };
}

/** Confirmation d'une action sensible par le code du formulaire (champ « _code »). */
export async function exigerCode(user: { id: string; phone: string }, f: FormData) {
  const v = await verifierSecondFacteur(user, String(f.get("_code") ?? ""));
  if (!v.ok) throw new Refus(v.message, "_code");
}

/** Remplace tous les codes de secours. Ils ne sont affichés qu'à cet instant. */
export async function nouveauxCodesSecours(userId: string): Promise<string[]> {
  const codes = Array.from({ length: 8 }, () => randomBytes(5).toString("hex").toUpperCase());
  await db.$transaction([
    db.recoveryCode.deleteMany({ where: { userId } }),
    db.recoveryCode.createMany({ data: codes.map((c) => ({ userId, codeHash: empreinteCode(c, `secours:${userId}`) })) }),
  ]);
  return codes.map((c) => `${c.slice(0, 5)}-${c.slice(5)}`);
}
