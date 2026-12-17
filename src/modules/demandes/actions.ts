"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { erreursDe, francs, identifiant, lireFormulaire, Refus, texte, traiter, type Etat } from "@/lib/action";
import { auditer } from "@/lib/audit";
import { chiffrer } from "@/lib/chiffrement";
import { propre } from "@/lib/texte";
import { db, type Tx } from "@/lib/db";
import { normaliserTelephone } from "@/lib/telephone";
import { clientCourant } from "@/modules/auth/client";
import { verifier } from "@/modules/auth/mot-de-passe";
import { codeAAfficher, messageEnvoi } from "@/modules/auth/otp";
import { oublierEssai, reserverEssai } from "@/modules/auth/tentatives";
import { origineRequete } from "@/modules/auth/session";
import { nouvelleReference } from "@/modules/comptabilite/grand-livre";
import { empreinteTexte } from "@/modules/contrats/contenu";
import { deposer } from "@/modules/fichiers/stockage";
import { lireParametres } from "@/modules/parametres/parametres";
import { reglesActives, reglesSimulateur } from "@/modules/prets/regles";
import { annuler, demandeEnCours } from "./decision";
import { estSaisie, relire, reponses, schemas } from "./etapes";
import { derniersDocuments, detteDe, PIECES_OBLIGATOIRES, trancheDe } from "./etude";
import { CRENEAUX, DOCUMENTS, GARANTIES, garantieNecessaire, OBJETS, type CodeDocument } from "./libelles";
import { changerStatut, verrouillerDemande } from "./statuts";

const actualiser = () => revalidatePath("/client", "layout");

export async function commencerDemande() {
  const s = await clientCourant();
  const d = await demandeEnCours(s.borrower.id);
  if (d) redirect(d.status === "BROUILLON" ? `/client/demande/etape/${d.currentStep}` : `/client/demandes/${d.id}`);
  const e1 = { adresse: s.borrower.address ?? "", ville: s.user.city, quartier: s.user.district };
  const e2 = { profession: s.borrower.profession ?? "", employeur: s.borrower.employer ?? "" };
  const e3 = s.borrower.monthlyIncome ? { revenu: String(Number(s.borrower.monthlyIncome)) } : {};
  try {
    await db.$transaction(async (tx) => tx.loanApplication.create({ data: { reference: await nouvelleReference(tx, "DM"), borrowerId: s.borrower.id, answers: { e1, e2, e3 } } }));
  } catch (e) {
    // Double clic : l'index unique n'accepte qu'une demande en cours.
    if ((e as { code?: string }).code !== "P2002") throw e;
  }
  redirect("/client/demande/etape/1");
}

async function brouillon() {
  const s = await clientCourant();
  const d = await demandeEnCours(s.borrower.id);
  if (!d || d.status !== "BROUILLON") redirect("/client/demande");
  return { ...s, d };
}

/** Ne garde que les champs prévus pour l'étape. */
async function saisie(f: FormData) {
  const n = Number(f.get("_etape"));
  const regles = await reglesSimulateur();
  if (!estSaisie(n) || !regles) throw new Refus("Étape inconnue.");
  const schema = schemas(regles)[n], brut = lireFormulaire(f);
  const valeurs = Object.fromEntries(Object.keys(schema.shape).map((k) => [k, propre(String(brut[k] ?? "").slice(0, 600))]));
  return { n, schema, valeurs };
}

