/**
 * Crée le premier super administrateur réel, ou réinitialise son second facteur en dernier recours.
 *   npm run creer:proprietaire
 *   npm run creer:proprietaire -- --reinitialiser-second-facteur
 */
import "dotenv/config";
import { createInterface } from "node:readline/promises";
import { auditer } from "@/lib/audit";
import { db } from "@/lib/db";
import { normaliserTelephone } from "@/lib/telephone";
import { hacher } from "@/modules/auth/mot-de-passe";
import { REGLES_MOT_DE_PASSE } from "@/modules/auth/regles-mot-de-passe";

const rl = createInterface({ input: process.stdin, output: process.stdout });
const demander = async (q: string) => (await rl.question(`${q} : `)).trim();
const pays = await db.systemSetting.findUnique({ where: { key: "pays" } });

try {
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
    if (await db.user.findFirst({ where: { isDemo: false, roles: { some: { roleCode: "SUPER_ADMIN" } } } })) throw new Error("Un super administrateur existe déjà. Créez les autres depuis l'administration.");
    const email = (await demander("Adresse e-mail (elle recevra les codes)")).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Adresse e-mail incorrecte.");
    const [firstName, lastName, city, district] = [await demander("Prénom"), await demander("Nom"), await demander("Ville"), await demander("Quartier")];
    const motDePasse = await demander("Mot de passe (visible à l'écran : vérifiez que vous êtes seul)");
    const manque = REGLES_MOT_DE_PASSE.filter((r) => !r.ok(motDePasse)).map((r) => r.libelle);
    if (manque.length || !firstName || !lastName) throw new Error(`Informations incomplètes. Mot de passe : ${manque.join(", ") || "correct"}.`);
    const u = await db.user.create({ data: { phone, email, firstName, lastName, city, district, passwordHash: await hacher(motDePasse), termsAcceptedAt: new Date(), roles: { create: { roleCode: "SUPER_ADMIN" } } } });
    await auditer({ auteur: u.id, action: "proprietaire.cree", type: "User", id: u.id });
    console.log("Compte créé. Connectez-vous : la configuration du second facteur vous sera demandée.");
  }
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
} finally {
  rl.close();
  await db.$disconnect();
}
