"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { auditer } from "@/lib/audit";
import { db } from "@/lib/db";
import { propre } from "@/lib/texte";
import { normaliserTelephone } from "@/lib/telephone";
import { lireParametres } from "@/modules/parametres/parametres";
import { emailConfigure } from "@/modules/email/email";
import { clientCourant } from "./client";
import { hacher, verifier } from "./mot-de-passe";
import { envoyerCode, messageEnvoi, verifierCode } from "./otp";
import { REGLES_MOT_DE_PASSE } from "./regles-mot-de-passe";
import { nouveauxCodesSecours, verifierSecondFacteur } from "./second-facteur";
import { exigerCompte, exigerConnexion, ouvrirSession } from "./session";
import { oublierEssai, reserverEssai } from "./tentatives";

export type Etat = { message?: string; succes?: string; erreurs?: Record<string, string>; codes?: string[]; etape?: "code"; telephone?: string };

const champ = (f: FormData, nom: string, max = 200) => propre(String(f.get(nom) ?? "").slice(0, max));

function erreursMotDePasse(nouveau: string, confirmation: string): Record<string, string> | null {
  if (!REGLES_MOT_DE_PASSE.every((r) => r.ok(nouveau))) return { nouveau: "Le mot de passe ne respecte pas toutes les conditions." };
  return nouveau === confirmation ? null : { confirmation: "Les deux mots de passe sont différents." };
}

const fermerSessions = (userId: string, raison: string, sauf?: string) =>
  db.session.updateMany({ where: { userId, revokedAt: null, ...(sauf && { id: { not: sauf } }) }, data: { revokedAt: new Date(), revokedReason: raison } });

// ───────── Adresse e-mail ─────────

export async function renvoyerCodeEmail(): Promise<Etat> {
  const { user } = await clientCourant();
  if (user.emailVerifiedAt) return { succes: "Votre adresse e-mail est déjà confirmée." };
  const e = await envoyerCode(user, { objet: "VERIFICATION_EMAIL", reference: user.email ?? "" });
  return e.ok ? { succes: messageEnvoi(e) } : { message: messageEnvoi(e) };
}

export async function confirmerEmail(_: Etat, f: FormData): Promise<Etat> {
  const { user } = await clientCourant();
  if (!user.emailVerifiedAt) {
    if (!user.email || !(await verifierCode(user.id, { objet: "VERIFICATION_EMAIL", reference: user.email }, champ(f, "code", 12)))) return { message: "Ce code n'est pas correct ou a expiré. Vous pouvez en demander un nouveau." };
    // Seule l'adresse qui a reçu le code est confirmée, même si elle change au même instant.
    const { count } = await db.user.updateMany({ where: { id: user.id, email: user.email }, data: { emailVerifiedAt: new Date() } });
    if (!count) return { message: "Votre adresse vient de changer. Demandez un nouveau code." };
    await auditer({ auteur: user.id, action: "email.confirme", type: "User", id: user.id });
  }
  redirect("/client?email=1");
}

// ───────── Mot de passe oublié ─────────

const REINITIALISATION = { objet: "REINITIALISATION_MOT_DE_PASSE", reference: "compte" } as const;

/** Réponse identique et immédiate que le compte existe ou non ; l'envoi se fait après la réponse. */
export async function demanderReinitialisation(_: Etat, f: FormData): Promise<Etat> {
  const saisie = champ(f, "telephone", 40);
  const phone = normaliserTelephone(saisie, (await lireParametres()).pays);
  if (!phone) return { message: "Ce numéro ne semble pas correct. Entrez uniquement des chiffres." };
  // Panne générale : annoncée à tous, sans rien révéler sur l'existence du compte.
  if (!emailConfigure()) return { message: "L'envoi d'e-mails est indisponible pour le moment. Aucun code n'est parti : réessayez plus tard ou contactez le service clientèle.", telephone: saisie };
  after(async () => {
    const u = await db.user.findUnique({ where: { phone }, select: { id: true, email: true, emailVerifiedAt: true, status: true } });
    if (u?.status === "ACTIF") await envoyerCode(u, REINITIALISATION);
  });
  return { etape: "code", telephone: saisie, succes: "Si un compte utilise ce numéro, un code arrive à son adresse e-mail. Il est valable 5 minutes. Rien reçu après deux minutes ? Regardez les courriers indésirables, puis revenez à l'étape précédente." };
}

export async function reinitialiserMotDePasse(_: Etat, f: FormData): Promise<Etat> {
  const saisie = champ(f, "telephone", 40), nouveau = champ(f, "nouveau");
  const base = { etape: "code" as const, telephone: saisie };
  const erreurs = erreursMotDePasse(nouveau, champ(f, "confirmation"));
  if (erreurs) return { ...base, erreurs };
  const phone = normaliserTelephone(saisie, (await lireParametres()).pays);
  const passwordHash = await hacher(nouveau);
  const u = phone ? await db.user.findUnique({ where: { phone } }) : null;
  if (!u || u.status !== "ACTIF" || !(await verifierCode(u.id, REINITIALISATION, champ(f, "code", 12)))) return { ...base, message: "Ce code n'est pas correct ou a expiré." };
  await db.user.update({ where: { id: u.id }, data: { passwordHash, emailVerifiedAt: u.emailVerifiedAt ?? new Date() } });
  await fermerSessions(u.id, "mot_de_passe_reinitialise");
  await auditer({ auteur: u.id, action: "mot_de_passe.reinitialise", type: "User", id: u.id });
  await db.notification.create({ data: { userId: u.id, title: "Mot de passe modifié", body: "Si ce n'était pas vous, contactez immédiatement le service clientèle." } });
  redirect("/connexion?motif=motdepasse");
}

// ───────── Second facteur ─────────

