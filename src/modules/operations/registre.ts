import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { m, tauxAnnuelMaximal } from "@/finance";
import type { Prisma, RoleCode } from "@/generated/prisma/client";
import { db, type Tx } from "@/lib/db";
import { fcfa, pourcent } from "@/lib/format";
import { estPays, normaliserTelephone, PAYS } from "@/lib/telephone";
import { hacher } from "@/modules/auth/mot-de-passe";
import { POUVOIRS, ROLES, type Pouvoir } from "@/modules/auth/permissions";
import { nouvelleReference } from "@/modules/comptabilite/grand-livre";
import { definir, OperationRefusee, type Definition } from "./definition";
import { OPERATIONS_FINANCIERES } from "./financieres";
import { lireParametres, PARAMETRES } from "@/modules/parametres/parametres";

export { OperationRefusee };

// ───────── Lecture des saisies ─────────

const pct = (max = 100) => z.string().trim().transform((v, ctx) => {
  const n = v.replace(",", ".").replace(/\s|%/g, "");
  if (!/^\d{1,3}(\.\d{1,4})?$/.test(n) || Number(n) > max) { ctx.addIssue({ code: "custom", message: `Entrez un pourcentage entre 0 et ${max}.` }); return z.NEVER; }
  return n;
});
const entier = (min: number, max: number) => z.string().trim().transform((v, ctx) => {
  const n = v.replace(/\s/g, "");
  if (!/^\d{1,12}$/.test(n) || Number(n) < min || Number(n) > max) { ctx.addIssue({ code: "custom", message: `Entrez un nombre entier entre ${min} et ${max}.` }); return z.NEVER; }
  return n;
});
const fraction = (v: string) => m(v).div(100).toString();
const liste = <const V extends readonly [string, ...string[]]>(v: V, min = 0) => z.preprocess((x) => (Array.isArray(x) ? x : x ? [x] : []), z.array(z.enum(v)).min(min, "Choisissez au moins une option."));

const MODES = { FORFAITAIRE: "forfait pour toute la durée", PERIODIQUE: "par mois, sur le capital initial", CAPITAL_RESTANT: "par mois, sur le capital restant" } as const;

const interet = z.object({
  mode: z.enum(["FORFAITAIRE", "PERIODIQUE", "CAPITAL_RESTANT"]), taux: pct(), dureeMin: entier(1, 60), dureeMax: entier(1, 60), montantMin: entier(1, 1e9), montantMax: entier(1, 1e9),
  remboursements: liste(["MENSUALITES", "IN_FINE"], 1), plafond: z.union([z.literal(""), pct(1000)]),
}).refine((v) => Number(v.dureeMin) <= Number(v.dureeMax), { path: ["dureeMax"], message: "La durée maximale doit dépasser la minimale." })
  .refine((v) => Number(v.montantMin) <= Number(v.montantMax), { path: ["montantMax"], message: "Le montant maximal doit dépasser le minimal." });

const CONDITIONS = ["recommandation", "garantie", "dette", "super"] as const;
const NOM_CONDITION = { recommandation: "recommandation ou garantie", garantie: "garantie obligatoire", dette: "reconnaissance de dette", super: "accord du super administrateur" };
const tranches = z.object({ limite1: entier(1, 1e9), limite2: entier(1, 1e9), t1: liste(CONDITIONS), t2: liste(CONDITIONS), t3: liste(CONDITIONS) })
  .refine((v) => Number(v.limite1) < Number(v.limite2), { path: ["limite2"], message: "La deuxième limite doit dépasser la première." });

const BORNES: Partial<Record<keyof typeof PARAMETRES, [number, number]>> = {
  "session.inactivite_minutes": [5, 120], "session.avertissement_minutes": [1, 15], "otp.parrainage_minutes": [5, 1440], "parrainage.codes_par_jour": [1, 200], "parrainage.remise_pourcent": [0, 100], "connexion.essais_max": [3, 10], "connexion.blocage_minutes": [5, 1440],
};
const general = z.object(Object.fromEntries(Object.keys(PARAMETRES).map((k) => {
  const b = BORNES[k as keyof typeof PARAMETRES];
  return [k, b ? entier(...b) : k === "pays" ? z.string().refine((v) => v === "" || estPays(v), "Choisissez un pays de la liste.") : z.string().trim().max(200)];
})) as unknown as Record<keyof typeof PARAMETRES, z.ZodType<string>>).refine((v) => Number(v["session.avertissement_minutes"]) < Number(v["session.inactivite_minutes"]), { path: ["session.avertissement_minutes"], message: "L'avertissement doit précéder la déconnexion." });

