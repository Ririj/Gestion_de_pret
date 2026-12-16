import { appendFile } from "node:fs/promises";

/**
 * Envoi d'e-mails par l'API transactionnelle de Brevo. Code serveur uniquement : la clé vient de `.env` et ne porte jamais le préfixe NEXT_PUBLIC_.
 * `EMAIL_MODE=fichier` ne sert qu'aux essais automatiques, sur `http://localhost` : le message est écrit sur le poste au lieu d'être envoyé.
 */
const API = "https://api.brevo.com/v3/smtp/email";
const DELAI_MS = 10_000;
/** Domaines réservés aux exemples : aucune boîte n'existe, un envoi abîmerait la réputation de l'expéditeur. */
const FICTIF = /@(?:[^@]+\.)?(?:example\.(?:com|net|org)|[^@.]+\.(?:invalid|example|test|localhost))$/i;

export class EmailIndisponible extends Error {}
export type Email = { a: string; sujet: string; texte: string; html: string };

const local = () => /^http:\/\/localhost(:\d+)?$/.test(process.env.APP_URL ?? "");
const modeFichier = () => process.env.EMAIL_MODE === "fichier" && Boolean(process.env.EMAIL_FICHIER) && local();

/** Réglage manquant, ou null si l'envoi est configuré. */
export function reglageManquant(env: Record<string, string | undefined> = process.env): string | null {
  if (env.EMAIL_MODE !== "brevo") return "EMAIL_MODE doit valoir brevo.";
  if (!env.BREVO_API_KEY) return "BREVO_API_KEY est vide.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.BREVO_EXPEDITEUR_EMAIL ?? "")) return "BREVO_EXPEDITEUR_EMAIL doit être l'adresse validée chez Brevo.";
  return null;
}
export const emailConfigure = () => modeFichier() || reglageManquant() === null;

/** Réussit seulement si Brevo a accepté le message. Tout autre cas lève EmailIndisponible. */
export async function envoyerEmail(m: Email): Promise<void> {
  if (modeFichier()) return appendFile(process.env.EMAIL_FICHIER!, `${new Date().toISOString()}\t${m.a}\t${m.texte.replace(/\s+/g, " ")}\n`);
  const manque = reglageManquant();
  if (manque) throw new EmailIndisponible(`Envoi d'e-mails non configuré : ${manque}`);
  if (FICTIF.test(m.a)) throw new EmailIndisponible("Adresse fictive : rien n'a été envoyé.");
  let r: Response;
  try {
    r = await fetch(API, {
      method: "POST", signal: AbortSignal.timeout(DELAI_MS), cache: "no-store",
      headers: { "api-key": process.env.BREVO_API_KEY!, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ sender: { email: process.env.BREVO_EXPEDITEUR_EMAIL, name: process.env.BREVO_EXPEDITEUR_NOM || "Obtenez facilement votre prêt" }, to: [{ email: m.a }], subject: m.sujet, htmlContent: m.html }),
    });
  } catch (e) {
    throw new EmailIndisponible(`Brevo injoignable : ${(e as Error).name}`);
  }
  if (r.status === 201) return;
  const d = (await r.json().catch(() => ({}))) as { code?: string; message?: string };
  throw new EmailIndisponible(`Brevo a refusé l'envoi (${r.status}) : ${d.code ?? "?"} ${d.message ?? ""}`.trim());
}
