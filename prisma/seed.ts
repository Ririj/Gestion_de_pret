/**
 * `npm run db:seed`  : réglages initiaux seulement (rôles, règles, tranches).
 * `npm run db:demo`  : remet la base à zéro et ajoute des personnes et prêts FICTIFS.
 */
import "dotenv/config";
import { randomInt } from "node:crypto";
import { writeFileSync } from "node:fs";
import { calculerEcheancier, jour } from "@/finance";
import { db } from "@/lib/db";
import { hacher } from "@/modules/auth/mot-de-passe";
import { PERMISSIONS, ROLES } from "@/modules/auth/permissions";
import { REGLES_MOT_DE_PASSE } from "@/modules/auth/regles-mot-de-passe";
import { PARAMETRES } from "@/modules/parametres/parametres";
import { enregistrerOperation, nouvelleReference } from "@/modules/comptabilite/grand-livre";
import { TUTORIELS } from "@/modules/contenus/tutoriels";
import { contrat, figer } from "@/modules/contrats/contenu";
import { INCLURE_PRET, situation } from "@/modules/prets/calcul";
import { confirmerPaiement } from "@/modules/tresorerie/paiement";
import { confirmerRemise } from "@/modules/tresorerie/remise";
import type { ApplicationStatus, RoleCode } from "@/generated/prisma/client";

async function reglages() {
  for (const [code, label] of Object.entries(PERMISSIONS)) await db.permission.upsert({ where: { code }, create: { code, label }, update: { label } });
  for (const [code, r] of Object.entries(ROLES) as [RoleCode, (typeof ROLES)[RoleCode]][]) {
    if (await db.role.findUnique({ where: { code } })) continue;
    await db.role.create({ data: { code, label: r.label, description: r.description, permissions: { create: r.permissions.map((permissionCode) => ({ permissionCode })) } } });
  }
  if ((await db.ledgerAccount.count()) === 0)
    await db.ledgerAccount.createMany({
      data: [
        { code: "CAPITAL", label: "Capital apporté", normal: "CREDIT" },
        { code: "CAISSE", label: "Caisse centrale", normal: "DEBIT" },
        { code: "ORANGE_MONEY", label: "Compte Orange Money", normal: "DEBIT" },
        { code: "CAISSE_AGENT", label: "Espèces détenues par les agents", normal: "DEBIT" },
        { code: "CREANCES_CAPITAL", label: "Capital prêté à récupérer", normal: "DEBIT" },
        { code: "PRODUITS_INTERETS", label: "Intérêts encaissés", normal: "CREDIT" },
        { code: "PRODUITS_PENALITES", label: "Pénalités encaissées", normal: "CREDIT" },
      ],
    });
  if ((await db.interestRule.count()) === 0)
    await db.interestRule.create({
      data: { version: 1, mode: "FORFAITAIRE", rate: "0.20", minMonths: 1, maxMonths: 6, minAmount: 10000, maxAmount: 500000, repaymentModes: ["MENSUALITES"], active: true },
    });
  if ((await db.penaltyRule.count()) === 0)
    await db.penaltyRule.create({ data: { version: 1, rate: "0.02", periodDays: 7, graceDays: 3, capRate: "0.10", active: true } });
  if ((await db.discountRule.count()) === 0)
    await db.discountRule.create({ data: { label: "Client fidèle", rate: "0.15", minScore: 85, minSettledLoans: 3, active: true } });
  if ((await db.loanTier.count()) === 0)
    await db.loanTier.createMany({
      data: [
        { position: 1, label: "Petit prêt", minAmount: 0, maxAmount: 100000, requiresReferral: true },
        { position: 2, label: "Prêt intermédiaire", minAmount: 100001, maxAmount: 150000, requiresGuarantee: true },
        { position: 3, label: "Grand prêt", minAmount: 150001, maxAmount: null, requiresGuarantee: true, requiresDebtAcknowledgment: true, requiresSuperAdmin: true },
      ],
    });
  for (const [position, t] of TUTORIELS.entries()) await db.tutorial.upsert({ where: { slug: t.slug }, create: { slug: t.slug, title: t.titre, position, summary: t.resume }, update: { title: t.titre, position, summary: t.resume } });
}