const nom = z.string().trim().min(2, "2 caractères au moins.").max(80);
const CODES_ROLE = Object.keys(ROLES) as [RoleCode, ...RoleCode[]], CODES_POUVOIR = Object.keys(POUVOIRS) as [Pouvoir, ...Pouvoir[]];
const compte = z.object({ nom, prenom: nom, telephone: z.string().trim().max(40), email: z.email("Cette adresse e-mail ne semble pas correcte.").max(200).toLowerCase(), ville: nom, quartier: nom, role: z.enum(["SUPER_ADMIN", "ADMIN", "AGENT", "PARRAIN"]) });

// ───────── Aides d'exécution ─────────

async function nouvelleVersion(tx: Tx, table: "interestRule" | "penaltyRule") {
  const t = tx[table] as unknown as { updateMany(a: object): Promise<unknown>; aggregate(a: object): Promise<{ _max: { version: number | null } }> };
  await t.updateMany({ where: { active: true }, data: { active: false } });
  return ((await t.aggregate({ _max: { version: true } }))._max.version ?? 0) + 1;
}

async function profilsPour(tx: Tx, userId: string, roles: RoleCode[]) {
  if (roles.includes("PARRAIN") && !(await tx.referrer.findUnique({ where: { userId } }))) await tx.referrer.create({ data: { userId, reference: await nouvelleReference(tx, "RC") } });
  await tx.referrer.updateMany({ where: { userId }, data: { active: roles.includes("PARRAIN") } });
  if (roles.includes("CLIENT") && !(await tx.borrower.findUnique({ where: { userId } }))) await tx.borrower.create({ data: { userId, reference: await nouvelleReference(tx, "CL") } });
}

async function cibleAutorisee(tx: Tx, userId: string, auteurId: string) {
  if (userId === auteurId) throw new OperationRefusee("Vous ne pouvez pas modifier votre propre accès.");
  if (!(await tx.user.findUnique({ where: { id: userId } }))) throw new OperationRefusee("Ce compte n'existe plus.");
}

async function verifierProprietaire(tx: Tx) {
  if ((await tx.user.count({ where: { status: "ACTIF", roles: { some: { roleCode: "SUPER_ADMIN" } } } })) === 0) throw new OperationRefusee("Il doit toujours rester un super administrateur actif.");
}

const fermer = (tx: Tx, userId: string, raison: string) => tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: raison } });
const qui = async (id: string) => { const u = await db.user.findUnique({ where: { id } }); return u ? `${u.firstName} ${u.lastName}` : "compte inconnu"; };

// ───────── Opérations ─────────