async function enregistrerReponses(id: string, n: number, valeurs: Record<string, string>, etape?: number) {
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "LoanApplication" WHERE "id" = ${id}::uuid FOR UPDATE`;
    const d = await tx.loanApplication.findUniqueOrThrow({ where: { id } });
    if (d.status !== "BROUILLON") return;
    await tx.loanApplication.update({ where: { id }, data: { answers: { ...reponses(d.answers), [`e${n}`]: valeurs } as Prisma.InputJsonObject, ...(etape && { currentStep: Math.max(d.currentStep, etape) }) } });
  });
}

/** Sauvegarde automatique : garde la saisie telle quelle, sans la déclarer correcte. */
export async function sauverBrouillon(f: FormData) {
  const { d } = await brouillon();
  const { n, valeurs } = await saisie(f);
  await enregistrerReponses(d.id, n, valeurs);
}

export async function validerEtape(_: Etat, f: FormData): Promise<Etat> {
  const { d } = await brouillon();
  const { n, schema, valeurs } = await saisie(f);
  const r = schema.safeParse(valeurs);
  if (!r.success) return { message: "Vérifiez les champs signalés en rouge.", erreurs: erreursDe(r.error), valeurs };
  await enregistrerReponses(d.id, n, valeurs, n + 1);
  redirect(`/client/demande/etape/${n + 1}`);
}

/** Étapes 7 à 9 : rien à saisir pour passer à la suite. */
export async function passerEtape(f: FormData) {
  const { d } = await brouillon();
  const n = Number(f.get("etape"));
  if (![7, 8, 9].includes(n) || d.currentStep < n) redirect("/client/demande");
  await db.loanApplication.updateMany({ where: { id: d.id, status: "BROUILLON", currentStep: { lt: n + 1 } }, data: { currentStep: n + 1 } });
  redirect(`/client/demande/etape/${n + 1}`);
}

export async function envoyerDocument(_: Etat, f: FormData): Promise<Etat> {
  const s = await clientCourant();
  return traiter(f, z.object({ type: z.enum(Object.keys(DOCUMENTS) as [CodeDocument, ...CodeDocument[]]) }), async ({ type }) => {
    if ((await derniersDocuments(db, s.borrower.id)).get(type)?.status === "VALIDE") throw new Refus("Ce document est déjà validé.");
    await deposer(s.user.id, f.get("fichier"), "fichier", (tx, fileId) => tx.identityDocument.create({ data: { borrowerId: s.borrower.id, fileId, type } }), type === "PHOTO_PROFIL" ? "portrait" : "document");
    actualiser();
    return "Document reçu. Il sera vérifié par une personne de l'équipe.";
  });
}

const garantie = z.object({
  type: z.enum(Object.keys(GARANTIES) as [keyof typeof GARANTIES, ...(keyof typeof GARANTIES)[]], "Choisissez un type."),
  proprietaire: texte(3, 120, "Indiquez le nom du propriétaire."),
  description: texte(5, 300, "Décrivez le bien : marque, état, numéro de série…").refine((v) => !/carte\s*(nationale)?\s*d.?\s*identit|\bcni\b|passeport/i.test(v), "Une pièce d'identité ne peut jamais servir de garantie."),
  valeur: francs(1000, 100_000_000),
});

export async function ajouterGarantie(_: Etat, f: FormData): Promise<Etat> {
  const s = await clientCourant();
  return traiter(f, garantie, async (v) => {
    const d = await demandeEnCours(s.borrower.id);
    if (!d || !["BROUILLON", "DOCUMENTS_A_COMPLETER"].includes(d.status)) throw new Refus("Vous ne pouvez plus ajouter de garantie à cette demande.");
    if (d.guarantees.length >= 5) throw new Refus("Cinq garanties au maximum.");
    await deposer(s.user.id, f.get("photo"), "photo", async (tx, fileId) => tx.guarantee.create({
      data: { reference: await nouvelleReference(tx, "GA"), borrowerId: s.borrower.id, applicationId: d.id, type: v.type, ownerName: v.proprietaire, description: v.description, declaredValue: v.valeur, documents: { create: { fileId, isPhoto: true } } },
    }));
    actualiser();
    return "Garantie ajoutée. Elle sera évaluée avec votre dossier.";
  });
}

export async function retirerGarantie(f: FormData) {
  const s = await clientCourant();
  const id = identifiant.safeParse(f.get("id"));
  if (id.success) await db.guarantee.updateMany({ where: { id: id.data, borrowerId: s.borrower.id, status: "A_VERIFIER", application: { status: "BROUILLON" } }, data: { applicationId: null, status: "REFUSEE" } });
  actualiser();
}

/** Contrôles communs à l'envoi et au renvoi d'un dossier. */
async function verifierPieces(tx: Tx, borrowerId: string, demandeId: string, montant: number) {
  const docs = await derniersDocuments(tx, borrowerId);
  const manque = PIECES_OBLIGATOIRES.filter((t) => !docs.has(t) || ["REFUSE", "ILLISIBLE", "INCOMPLET"].includes(docs.get(t)!.status));
  if (manque.length) throw new Refus(`Document à envoyer : ${manque.map((t) => DOCUMENTS[t].toLowerCase()).join(" ; ")}.`);
  const { tranches } = await reglesActives();
  const tranche = trancheDe((await detteDe(tx, borrowerId, demandeId)).plus(montant), tranches);
  const x = await tx.loanApplication.findUniqueOrThrow({ where: { id: demandeId } }), recommande = Boolean(x.referralWaiverNote) || (await tx.referralOtp.count({ where: { usedByBorrowerId: borrowerId } })) > 0;
  if (garantieNecessaire(tranche, recommande) && (await tx.guarantee.count({ where: { applicationId: demandeId, status: { in: ["A_VERIFIER", "EN_ATTENTE", "ACCEPTEE", "CONSERVEE"] } } })) === 0) throw new Refus(tranche!.requiresGuarantee ? "Pour ce montant, ajoutez au moins une garantie." : "Ajoutez une garantie, ou entrez le code d'une personne qui vous recommande.");
}

export async function soumettreDemande(_: Etat, f: FormData): Promise<Etat> {
  const { d, user, borrower } = await brouillon();
  const regles = await reglesSimulateur();
  const r = await traiter(f, z.object({ exact: z.literal("oui", "Cochez cette case pour envoyer votre demande.") }), async () => {
    if (!regles) throw new Refus("Les demandes sont momentanément fermées.");
    await db.$transaction(async (tx) => {
      const x = await verrouillerDemande(tx, d.id);
      const v = relire(x.answers, regles);
      if (!v.ok) throw new Refus(`L'étape ${v.etape} est à compléter.`);
      await verifierPieces(tx, borrower.id, d.id, v.montant);
      const parrainage = await tx.referralOtp.findFirst({ where: { usedByBorrowerId: borrower.id } });
      await tx.borrower.update({ where: { id: borrower.id }, data: { profession: v.profession, employer: v.employeur || null, monthlyIncome: v.revenu, address: v.adresse } });
      await tx.user.update({ where: { id: user.id }, data: { city: v.ville, district: v.quartier } });
      await changerStatut(tx, x, "SOUMIS", user.id, undefined, { requestedAmount: v.montant, durationMonths: v.duree, repaymentMode: v.mode, purpose: OBJETS[v.objet], repaymentCapacity: v.capacite, referralOtpId: parrainage?.id, submittedAt: new Date(), currentStep: 10 });
    });
  });
  if (!r.succes) return r;
  actualiser();
  redirect(`/client/demandes/${d.id}?envoi=1`);
}