// ───────────────────────── Données fictives ─────────────────────────

const ilYA = (jours: number) => new Date(jour(new Date()).getTime() - jours * 86_400_000 + 10 * 3_600_000);
/** Mot de passe choisi sur un hébergeur (DEMO_MOT_DE_PASSE), sinon tiré au hasard et écrit dans COMPTES_DEMO.txt. */
const CHOISI = process.env.DEMO_MOT_DE_PASSE;
if (CHOISI && CHOISI.length < 24 && !REGLES_MOT_DE_PASSE.every((r) => r.ok(CHOISI))) throw new Error("DEMO_MOT_DE_PASSE : 8 caractères au moins, avec une majuscule, une minuscule et un chiffre, ou 24 caractères aléatoires.");
const motDePasseDemo = () => CHOISI ?? `Demo${randomInt(100000, 999999)}`;

async function personne(p: { nom: string; prenom: string; phone: string; role: RoleCode; mdp: string; ville?: string; quartier?: string; metier?: string; revenu?: number; depuis?: number }) {
  const createdAt = ilYA(p.depuis ?? 200);
  return db.user.create({
    data: {
      lastName: p.nom, firstName: p.prenom, phone: p.phone, email: `${p.phone}@demo.invalid`, emailVerifiedAt: createdAt, city: p.ville ?? "Ville-Exemple", district: p.quartier ?? "Centre",
      passwordHash: p.mdp, termsAcceptedAt: createdAt, isDemo: true, createdAt,
      roles: { create: { roleCode: p.role } },
      borrower: p.role === "CLIENT" ? { create: { reference: await db.$transaction((tx) => nouvelleReference(tx, "CL", createdAt)), profession: p.metier, monthlyIncome: p.revenu, createdAt } } : undefined,
      referrer: p.role === "PARRAIN" ? { create: { reference: await db.$transaction((tx) => nouvelleReference(tx, "RC", createdAt)), createdAt } } : undefined,
    },
    include: { borrower: true, referrer: true },
  });
}

type Pret = { borrowerId: string; capital: number; mois: number; depuis: number; objet: string; paiements: { jours: number; montant?: number }[]; canal?: "ORANGE_MONEY" | "ESPECES"; agentId: string; adminId: string };

