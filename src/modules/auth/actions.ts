"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { propre } from "@/lib/texte";
import { normaliserTelephone } from "@/lib/telephone";
import { nouvelleReference } from "@/modules/comptabilite/grand-livre";
import { lireParametres } from "@/modules/parametres/parametres";
import { hacher, verifier } from "./mot-de-passe";
import { envoyerCode } from "./otp";
import { REGLES_MOT_DE_PASSE } from "./regles-mot-de-passe";
import { accueilPour, fermerSession, ouvrirSession } from "./session";
import { reserverEssai } from "./tentatives";

export type EtatFormulaire = { message?: string; erreurs?: Record<string, string>; valeurs?: Record<string, string> };

const texte = (libelle: string, max = 80) => z.string().trim().min(2, `${libelle} : 2 caractères au moins.`).max(max, `${libelle} : trop long.`);
const telephone = z.string().transform(async (v, ctx) => {
  const t = normaliserTelephone(v, (await lireParametres()).pays);
  if (!t) { ctx.addIssue({ code: "custom", message: "Ce numéro ne semble pas correct. Entrez uniquement des chiffres." }); return z.NEVER; }
  return t;
});

const motDePasseValide = z.string().max(200).refine((v) => REGLES_MOT_DE_PASSE.every((r) => r.ok(v)), "Le mot de passe ne respecte pas toutes les conditions.");

const schemaInscription = z.object({
  nom: texte("Nom"),
  prenom: texte("Prénom"),
  telephone,
  email: z.email("Cette adresse e-mail ne semble pas correcte.").max(200).toLowerCase(),
  ville: texte("Ville"),
  quartier: texte("Quartier"),
  motDePasse: motDePasseValide,
  confirmation: z.string(),
  conditions: z.literal("on", "Vous devez accepter les conditions d'utilisation pour continuer."),
}).refine((v) => v.motDePasse === v.confirmation, { path: ["confirmation"], message: "Les deux mots de passe sont différents." });

const CHAMPS = ["nom", "prenom", "telephone", "email", "ville", "quartier"];

export async function inscrire(_: EtatFormulaire, f: FormData): Promise<EtatFormulaire> {
  const brut = Object.fromEntries([...CHAMPS, "motDePasse", "confirmation", "conditions"].map((c) => [c, propre(String(f.get(c) ?? ""))]));
  const valeurs = Object.fromEntries(CHAMPS.map((c) => [c, brut[c]!]));
  const r = await schemaInscription.safeParseAsync(brut);
  if (!r.success) {
    const erreurs: Record<string, string> = {};
    for (const i of r.error.issues) erreurs[String(i.path[0])] ??= i.message;
    return { erreurs, valeurs, message: "Vérifiez les champs signalés en rouge." };
  }
  const d = r.data;
  const passwordHash = await hacher(d.motDePasse);
  let userId: string;
  try {
    userId = await db.$transaction(async (tx) => {
      const u = await tx.user.create({
        data: {
          lastName: d.nom, firstName: d.prenom, phone: d.telephone, email: d.email, city: d.ville, district: d.quartier,
          passwordHash, termsAcceptedAt: new Date(),
          roles: { create: { roleCode: "CLIENT" } },
          borrower: { create: { reference: await nouvelleReference(tx, "CL") } },
          notifications: { create: { title: "Bienvenue", body: "Votre compte est créé. Commencez par une simulation pour estimer votre remboursement.", href: "/client/simuler" } },
        },
      });
      await tx.auditLog.create({ data: { actorId: u.id, action: "compte.cree", entityType: "User", entityId: u.id } });
      return u.id;
    });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002")
      return { valeurs, message: "Un compte utilise déjà ce numéro ou cette adresse e-mail. Essayez de vous connecter." };
    throw e;
  }
  await ouvrirSession(userId);
  const envoi = await envoyerCode({ id: userId, email: d.email, emailVerifiedAt: null }, { objet: "VERIFICATION_EMAIL", reference: d.email });
  redirect(`/client/verification?bienvenue=1${envoi.ok ? "" : "&envoi=echec"}`);
}

export async function connecter(_: EtatFormulaire, f: FormData): Promise<EtatFormulaire> {
  const saisie = String(f.get("telephone") ?? "").slice(0, 40);
  const motDePasse = String(f.get("motDePasse") ?? "").slice(0, 200);
  const valeurs = { telephone: saisie };
  const p = await lireParametres();
  const phone = normaliserTelephone(saisie, p.pays);
  if (!phone || !motDePasse) return { valeurs, message: "Entrez votre numéro de téléphone et votre mot de passe." };

  const u = await db.user.findUnique({ where: { phone }, include: { roles: { include: { role: { include: { permissions: true } } } } } });
  const essai = await reserverEssai(phone, "identifiants", u?.id);
  if ("bloque" in essai) return { valeurs, message: essai.bloque };
  const correct = await verifier(u?.passwordHash, motDePasse);
  const succes = correct && u!.status === "ACTIF";
  if (correct) await db.loginHistory.update({ where: { id: essai.id }, data: { success: succes, reason: succes ? null : "compte_inactif" } });
  if (!correct) return { valeurs, message: "Numéro ou mot de passe incorrect." };
  if (!succes) return { valeurs, message: "Ce compte est suspendu. Contactez le service clientèle." };

  await ouvrirSession(u!.id);
  redirect(accueilPour({ permissions: new Set(u!.roles.flatMap((r) => r.role.permissions.map((x) => x.permissionCode))) }));
}

export async function deconnecter() {
  await fermerSession("deconnexion");
  redirect("/connexion?motif=deconnexion");
}