/** Une demande du client, jamais celle d'un autre. */
async function maDemande(f: FormData) {
  const s = await clientCourant();
  const id = identifiant.safeParse(f.get("id"));
  const d = id.success ? await db.loanApplication.findFirst({ where: { id: id.data, borrowerId: s.borrower.id }, include: { loan: true } }) : null;
  if (!d) throw new Refus("Cette demande n'existe pas.");
  return { ...s, d };
}

export async function renvoyerDossier(_: Etat, f: FormData): Promise<Etat> {
  return traiter(f, z.object({ id: identifiant }), async () => {
    const { d, user, borrower } = await maDemande(f);
    await db.$transaction(async (tx) => {
      const x = await verrouillerDemande(tx, d.id);
      if (x.status !== "DOCUMENTS_A_COMPLETER") throw new Refus("Ce dossier n'attend pas de complément.");
      await verifierPieces(tx, borrower.id, d.id, Number(x.requestedAmount));
      await changerStatut(tx, x, "EN_EXAMEN", user.id, "Compléments envoyés par le client");
    });
    actualiser();
    return "Merci. Votre dossier est de nouveau à l'étude.";
  });
}

export async function annulerMaDemande(_: Etat, f: FormData): Promise<Etat> {
  return traiter(f, z.object({ id: identifiant, confirme: z.literal("oui", "Cochez cette case pour annuler.") }), async () => {
    const { d, user } = await maDemande(f);
    if (d.status === "EN_ATTENTE_DECAISSEMENT") throw new Refus("Votre contrat est signé. Contactez-nous pour annuler avant la remise de l'argent.");
    await db.$transaction((tx) => annuler(tx, d.id, user.id, "Annulée par le client"));
    actualiser();
    return "Votre demande est annulée.";
  });
}

