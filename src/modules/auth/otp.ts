import "server-only";
import { randomInt } from "node:crypto";
import type { OtpPurpose } from "@/generated/prisma/client";
import { auditer } from "@/lib/audit";
import { empreinteCode } from "@/lib/chiffrement";
import { db } from "@/lib/db";
import { envoyerEmail } from "@/modules/email/email";
import { origineRequete } from "./session";

export const VALIDITE_MIN = 5;
const ESSAIS = 5, DELAI_RENVOI_S = 60, PAR_JOUR = 10;
const OBJETS: Record<OtpPurpose, string> = { VERIFICATION_EMAIL: "confirmer votre adresse e-mail", REINITIALISATION_MOT_DE_PASSE: "choisir un nouveau mot de passe", CONFIRMATION_ESPECES: "confirmer la réception de votre argent", SIGNATURE_CONTRAT: "signer votre contrat" };

/** Opération protégée : son type et l'élément précis (dossier, remise, adresse). Un code ne vaut que pour elle. */
export type Operation = { objet: OtpPurpose; reference: string };
type Destinataire = { id: string; email: string | null; emailVerifiedAt: Date | null };

const contexte = (userId: string, o: Operation) => `otp:${o.objet}:${userId}:${o.reference}`;
// Hors d'une requête (tâche, essai), l'adresse IP est inconnue.
const ip = async () => { try { return (await origineRequete()).ipAddress; } catch { return null; } };
/** Journal de sécurité. Ni le code ni l'adresse complète n'y figurent. */
const journal = async (action: string, userId: string, o: Operation, details: Record<string, string | number> = {}) =>
  auditer({ auteur: userId, action: `otp.${action}`, type: "User", id: userId, ip: await ip(), details: { operation: o.objet, ...(o.objet !== "VERIFICATION_EMAIL" && { reference: o.reference }), ...details } });

export type Envoi = { ok: true } | { ok: false; motif: "attendre"; secondes: number } | { ok: false; motif: "limite" | "indisponible" | "sans_email" | "non_confirme" };

function message(o: Operation, code: string) {
  const texte = `Votre code pour ${OBJETS[o.objet]} : ${code}. Valable ${VALIDITE_MIN} minutes, une seule fois. Ne le communiquez ${o.objet === "CONFIRMATION_ESPECES" ? "à l'agent qu'après avoir compté l'argent" : "à personne"}. Si vous n'avez rien demandé, ignorez ce message.`;
  const [debut, fin] = texte.split(` : ${code}. `) as [string, string];
  const html = `<!doctype html><html lang="fr"><body style="margin:0;padding:24px;background:#f6f4ee;font-family:Arial,sans-serif;color:#1d2b24"><div style="max-width:480px;margin:auto;background:#fff;border-radius:12px;padding:28px"><p style="margin:0 0 16px;font-size:16px">${debut} :</p><p style="margin:0 0 16px;font-size:34px;font-weight:bold;letter-spacing:8px">${code}</p><p style="margin:0;font-size:15px;line-height:1.5">${fin}</p></div></body></html>`;
  return { sujet: "Votre code de vérification", texte, html };
}