async function pret(p: Pret) {
  const [regle, pen] = await Promise.all([db.interestRule.findFirstOrThrow({ where: { active: true } }), db.penaltyRule.findFirstOrThrow({ where: { active: true } })]);
  const debut = ilYA(p.depuis);
  const canal = p.canal ?? "ORANGE_MONEY";
  const e = calculerEcheancier({ capital: p.capital, taux: regle.rate, modeInteret: regle.mode, modeRemboursement: "MENSUALITES", dureeMois: p.mois, dateDepart: debut });

  const client = await db.borrower.findUniqueOrThrow({ where: { id: p.borrowerId }, include: { user: true } });

  // Les données fictives passent par les mêmes fonctions que l'application.
  const loanId = await db.$transaction(async (tx) => {
    const app = await tx.loanApplication.create({
      data: {
        reference: await nouvelleReference(tx, "DM", debut), borrowerId: p.borrowerId, status: "EN_ATTENTE_DECAISSEMENT", currentStep: 10, requestedAmount: p.capital, durationMonths: p.mois, approvedAmount: p.capital, approvedMonths: p.mois,
        repaymentMode: "MENSUALITES", purpose: p.objet, submittedAt: ilYA(p.depuis + 4), decidedAt: ilYA(p.depuis + 2), createdAt: ilYA(p.depuis + 5),
        history: { create: [{ toStatus: "SOUMIS", createdAt: ilYA(p.depuis + 4) }, { fromStatus: "SOUMIS", toStatus: "APPROUVE", changedById: p.adminId, createdAt: ilYA(p.depuis + 2) }] },
      },
    });
    const reference = await nouvelleReference(tx, "CT", debut);
    const loan = await tx.loan.create({
      data: {
        reference: await nouvelleReference(tx, "PR", debut), borrowerId: p.borrowerId, applicationId: app.id, principal: p.capital, createdAt: ilYA(p.depuis + 1),
        terms: { create: { interestRuleId: regle.id, penaltyRuleId: pen.id, interestMode: regle.mode, interestRate: regle.rate, durationMonths: p.mois, repaymentMode: "MENSUALITES", totalInterest: e.interets.toString(), annualRate: e.tauxAnnuel.toString(), penaltyRate: pen.rate, penaltyPeriodDays: pen.periodDays, penaltyGraceDays: pen.graceDays, penaltyCapRate: pen.capRate } },
        contracts: { create: { reference, status: "SIGNE", signedAt: ilYA(p.depuis + 1), createdAt: ilYA(p.depuis + 1), ...figer(contrat({ reference, preteur: { nom: "Prêteur fictif (démonstration)", adresse: "", telephone: "" }, emprunteur: { nom: `${client.user.firstName} ${client.user.lastName}`, naissance: "", adresse: `${client.user.district}, ${client.user.city}`, telephone: client.user.phone }, e, mois: p.mois, modeInteret: regle.mode, taux: regle.rate, penalite: pen, garanties: [] })) } },
      },
    });
    const especes = canal === "ESPECES";
    if (especes) await enregistrerOperation(tx, { type: "VERSEMENT_AGENT", libelle: "Fonds confiés à l'agent (fictif)", date: debut, auteurId: p.adminId, lignes: [{ compte: "CAISSE_AGENT", sens: "DEBIT", montant: p.capital, agentId: p.agentId }, { compte: "CAISSE", sens: "CREDIT", montant: p.capital }] });
    const dec = await tx.disbursement.create({ data: { reference: await nouvelleReference(tx, "DC", debut), loanId: loan.id, channel: canal, amount: p.capital, status: especes ? "PROGRAMMEE" : "EN_ATTENTE", agentId: especes ? p.agentId : null, createdAt: ilYA(p.depuis + 1) } });
    await confirmerRemise(tx, dec.id, { date: debut, externalRef: especes ? undefined : `DEMO.${randomInt(1e8, 1e9)}` }, p.adminId);
    await tx.applicationStatusHistory.updateMany({ where: { applicationId: app.id, toStatus: "DECAISSE" }, data: { createdAt: debut } });
    return loan.id;
  });

  for (const paiement of p.paiements) {
    const date = ilYA(paiement.jours);
    await db.$transaction(async (tx) => {
      const s = situation(await tx.loan.findUniqueOrThrow({ where: { id: loanId }, include: INCLURE_PRET }), date);
      const montant = paiement.montant ?? s.prochaine!.total.toNumber();
      const r = await tx.repayment.create({ data: { reference: await nouvelleReference(tx, "RB", date), loanId, channel: canal, amount: montant, paidAt: date, createdAt: date } });
      await confirmerPaiement(tx, r.id, { montant, date, externalRef: canal === "ORANGE_MONEY" ? `DEMO.${randomInt(1e8, 1e9)}` : undefined, compte: { code: canal === "ESPECES" ? "CAISSE" : "ORANGE_MONEY" } }, p.adminId);
    });
  }
  return db.loan.findUniqueOrThrow({ where: { id: loanId } });
}