export async function activerSecondFacteur(_: Etat, f: FormData): Promise<Etat> {
  const s = await exigerConnexion();
  if (!s.equipe || s.user.totpEnabledAt) redirect("/double-verification");
  const r = await verifierSecondFacteur(s.user, champ(f, "code", 12), { activation: true });
  if (!r.ok) return { message: r.message };
  const codes = await nouveauxCodesSecours(s.user.id);
  await auditer({ auteur: s.user.id, action: "second_facteur.active", type: "User", id: s.user.id });
  await ouvrirSession(s.user.id, { mfa: true });
  return { codes };
}

export async function passerSecondFacteur(_: Etat, f: FormData): Promise<Etat> {
  const s = await exigerConnexion();
  const r = await verifierSecondFacteur(s.user, champ(f, "code", 20), { secours: true });
  if (!r.ok) return { message: r.message };
  await ouvrirSession(s.user.id, { mfa: true });
  redirect("/admin");
}

export async function regenererCodesSecours(_: Etat, f: FormData): Promise<Etat> {
  const s = await exigerCompte();
  if (!s.equipe) return {};
  const r = await verifierSecondFacteur(s.user, champ(f, "code", 12));
  if (!r.ok) return { message: r.message };
  await auditer({ auteur: s.user.id, action: "second_facteur.codes_secours_remplaces", type: "User", id: s.user.id });
  return { codes: await nouveauxCodesSecours(s.user.id) };
}

// ───────── Compte ─────────

export async function changerMotDePasse(_: Etat, f: FormData): Promise<Etat> {
  const s = await exigerCompte();
  const nouveau = champ(f, "nouveau");
  const erreurs = erreursMotDePasse(nouveau, champ(f, "confirmation"));
  if (erreurs) return { erreurs };
  const essai = await reserverEssai(s.user.phone, "mot_de_passe_actuel", s.user.id);
  if ("bloque" in essai) return { message: essai.bloque };
  const { passwordHash } = await db.user.findUniqueOrThrow({ where: { id: s.user.id }, select: { passwordHash: true } });
  if (!(await verifier(passwordHash, champ(f, "actuel")))) return { erreurs: { actuel: "Ce n'est pas votre mot de passe actuel." } };
  await oublierEssai(essai.id);
  await db.user.update({ where: { id: s.user.id }, data: { passwordHash: await hacher(nouveau) } });
  await fermerSessions(s.user.id, "mot_de_passe_modifie", s.id);
  await auditer({ auteur: s.user.id, action: "mot_de_passe.modifie", type: "User", id: s.user.id });
  revalidatePath("/securite");
  return { succes: "Votre mot de passe est modifié. Vos autres appareils ont été déconnectés." };
}

export async function deconnecterAppareil(f: FormData) {
  const s = await exigerCompte();
  const id = z.uuid().safeParse(f.get("id"));
  // Le propriétaire fait partie de la condition : impossible de fermer la session d'un autre.
  if (id.success) await db.session.updateMany({ where: { id: id.data, userId: s.user.id, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: "revoquee" } });
  revalidatePath("/securite");
}

export async function deconnecterPartout() {
  const s = await exigerCompte();
  await fermerSessions(s.user.id, "deconnexion_generale");
  await auditer({ auteur: s.user.id, action: "sessions.toutes_fermees", type: "User", id: s.user.id });
  redirect("/connexion?motif=deconnexion");
}

const schemaProfil = z.object({
  email: z.email("Cette adresse e-mail ne semble pas correcte.").max(200).toLowerCase(),
  ville: z.string().trim().min(2, "Indiquez votre ville.").max(80),
  quartier: z.string().trim().min(2, "Indiquez votre quartier.").max(80),
});

export async function modifierProfil(_: Etat, f: FormData): Promise<Etat> {
  const { user } = await clientCourant();
  const r = schemaProfil.safeParse({ email: champ(f, "email").trim(), ville: champ(f, "ville"), quartier: champ(f, "quartier") });
  if (!r.success) return { erreurs: Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])) };
  const nouvelle = r.data.email !== user.email;
  if (nouvelle) {
    // Les codes partent à cette adresse : une session laissée ouverte ne doit pas suffire à la détourner.
    const essai = await reserverEssai(user.phone, "mot_de_passe_actuel", user.id);
    if ("bloque" in essai) return { message: essai.bloque };
    const { passwordHash } = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true } });
    if (!(await verifier(passwordHash, champ(f, "motDePasse")))) return { erreurs: { motDePasse: "Entrez votre mot de passe actuel pour changer d'adresse e-mail." } };
    await oublierEssai(essai.id);
  }
  try {
    await db.$transaction([
      db.user.update({ where: { id: user.id }, data: { city: r.data.ville, district: r.data.quartier, ...(nouvelle && { email: r.data.email, emailVerifiedAt: null }) } }),
      ...(nouvelle ? [db.otpCode.updateMany({ where: { userId: user.id, consumedAt: null }, data: { consumedAt: new Date() } })] : []),
    ]);
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return { erreurs: { email: "Cette adresse ne peut pas être utilisée." } };
    throw e;
  }
  await auditer({ auteur: user.id, action: nouvelle ? "email.modifie" : "profil.modifie", type: "User", id: user.id });
  revalidatePath("/client", "layout");
  if (nouvelle) {
    const e = await envoyerCode({ id: user.id, email: r.data.email, emailVerifiedAt: null }, { objet: "VERIFICATION_EMAIL", reference: r.data.email });
    return e.ok ? { succes: `Vos informations sont enregistrées. ${messageEnvoi(e)}` } : { succes: "Vos informations sont enregistrées. Votre nouvelle adresse reste à confirmer.", message: messageEnvoi(e) };
  }
  return { succes: "Vos informations sont enregistrées." };
}