// ───────── Offre acceptée : réception de l'argent, puis signature ─────────

const reception = z.discriminatedUnion("canal", [
  z.object({ canal: z.literal("ORANGE_MONEY"), titulaire: texte(3, 120, "Indiquez le nom exact du titulaire."), numero: texte(8, 25, "Indiquez le numéro."), numero2: z.string(), garder: z.string().optional() }),
  z.object({ canal: z.literal("ESPECES"), ville: texte(2, 80), quartier: texte(2, 80), contact: texte(8, 25, "Indiquez un numéro."), creneau: z.enum(Object.keys(CRENEAUX) as [keyof typeof CRENEAUX, ...(keyof typeof CRENEAUX)[]], "Choisissez un moment."), precision: z.string().trim().max(200).default("") }),
]);

export async function choisirReception(_: Etat, f: FormData): Promise<Etat> {
  return traiter(f, reception, async (v) => {
    const { d, user, borrower } = await maDemande(f);
    const { pays } = await lireParametres();
    const numero = normaliserTelephone(v.canal === "ORANGE_MONEY" ? v.numero : v.contact, pays);
    if (!numero) throw new Refus("Ce numéro ne semble pas correct.", v.canal === "ORANGE_MONEY" ? "numero" : "contact");
    if (v.canal === "ORANGE_MONEY" && normaliserTelephone(v.numero2, pays) !== numero) throw new Refus("Les deux numéros sont différents.", "numero2");
    await db.$transaction(async (tx) => {
      const x = await verrouillerDemande(tx, d.id);
      if (!x.loan || !["APPROUVE", "CONTRAT_A_SIGNER", "EN_ATTENTE_DECAISSEMENT"].includes(x.status)) throw new Refus("Ce choix n'est plus possible.");
      const { count } = await tx.disbursement.updateMany({ where: { loanId: x.loan.id, status: "EN_ATTENTE" }, data: { status: "ANNULEE" } });
      if (count === 0 && (await tx.disbursement.count({ where: { loanId: x.loan.id, status: { not: "ANNULEE" } } }))) throw new Refus("La remise est déjà en préparation. Contactez-nous pour la modifier.");
      const commun = { reference: await nouvelleReference(tx, "DC"), loanId: x.loan.id, amount: x.loan.principal };
      if (v.canal === "ORANGE_MONEY") {
        const moyen = await tx.paymentMethod.create({ data: { borrowerId: borrower.id, channel: "ORANGE_MONEY", holderName: v.titulaire, numberEnc: chiffrer(numero, `om:${borrower.id}`), numberLast: numero.slice(-2), archivedAt: v.garder === "oui" ? null : new Date() } });
        if (v.garder === "oui") await tx.paymentMethod.updateMany({ where: { borrowerId: borrower.id, id: { not: moyen.id }, archivedAt: null }, data: { archivedAt: new Date() } });
        await tx.disbursement.create({ data: { ...commun, channel: "ORANGE_MONEY", paymentMethodId: moyen.id } });
      } else await tx.disbursement.create({ data: { ...commun, channel: "ESPECES", city: v.ville, district: v.quartier, contactPhone: numero, handoverNote: [CRENEAUX[v.creneau], v.precision].filter(Boolean).join(". ") } });
      await auditer({ auteur: user.id, action: "remise.choix", type: "Loan", id: x.loan.id, details: { canal: v.canal } }, tx);
      if (x.status === "APPROUVE") await changerStatut(tx, x, "CONTRAT_A_SIGNER", user.id);
    });
    actualiser();
    return "Votre choix est enregistré.";
  });
}