async function demonstration() {
  if ((await db.user.count()) > 0) throw new Error("La base contient déjà des comptes. Utilisez « npm run db:demo » pour repartir de zéro.");
  const comptes = ([
    ["Super administrateur", "690000001", "SUPER_ADMIN", "Démo", "Propriétaire"], ["Administrateur", "690000002", "ADMIN", "Démo", "Administration"], ["Agent financier", "690000003", "AGENT", "Démo", "Agent"],
    ["Recommandeur", "690000004", "PARRAIN", "Démo", "Parrain"], ["Cliente (prêt en cours)", "690000010", "CLIENT", "Exemple", "Awa"], ["Client (échéance en retard)", "690000011", "CLIENT", "Exemple", "Moussa"],
    ["Cliente (prêts soldés)", "690000012", "CLIENT", "Exemple", "Nadège"], ["Nouveau client", "690000013", "CLIENT", "Exemple", "Paul"],
  ] as const).map(([titre, phone, role, nom, prenom]) => ({ titre, phone, role, nom, prenom, clair: motDePasseDemo() }));
  const metiers: Record<string, [string, number, string]> = { Awa: ["Commerçante", 140000, "Marché"], Moussa: ["Réparateur de téléphones", 110000, "Gare"], "Nadège": ["Couturière", 180000, "Résidence"], Paul: ["Chauffeur", 95000, "Centre"] };
  const u: Record<string, Awaited<ReturnType<typeof personne>>> = {};
  for (const [i, c] of comptes.entries()) {
    const x = metiers[c.prenom];
    u[c.prenom] = await personne({ nom: c.nom, prenom: c.prenom, phone: c.phone, role: c.role, mdp: await hacher(c.clair), metier: x?.[0], revenu: x?.[1], quartier: x?.[2], depuis: c.prenom === "Paul" ? 2 : 400 - i * 5 });
  }
  const adminId = u["Administration"]!.id, agentId = u["Agent"]!.id, chefId = u["Propriétaire"]!.id;

  await db.$transaction((tx) => enregistrerOperation(tx, {
    type: "APPORT_CAPITAL", libelle: "Apport de départ (fictif)", date: ilYA(390), auteurId: chefId,
    lignes: [{ compte: "ORANGE_MONEY", sens: "DEBIT", montant: 1200000 }, { compte: "CAISSE", sens: "DEBIT", montant: 800000 }, { compte: "CAPITAL", sens: "CREDIT", montant: 2000000 }],
  }));

  const commun = { adminId, agentId };
  const awa = u["Awa"]!.borrower!.id, moussa = u["Moussa"]!.borrower!.id, nadege = u["Nadège"]!.borrower!.id, paul = u["Paul"]!.borrower!.id;
  const pretAwa = await pret({ ...commun, borrowerId: awa, capital: 100000, mois: 4, depuis: 70, objet: "Stock de tissus", paiements: [{ jours: 40 }, { jours: 10 }] });
  await pret({ ...commun, borrowerId: moussa, capital: 90000, mois: 3, depuis: 82, objet: "Outillage", paiements: [{ jours: 52 }] });
  await pret({ ...commun, borrowerId: nadege, capital: 60000, mois: 2, depuis: 330, objet: "Machine à coudre", paiements: [{ jours: 300 }, { jours: 270 }] });
  await pret({ ...commun, borrowerId: nadege, capital: 100000, mois: 3, depuis: 250, objet: "Commande d'uniformes", canal: "ESPECES", paiements: [{ jours: 220 }, { jours: 190 }, { jours: 160 }] });
  const pretNadege = await pret({ ...commun, borrowerId: nadege, capital: 150000, mois: 5, depuis: 45, objet: "Deuxième machine", paiements: [{ jours: 16 }] });

  await db.notification.deleteMany();
  await db.systemSetting.createMany({ data: [{ key: "orange.numero", value: "690000099", label: PARAMETRES["orange.numero"].label }, { key: "orange.titulaire", value: "Compte fictif de démonstration", label: PARAMETRES["orange.titulaire"].label }, { key: "entreprise.nom", value: "Prêteur fictif (démonstration)", label: PARAMETRES["entreprise.nom"].label }] });

  await db.$transaction(async (tx) => {
    const demande = async (borrowerId: string, status: ApplicationStatus, montant: number, mois: number, objet: string, jours: number) =>
      tx.loanApplication.create({ data: { reference: await nouvelleReference(tx, "DM"), borrowerId, status, currentStep: 10, requestedAmount: montant, durationMonths: mois, repaymentMode: "MENSUALITES", purpose: objet, submittedAt: ilYA(jours), createdAt: ilYA(jours), history: { create: { toStatus: "SOUMIS", createdAt: ilYA(jours) } } } });
    await demande(paul, "SOUMIS", 50000, 2, "Réparation du véhicule", 1);
    await tx.guarantee.create({ data: { reference: await nouvelleReference(tx, "GA"), borrowerId: nadege, loanId: pretNadege.id, type: "OBJET_MATERIEL", ownerName: "Nadège Exemple", description: "Machine à coudre industrielle", declaredValue: 220000, estimatedValue: 180000, status: "CONSERVEE", depositedAt: ilYA(46) } });
    await tx.repayment.create({ data: { reference: await nouvelleReference(tx, "RB"), loanId: pretAwa.id, channel: "ORANGE_MONEY", amount: 30000, status: "EN_ATTENTE", senderName: "Awa Exemple", senderPhone: "690000010", externalRef: "DEMO.ATTENTE.01", paidAt: ilYA(0) } });
    await tx.cashAppointment.create({ data: { loanId: pretNadege.id, agentId, city: "Ville-Exemple", district: "Résidence", preferredSlot: "Matin", expectedAmount: 36000, status: "PROGRAMME", scheduledAt: ilYA(-1) } });
    await tx.conversation.create({
      data: { reference: await nouvelleReference(tx, "MS"), borrowerId: awa, category: "REMBOURSEMENT", subject: "Paiement envoyé ce matin", status: "EN_COURS", createdAt: ilYA(0), firstResponseAt: new Date(ilYA(0).getTime() + 1_200_000), assignments: { create: { agentId } },
        messages: { create: [{ authorId: u["Awa"]!.id, body: "Bonjour, j'ai envoyé mon remboursement. Quand sera-t-il confirmé ?", createdAt: ilYA(0) }, { authorId: agentId, body: "Bonjour Awa, nous vérifions la transaction. Vous recevrez une notification.", createdAt: new Date(ilYA(0).getTime() + 1_200_000) }] } },
    });
    await tx.complaint.create({ data: { reference: await nouvelleReference(tx, "RL"), borrowerId: moussa, category: "PENALITE", events: { create: { authorId: u["Moussa"]!.id, status: "OUVERTE" } }, description: "Je souhaite comprendre le calcul de la pénalité affichée.", status: "OUVERTE" } });
    await tx.notification.create({ data: { userId: u["Awa"]!.id, title: "Paiement reçu pour vérification", body: "Nous vérifions votre opération. Consultez le détail dans votre espace.", href: "/client/remboursements" } });
  });
  for (const jours of [300, 200, 90, 30])
    await db.referralOtp.create({ data: { referrerId: u["Parrain"]!.referrer!.id, codeHash: `demo-${jours}`, createdAt: ilYA(jours), expiresAt: new Date(ilYA(jours).getTime() + 900_000), usedAt: jours > 80 ? ilYA(jours) : null, usedByBorrowerId: jours === 300 ? nadege : jours === 200 ? moussa : jours === 90 ? awa : null } });

  await db.publication.createMany({
    data: [
      { type: "OFFRE", title: "Vous souhaitez développer votre commerce ?", body: "Découvrez nos possibilités de financement et estimez votre remboursement avant toute demande.", ctaLabel: "Faire une simulation", ctaHref: "/client/simuler", pinned: true },
      { type: "CONSEIL", title: "Un projet professionnel en préparation ?", body: "Notez le montant nécessaire, la durée et ce que vous pouvez rembourser chaque mois. La simulation vous montre le reste.", ctaLabel: "Faire une simulation", ctaHref: "/client/simuler" },
      { type: "INFORMATION", title: "Client fidèle ? Découvrez vos avantages", body: "Des remboursements réguliers peuvent ouvrir droit à une réduction sur les intérêts d'un prochain prêt, selon les conditions du programme.", ctaLabel: "Voir mon score", ctaHref: "/client/fidelite" },
      { type: "TUTORIEL", title: "Les étapes pour obtenir votre premier prêt", body: "Compte, identité, demande, étude du dossier : chaque demande est examinée par une personne avant toute décision.", ctaLabel: "Voir le centre d'aide", ctaHref: "/client/aide" },
    ].map((p, i) => ({ ...p, type: p.type as "OFFRE", status: "PUBLIEE" as const, publishAt: ilYA(3 + i * 6), createdAt: ilYA(3 + i * 6), authorId: chefId })),
  });
  if (!CHOISI) writeFileSync(process.env.FICHIER_COMPTES ?? "COMPTES_DEMO.txt", `COMPTES DE DÉMONSTRATION — données fictives, ce poste uniquement\nAdresse : http://localhost:3000/connexion\n\n${comptes.map((c) => `${c.titre.padEnd(30)} ${c.phone}   ${c.clair}`).join("\n")}\n`);
}

await reglages();
if (process.argv.includes("--demo")) await demonstration();
console.log("Données prêtes.");
await db.$disconnect();
