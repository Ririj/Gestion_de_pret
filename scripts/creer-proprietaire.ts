/**
 * Crée le premier super administrateur réel, ou réinitialise son second facteur en dernier recours.
 *   npm run creer:proprietaire
 *   npm run creer:proprietaire -- --reinitialiser-second-facteur
 * Avec --depuis-variables (hébergeur sans console) : PROPRIETAIRE_TELEPHONE au format international, _EMAIL, _PRENOM et _NOM.
 * Aucun mot de passe n'est transmis : il se choisit par « Mot de passe oublié », avec un code reçu à cette adresse.
 */
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { auditer } from "@/lib/audit";
import { db } from "@/lib/db";
import { normaliserTelephone, PAYS } from "@/lib/telephone";
import { hacher } from "@/modules/auth/mot-de-passe";
import { REGLES_MOT_DE_PASSE } from "@/modules/auth/regles-mot-de-passe";
import { PARAMETRES } from "@/modules/parametres/parametres";

const rl = createInterface({ input: process.stdin, output: process.stdout });
const demander = async (q: string) => (await rl.question(`${q} : `)).trim();
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const proprietaireExiste = () => db.user.findFirst({ where: { isDemo: false, roles: { some: { roleCode: "SUPER_ADMIN" } } } });

async function depuisVariables() {
  if (await proprietaireExiste()) return console.log("Propriétaire déjà créé.");
  const v = (n: string) => (process.env[`PROPRIETAIRE_${n}`] ?? "").trim();
  const saisie = v("TELEPHONE"), phone = /^(\+|00)/.test(saisie) ? normaliserTelephone(saisie) : null, email = v("EMAIL").toLowerCase();
  const pays = phone && Object.entries(PAYS).find(([, [, indicatif, longueur]]) => phone.startsWith(indicatif) && phone.length === indicatif.length + longueur)?.[0];
  if (!phone || !pays) throw new Error("PROPRIETAIRE_TELEPHONE : numéro international attendu, par exemple +237 suivi de 9 chiffres.");
  if (!EMAIL.test(email) || !v("PRENOM") || !v("NOM")) throw new Error("PROPRIETAIRE_EMAIL, PROPRIETAIRE_PRENOM et PROPRIETAIRE_NOM sont nécessaires.");
  const passwordHash = await hacher(randomBytes(32).toString("base64url"));
  const id = await db.$transaction(async (tx) => {
    // Le pays fixe l'indicatif des numéros : il doit être connu avant la première inscription.
    await tx.systemSetting.upsert({ where: { key: "pays" }, create: { key: "pays", value: pays, label: PARAMETRES.pays.label }, update: {} });
    return (await tx.user.create({ data: { phone, email, firstName: v("PRENOM"), lastName: v("NOM"), city: "", district: "", passwordHash, termsAcceptedAt: new Date(), roles: { create: { roleCode: "SUPER_ADMIN" } } } })).id;
  });
  await auditer({ auteur: id, action: "proprietaire.cree", type: "User", id });
  console.log("Propriétaire créé. Choisissez le mot de passe depuis « Mot de passe oublié ».");
}

const pays = await db.systemSetting.findUnique({ where: { key: "pays" } });

try {
  if (process.argv.includes("--depuis-variables")) await depuisVariables();
  else {
  const phone = normaliserTelephone(await demander("Numéro de téléphone"), typeof pays?.value === "string" ? pays.value : "");
  if (!phone) throw new Error("Numéro incorrect.");
  if (process.argv.includes("--reinitialiser-second-facteur")) {
    const u = await db.user.findFirst({ where: { phone, roles: { some: { roleCode: "SUPER_ADMIN" } } } });
    if (!u) throw new Error("Aucun super administrateur avec ce numéro.");
    await db.$transaction([
      db.user.update({ where: { id: u.id }, data: { totpSecretEnc: null, totpEnabledAt: null, totpLastStep: null } }),
      db.recoveryCode.deleteMany({ where: { userId: u.id } }),
      db.session.updateMany({ where: { userId: u.id, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: "second_facteur_reinitialise" } }),
    ]);
    await auditer({ action: "second_facteur.reinitialise_en_console", type: "User", id: u.id });
    console.log("Second facteur réinitialisé. Connectez-vous pour le configurer de nouveau.");
  } else {
    if (await proprietaireExiste()) throw new Error("Un super administrateur existe déjà. Créez les autres depuis l'administration.");
    const email = (await demander("Adresse e-mail (elle recevra les codes)")).toLowerCase();
    if (!EMAIL.test(email)) throw new Error("Adresse e-mail incorrecte.");
    const [firstName, lastName, city, district] = [await demander("Prénom"), await demander("Nom"), await demander("Ville"), await demander("Quartier")];
    const motDePasse = await demander("Mot de passe (visible à l'écran : vérifiez que vous êtes seul)");
    const manque = REGLES_MOT_DE_PASSE.filter((r) => !r.ok(motDePasse)).map((r) => r.libelle);
    if (manque.length || !firstName || !lastName) throw new Error(`Informations incomplètes. Mot de passe : ${manque.join(", ") || "correct"}.`);
    const u = await db.user.create({ data: { phone, email, firstName, lastName, city, district, passwordHash: await hacher(motDePasse), termsAcceptedAt: new Date(), roles: { create: { roleCode: "SUPER_ADMIN" } } } });
    await auditer({ auteur: u.id, action: "proprietaire.cree", type: "User", id: u.id });
    console.log("Compte créé. Connectez-vous : la configuration du second facteur vous sera demandée.");
  }
  }
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
} finally {
  rl.close();
  await db.$disconnect();
}