export const OPERATIONS = {
  ...OPERATIONS_FINANCIERES,
  interet: definir({
    titre: "Modifier les intérêts", schema: interet,
    resume(v) {
      const max = tauxAnnuelMaximal({ taux: fraction(v.taux), mode: v.mode, dureeMin: Number(v.dureeMin), dureeMax: Number(v.dureeMax), montant: Math.max(100000, Number(v.montantMin)), remboursements: v.remboursements });
      return [`Taux de ${v.taux} %, ${MODES[v.mode]}`, `Durée de ${v.dureeMin} à ${v.dureeMax} mois`, `Montant de ${fcfa(v.montantMin)} à ${fcfa(v.montantMax)}`, `Remboursement : ${v.remboursements.map((x) => (x === "IN_FINE" ? "en une fois" : "chaque mois")).join(", ")}`,
        `Taux annuel le plus élevé : ${pourcent(max)}`, v.plafond === "" ? "Aucun plafond légal renseigné" : `Plafond légal renseigné : ${v.plafond} %${max.gt(fraction(v.plafond)) ? ". ATTENTION : cette règle le dépasse" : ""}`];
    },
    async executer(tx, v, auteurId) {
      const version = await nouvelleVersion(tx, "interestRule");
      await tx.interestRule.create({ data: { version, mode: v.mode, rate: fraction(v.taux), minMonths: Number(v.dureeMin), maxMonths: Number(v.dureeMax), minAmount: v.montantMin, maxAmount: v.montantMax, repaymentModes: v.remboursements, annualRateCap: v.plafond === "" ? null : fraction(v.plafond), active: true, createdById: auteurId } });
    },
  }),
  penalite: definir({
    titre: "Modifier les pénalités", schema: z.object({ taux: pct(20), periode: entier(1, 31), grace: entier(0, 60), plafond: pct(100) }),
    resume: (v) => [`${v.taux} % par période complète de ${v.periode} jours`, `${v.grace} jours de grâce`, `Maximum : ${v.plafond} % de l'échéance`],
    async executer(tx, v, auteurId) {
      const version = await nouvelleVersion(tx, "penaltyRule");
      await tx.penaltyRule.create({ data: { version, rate: fraction(v.taux), periodDays: Number(v.periode), graceDays: Number(v.grace), capRate: fraction(v.plafond), active: true, createdById: auteurId } });
    },
  }),
  fidelite: definir({
    titre: "Modifier la réduction de fidélité", schema: z.object({ taux: pct(), score: entier(0, 100), prets: entier(0, 100) }),
    resume: (v) => [`Réduction de ${v.taux} % des intérêts`, `Dès ${v.score} points et ${v.prets} prêts soldés`],
    async executer(tx, v) {
      await tx.discountRule.updateMany({ where: { active: true }, data: { active: false } });
      await tx.discountRule.create({ data: { label: "Client fidèle", rate: fraction(v.taux), minScore: Number(v.score), minSettledLoans: Number(v.prets), active: true } });
    },
  }),
  tranches: definir({
    titre: "Modifier les tranches de prêt", schema: tranches,
    resume: (v) => ([["Jusqu'à", v.limite1, v.t1], ["Jusqu'à", v.limite2, v.t2], ["Plus de", v.limite2, v.t3]] as const).map(([a, b, c]) => `${a} ${fcfa(b)} : identité${c.map((x) => `, ${NOM_CONDITION[x]}`).join("")}`),
    async executer(tx, v) {
      const bornes = [["0", v.limite1, v.t1], [String(Number(v.limite1) + 1), v.limite2, v.t2], [String(Number(v.limite2) + 1), null, v.t3]] as const;
      for (const [i, [minAmount, maxAmount, c]] of bornes.entries())
        await tx.loanTier.update({ where: { position: i + 1 }, data: { minAmount, maxAmount, requiresReferral: c.includes("recommandation"), requiresGuarantee: c.includes("garantie"), requiresDebtAcknowledgment: c.includes("dette"), requiresSuperAdmin: c.includes("super") } });
    },
  }),
  general: definir({
    titre: "Modifier les réglages généraux", schema: general,
    resume: (v) => (Object.keys(PARAMETRES) as (keyof typeof PARAMETRES)[]).map((k) => `${PARAMETRES[k].label} : ${k === "pays" && estPays(v[k]) ? PAYS[v[k]][0] : v[k] || "non renseigné"}`),
    async executer(tx, v, auteurId) {
      for (const k of Object.keys(PARAMETRES) as (keyof typeof PARAMETRES)[]) {
        const value = typeof PARAMETRES[k].defaut === "number" ? Number(v[k]) : v[k];
        await tx.systemSetting.upsert({ where: { key: k }, create: { key: k, value, label: PARAMETRES[k].label, updatedById: auteurId }, update: { value, updatedById: auteurId } });
      }
      // Les numéros enregistrés avant le choix du pays reçoivent son indicatif.
      const pays = v.pays;
      if (estPays(pays)) {
        const [, indicatif, longueur] = PAYS[pays];
        await tx.$executeRaw`UPDATE "User" SET "phone" = ${indicatif} || "phone" WHERE length("phone") = ${longueur}`;
      }
    },
  }),
  compte_creer: definir({
    titre: "Créer un compte d'équipe ou de recommandeur", schema: compte,
    resume: (v) => [`${v.prenom} ${v.nom}`, `Rôle : ${ROLES[v.role].label}`, `Téléphone : ${v.telephone}`, `E-mail : ${v.email}`, `${v.ville}, ${v.quartier}`],
    async executer(tx, v) {
      const phone = normaliserTelephone(v.telephone, (await lireParametres()).pays);
      if (!phone) throw new OperationRefusee("Ce numéro de téléphone ne semble pas correct.");
      if (await tx.user.findUnique({ where: { phone } })) throw new OperationRefusee("Un compte utilise déjà ce numéro. Modifiez plutôt son rôle.");
      if (await tx.user.findUnique({ where: { email: v.email } })) throw new OperationRefusee("Un compte utilise déjà cette adresse e-mail.");
      // Aucun mot de passe transmis : la personne choisit le sien avec « Mot de passe oublié ».
      const u = await tx.user.create({ data: { lastName: v.nom, firstName: v.prenom, phone, email: v.email, city: v.ville, district: v.quartier, passwordHash: await hacher(randomBytes(32).toString("base64url")), termsAcceptedAt: new Date(), roles: { create: { roleCode: v.role } } } });
      await profilsPour(tx, u.id, [v.role]);
    },
  }),
  compte_roles: definir({
    titre: "Changer les rôles d'un compte", schema: z.object({ userId: z.uuid(), roles: liste(CODES_ROLE, 1) }), cible: (v) => v.userId,
    resume: async (v) => [await qui(v.userId), `Rôles : ${v.roles.map((r) => ROLES[r as RoleCode].label).join(", ")}`],
    async executer(tx, v, auteurId) {
      await cibleAutorisee(tx, v.userId, auteurId);
      const roles = v.roles as RoleCode[];
      await tx.userRole.deleteMany({ where: { userId: v.userId, roleCode: { notIn: roles } } });
      await tx.userRole.createMany({ data: roles.map((roleCode) => ({ userId: v.userId, roleCode })), skipDuplicates: true });
      // Les pouvoirs confiés accompagnent le rôle d'administrateur : ils disparaissent avec lui.
      if (!roles.includes("ADMIN")) await tx.userPermission.deleteMany({ where: { userId: v.userId } });
      await profilsPour(tx, v.userId, roles);
      await fermer(tx, v.userId, "roles_modifies");
      await verifierProprietaire(tx);
    },
  }),
  compte_pouvoirs: definir({
    titre: "Confier ou retirer des pouvoirs à un administrateur", schema: z.object({ userId: z.uuid(), pouvoirs: liste(CODES_POUVOIR) }), cible: (v) => v.userId,
    resume: async (v) => [await qui(v.userId), v.pouvoirs.length ? `Pouvoirs confiés : ${(v.pouvoirs as Pouvoir[]).map((p) => POUVOIRS[p].label).join(", ")}` : "Tous les pouvoirs supplémentaires sont retirés"],
    async executer(tx, v, auteurId) {
      await cibleAutorisee(tx, v.userId, auteurId);
      const actuels = (await tx.userRole.findMany({ where: { userId: v.userId } })).map((r) => r.roleCode);
      if (!actuels.includes("ADMIN") || actuels.includes("SUPER_ADMIN")) throw new OperationRefusee("Les pouvoirs se confient à un administrateur. Donnez-lui d'abord ce rôle.");
      const choisis = new Set(v.pouvoirs as Pouvoir[]), roles = new Set(actuels), droits: string[] = [];
      for (const [k, p] of Object.entries(POUVOIRS) as [Pouvoir, (typeof POUVOIRS)[Pouvoir]][]) {
        if ("permission" in p) { if (choisis.has(k)) droits.push(p.permission); } else if (choisis.has(k)) roles.add(p.role); else roles.delete(p.role);
      }
      await tx.userRole.deleteMany({ where: { userId: v.userId, roleCode: { notIn: [...roles] } } });
      await tx.userRole.createMany({ data: [...roles].map((roleCode) => ({ userId: v.userId, roleCode })), skipDuplicates: true });
      await tx.userPermission.deleteMany({ where: { userId: v.userId, permissionCode: { notIn: droits } } });
      await tx.userPermission.createMany({ data: droits.map((permissionCode) => ({ userId: v.userId, permissionCode, grantedById: auteurId })), skipDuplicates: true });
      await profilsPour(tx, v.userId, [...roles]);
      // La personne se reconnecte : un pouvoir retiré cesse tout de suite.
      await fermer(tx, v.userId, "pouvoirs_modifies");
    },
  }),
  compte_statut: definir({
    titre: "Suspendre ou réactiver un compte", schema: z.object({ userId: z.uuid(), statut: z.enum(["ACTIF", "SUSPENDU"]) }), cible: (v) => v.userId, urgente: (v) => v.statut === "SUSPENDU",
    resume: async (v) => [await qui(v.userId), v.statut === "ACTIF" ? "Réactiver l'accès" : "Suspendre l'accès et fermer ses sessions"],
    async executer(tx, v, auteurId) {
      await cibleAutorisee(tx, v.userId, auteurId);
      await tx.user.update({ where: { id: v.userId }, data: { status: v.statut } });
      await fermer(tx, v.userId, "statut_modifie");
      await verifierProprietaire(tx);
    },
  }),
  compte_second_facteur: definir({
    titre: "Réinitialiser le second facteur d'un compte", schema: z.object({ userId: z.uuid() }), cible: (v) => v.userId,
    resume: async (v) => [await qui(v.userId), "La personne devra configurer un nouveau téléphone à sa prochaine connexion."],
    async executer(tx, v, auteurId) {
      await cibleAutorisee(tx, v.userId, auteurId);
      await tx.user.update({ where: { id: v.userId }, data: { totpSecretEnc: null, totpEnabledAt: null, totpLastStep: null } });
      await tx.recoveryCode.deleteMany({ where: { userId: v.userId } });
      await fermer(tx, v.userId, "second_facteur_reinitialise");
    },
  }),
} satisfies Record<string, Definition>;

export type CodeOperation = keyof typeof OPERATIONS;
export const estOperation = (v: string): v is CodeOperation => Object.hasOwn(OPERATIONS, v);
export const resumer = async (action: string, payload: Prisma.JsonValue): Promise<string[]> => {
  if (!estOperation(action)) return ["Opération inconnue"];
  const r = OPERATIONS[action].schema.safeParse(payload);
  return r.success ? OPERATIONS[action].resume(r.data) : ["Cette demande n'est plus valable."];
};