/** Code de remise en espèces, affiché au client dans son espace : il le dicte à l'agent après avoir compté l'argent. */
export async function afficherCodeRemise(remise: string): Promise<Etat & { code?: string }> {
  const { user, borrower } = await clientCourant(), id = identifiant.safeParse(remise);
  const r = id.success ? await db.disbursement.findFirst({ where: { id: id.data, channel: "ESPECES", status: "PROGRAMMEE", loan: { borrowerId: borrower.id } }, select: { id: true } }) : null;
  if (!r) return { message: "Aucune remise en espèces n'est prévue pour le moment." };
  const e = await codeAAfficher(user.id, { objet: "CONFIRMATION_ESPECES", reference: r.id });
  return "code" in e ? { code: e.code } : { message: messageEnvoi(e) };
}

export async function signerContrat(_: Etat, f: FormData): Promise<Etat> {
  return traiter(f, z.object({ id: identifiant, lu: z.literal("oui", "Cochez cette case après avoir lu les documents."), motDePasse: z.string().min(1, "Entrez votre mot de passe pour signer.").max(200) }), async ({ motDePasse }) => {
    const { d, user } = await maDemande(f);
    if (d.status !== "CONTRAT_A_SIGNER" || !d.loan) throw new Refus("Il n'y a pas de contrat à signer pour cette demande.");
    // Le mot de passe prouve que c'est le client qui signe, et pas quelqu'un devant une session restée ouverte. Les essais sont comptés comme à la connexion.
    const essai = await reserverEssai(user.phone, "signature", user.id);
    if ("bloque" in essai) throw new Refus(essai.bloque);
    const { passwordHash } = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true } });
    if (!(await verifier(passwordHash, motDePasse))) throw new Refus("Ce mot de passe n'est pas correct.", "motDePasse");
    await oublierEssai(essai.id);
    const ip = (await origineRequete()).ipAddress;
    await db.$transaction(async (tx) => {
      const x = await verrouillerDemande(tx, d.id);
      const signature = { status: "SIGNE" as const, signedAt: new Date(), signedIp: ip };
      const ou = { loanId: x.loan!.id, status: "A_SIGNER" as const };
      const [contrats, dettes] = [await tx.contract.findMany({ where: ou }), await tx.debtAcknowledgment.findMany({ where: ou })];
      if (!contrats.length || [...contrats, ...dettes].some((c) => !c.content || empreinteTexte(c.content) !== c.contentHash)) throw new Refus("Le document n'a pas pu être vérifié. Contactez-nous avant de signer.");
      await tx.contract.updateMany({ where: ou, data: signature });
      await tx.debtAcknowledgment.updateMany({ where: ou, data: signature });
      await auditer({ auteur: user.id, action: "contrat.signe", type: "Loan", id: x.loan!.id, ip, details: { email: user.email, documents: [...contrats, ...dettes].map((c) => `${c.reference}:${c.contentHash}`) } }, tx);
      await changerStatut(tx, x, "EN_ATTENTE_DECAISSEMENT", user.id);
    });
    actualiser();
    return "Contrat signé. Nous préparons la remise de votre argent.";
  });
}