/** Crée le code sous verrou, en respectant les limites. Rien n'est envoyé. */
async function creerCode(userId: string, o: Operation): Promise<{ id: string; code: string } | Envoi> {
  const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
  // Verrou par compte : deux demandes simultanées ne contournent pas les limites.
  const r = await db.$transaction(async (tx): Promise<{ id: string } | Envoi> => {
    await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId}::uuid FOR UPDATE`;
    const recents = await tx.otpCode.findMany({ where: { userId, createdAt: { gt: new Date(Date.now() - 86_400_000) } }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
    const attente = recents[0] ? DELAI_RENVOI_S - Math.floor((Date.now() - recents[0].createdAt.getTime()) / 1000) : 0;
    if (attente > 0) return { ok: false, motif: "attendre", secondes: attente };
    if (recents.length >= PAR_JOUR) return { ok: false, motif: "limite" };
    await tx.otpCode.updateMany({ where: { userId, purpose: o.objet, consumedAt: null }, data: { consumedAt: new Date() } });
    return tx.otpCode.create({ data: { userId, purpose: o.objet, reference: o.reference, codeHash: empreinteCode(code, contexte(userId, o)), expiresAt: new Date(Date.now() + VALIDITE_MIN * 60_000) }, select: { id: true } });
  });
  if ("ok" in r) {
    if (!r.ok && r.motif === "limite") await journal("envoi_refuse", userId, o, { motif: "limite" });
    return r;
  }
  return { id: r.id, code };
}

/**
 * Code montré au client connecté, dans son propre espace, qu'il dicte à l'agent. Aucun e-mail :
 * la preuve est la session du client (ouverte avec son mot de passe), pas la boîte aux lettres.
 */
export async function codeAAfficher(userId: string, o: Operation): Promise<{ ok: true; code: string } | Envoi> {
  const r = await creerCode(userId, o);
  if ("ok" in r) return r;
  await journal("affiche", userId, o);
  return { ok: true, code: r.code };
}

export async function envoyerCode(user: Destinataire, o: Operation): Promise<Envoi> {
  if (!user.email) return { ok: false, motif: "sans_email" };
  // Signer ou recevoir de l'argent exige une adresse dont le client a prouvé qu'elle est la sienne.
  if (!user.emailVerifiedAt && (o.objet === "SIGNATURE_CONTRAT" || o.objet === "CONFIRMATION_ESPECES")) return { ok: false, motif: "non_confirme" };
  const r = await creerCode(user.id, o);
  if ("ok" in r) return r;
  const { code } = r;
  try {
    await envoyerEmail({ a: user.email, ...message(o, code) });
  } catch (e) {
    console.error("Envoi du code impossible :", (e as Error).message);
    await db.otpCode.delete({ where: { id: r.id } }); // Un code jamais parti ne doit pas pouvoir servir.
    await journal("envoi_echoue", user.id, o);
    return { ok: false, motif: "indisponible" };
  }
  await journal("envoye", user.id, o);
  return { ok: true };
}

/** Consomme le code. L'essai est compté en base avant la comparaison : des requêtes parallèles ne donnent pas d'essais en plus. */
export async function verifierCode(userId: string, o: Operation, saisie: string): Promise<boolean> {
  const motif = await consommer(userId, o, saisie.replace(/\s/g, ""));
  await journal(motif ? "refuse" : "verifie", userId, o, motif ? { motif } : {});
  return motif === null;
}

/** Renvoie null si le code est bon, sinon la raison du refus. */
async function consommer(userId: string, o: Operation, code: string): Promise<string | null> {
  const otp = await db.otpCode.findFirst({ where: { userId, purpose: o.objet, reference: o.reference, consumedAt: null }, orderBy: { createdAt: "desc" } });
  if (!otp) return "aucun_code";
  const actif = { id: otp.id, consumedAt: null, expiresAt: { gt: new Date() } };
  const { count } = await db.otpCode.updateMany({ where: { ...actif, attempts: { lt: ESSAIS } }, data: { attempts: { increment: 1 } } });
  if (count === 0) return otp.expiresAt <= new Date() ? "expire" : "essais_epuises";
  if (empreinteCode(code, contexte(userId, o)) !== otp.codeHash) return "incorrect";
  return (await db.otpCode.updateMany({ where: actif, data: { consumedAt: new Date() } })).count === 1 ? null : "deja_utilise";
}

export function messageEnvoi(e: Envoi): string {
  if (e.ok) return `Un code vient d'être envoyé par e-mail. Il est valable ${VALIDITE_MIN} minutes. Regardez aussi dans les courriers indésirables.`;
  switch (e.motif) {
    case "attendre": return `Attendez encore ${e.secondes} secondes avant de demander un nouveau code.`;
    case "limite": return "Vous avez demandé trop de codes aujourd'hui. Réessayez demain.";
    case "sans_email": return "Aucune adresse e-mail n'est enregistrée pour ce compte. Ajoutez-la dans le profil.";
    case "non_confirme": return "L'adresse e-mail de ce compte n'est pas encore confirmée.";
    case "indisponible": return "L'e-mail n'a pas pu être envoyé. Aucun code n'est actif : réessayez dans quelques minutes.";
  }
}
