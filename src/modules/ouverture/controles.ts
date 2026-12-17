import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { db } from "@/lib/db";
import { pourcent } from "@/lib/format";
import { estPays } from "@/lib/telephone";
import { tauxAnnuelMaximal } from "@/finance";
import { reglageManquant } from "@/modules/email/email";
import { lireParametres } from "@/modules/parametres/parametres";

export type Controle = { sujet: string; etat: "ok" | "bloquant" | "attention"; detail: string };
const JOUR = 86_400_000;

/** Dernière sauvegarde vérifiée du dossier, d'après les rapports écrits par scripts/sauvegarde.mjs. */
function derniereSauvegarde(dossier: string, base: string) {
  if (!existsSync(dossier)) return null;
  const dernier = readdirSync(dossier).filter((f) => f.startsWith(`${base}_`) && f.endsWith(".dump.json")).sort().at(-1);
  if (!dernier || !existsSync(path.join(dossier, dernier.slice(0, -5)))) return null;
  return JSON.parse(readFileSync(path.join(dossier, dernier), "utf8")) as { date: string; illisibles: string[] };
}

/** Vérifie que l'application peut recevoir de vrais clients. Lecture seule : rien n'est modifié. */
export async function controlerOuverture(env: Record<string, string | undefined>, maintenant = new Date()): Promise<Controle[]> {
  const r: Controle[] = [];
  const exiger = (sujet: string, ok: boolean, bon: string, manque: string, etat: "bloquant" | "attention" = "bloquant") => r.push({ sujet, etat: ok ? "ok" : etat, detail: ok ? bon : manque });

  const [p, interet, demos, chefs, ecritures] = await Promise.all([
    lireParametres(),
    db.interestRule.findFirst({ where: { active: true } }),
    db.user.count({ where: { isDemo: true } }),
    db.user.findMany({ where: { isDemo: false, status: "ACTIF", roles: { some: { roleCode: "SUPER_ADMIN" } } }, select: { totpEnabledAt: true } }),
    db.ledgerEntry.count(),
  ]);

  exiger("Adresse publique", /^https:\/\/[^/]+$/.test(env.APP_URL ?? ""), env.APP_URL ?? "", "APP_URL doit être une adresse https://, sans barre finale.");
  exiger("Clé de chiffrement", /^[0-9a-f]{64}$/i.test(env.ENCRYPTION_KEY ?? "") && !/^(.)\1+$/.test(env.ENCRYPTION_KEY ?? ""), "Présente. Gardez-en une copie hors du serveur.", "ENCRYPTION_KEY doit contenir 64 caractères hexadécimaux tirés au hasard.");
  const enBase = env.STOCKAGE === "base";
  exiger("Dossier des documents", enBase || (!!env.STORAGE_DIR && existsSync(env.STORAGE_DIR)), enBase ? "Chiffrés dans la base." : env.STORAGE_DIR ?? "", "STORAGE_DIR est absent ou n'existe pas.");
  const manque = reglageManquant(env);
  exiger("Envoi des e-mails", !manque, `Brevo, depuis ${env.BREVO_EXPEDITEUR_EMAIL}. Vérifiez avec : npm run tester:email -- votre@adresse`, `${manque} Sans e-mail, personne ne peut s'inscrire ni signer.`);

  exiger("Comptes fictifs", demos === 0, "Aucun.", `${demos} compte(s) de démonstration dans cette base. Ouvrez avec une base neuve.`);
  exiger("Propriétaire", chefs.length > 0, `${chefs.length} super administrateur(s).`, "Aucun. Lancez : npm run creer:proprietaire");
  if (chefs.length) {
    exiger("Second facteur du propriétaire", chefs.some((c) => c.totpEnabledAt), "Configuré.", "Le propriétaire doit se connecter une première fois.");
    exiger("Seconde validation", chefs.filter((c) => c.totpEnabledAt).length > 1, "Deux personnes peuvent se contrôler.", "Un seul super administrateur : ses opérations sensibles ne sont relues par personne.", "attention");
  }

  exiger("Nom du prêteur", !!p["entreprise.nom"], p["entreprise.nom"], "Obligatoire sur les contrats et les reçus.");
  exiger("Adresse du prêteur", !!p["contact.adresse"], p["contact.adresse"], "Obligatoire sur les contrats.");
  exiger("Pays", estPays(p.pays), p.pays, "À choisir avant la première inscription : il fixe l'indicatif des numéros.");
  exiger("Service clientèle", !!(p["contact.telephone"] || p["contact.email"]), "Contact renseigné.", "Indiquez un téléphone ou un e-mail.");
  exiger("Orange Money", !!p["orange.numero"] && !!p["orange.titulaire"], "Numéro et titulaire renseignés.", "Sans numéro ni titulaire, ce moyen de paiement reste fermé.", "attention");

  if (!interet) r.push({ sujet: "Taux d'intérêt", etat: "bloquant", detail: "Aucune règle active." });
  else {
    const max = tauxAnnuelMaximal({ taux: interet.rate.toString(), mode: interet.mode, dureeMin: interet.minMonths, dureeMax: interet.maxMonths, montant: Math.max(100_000, Number(interet.minAmount)), remboursements: interet.repaymentModes });
    const plafond = interet.annualRateCap?.toString();
    exiger("Taux d'intérêt", !!plafond && max.lte(plafond), `${pourcent(max)} par an au plus, sous le plafond de ${pourcent(plafond ?? "0")}.`,
      plafond ? `Vos conditions atteignent ${pourcent(max)} par an, au-dessus du plafond légal de ${pourcent(plafond)}.` : `Vos conditions atteignent ${pourcent(max)} par an. Renseignez le plafond légal du pays (taux d'usure) dans Paramètres, Intérêts.`);
  }
  exiger("Caisse", ecritures > 0, "Des fonds sont enregistrés.", "Aucun argent enregistré dans Caisse et capital : aucun prêt ne pourra être remis.", "attention");

  const base = new URL(env.DATABASE_URL ?? "postgres://x/x").pathname.slice(1);
  const s = env.SAUVEGARDES_DIR ? derniereSauvegarde(env.SAUVEGARDES_DIR, base) : null;
  const recente = !!s && maintenant.getTime() - new Date(s.date).getTime() < 2 * JOUR;
  exiger("Sauvegarde", recente && !s.illisibles.length, "Vérifiée il y a moins de deux jours.",
    !env.SAUVEGARDES_DIR ? "SAUVEGARDES_DIR n'est pas réglé." : !s ? "Aucune sauvegarde vérifiée trouvée." : !recente ? `La dernière date du ${s.date.slice(0, 10)}.` : `${s.illisibles.length} document(s) illisible(s) dans la dernière sauvegarde.`);
  return r;
}
