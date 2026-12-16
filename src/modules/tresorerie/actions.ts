"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { datePassee, francs, identifiant, referenceOm, Refus, texte, traiter, type Etat } from "@/lib/action";
import { auditer } from "@/lib/audit";
import { db, type Tx } from "@/lib/db";
import { fcfa } from "@/lib/format";
import { exigerCode } from "@/modules/auth/second-facteur";
import { exiger } from "@/modules/auth/session";
import { enregistrerOperation, nouvelleReference, soldeDe, verrouTresorerie } from "@/modules/comptabilite/grand-livre";
import { refuserSonDossier } from "@/modules/demandes/statuts";
import { notifier } from "@/modules/notifications/notifier";
import { confirmerPaiement } from "./paiement";
import { confirmerRemise } from "./remise";

const actualiser = () => { for (const p of ["/admin", "/client", "/agent"]) revalidatePath(p, "layout"); };
const aujourdHui = () => new Date(new Date().toISOString().slice(0, 10));
/** Un formulaire envoyé deux fois porte le même identifiant : la base refuse le second. */
async function sansDoublon<T>(agir: () => Promise<T>): Promise<T> {
  try { return await agir(); } catch (e) {
    if ((e as { code?: string }).code === "P2002") throw new Refus("Cette opération est déjà enregistrée. Actualisez la page pour la voir.");
    throw e;
  }
}
async function agentActif(tx: Tx, id: string) {
  if (!(await tx.user.count({ where: { id, status: "ACTIF", roles: { some: { roleCode: "AGENT" } } } }))) throw new Refus("Cet agent n'est pas actif.", "agent");
}
const rendezVous = z.object({
  id: identifiant, agent: z.uuid("Choisissez un agent."),
  quand: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Choisissez une date et une heure.").transform((v) => new Date(`${v}:00Z`)).refine((d) => d.getTime() > Date.now() - 86_400_000, "Cette date est passée."),
});
const REMISE_MODIFIABLE = ["EN_ATTENTE", "EN_PREPARATION", "AGENT_AFFECTE", "PROGRAMMEE"] as const;
const RDV_MODIFIABLE = ["DEMANDE", "AGENT_AFFECTE", "PROGRAMME"] as const;

/** Prévient l'agent choisi et, en cas de changement, celui qui perd la mission. */
async function prevenirAgents(tx: Tx, nouveau: string, ancien: string | null) {
  await notifier(tx, nouveau, "Une mission vous est confiée", "Consultez le lieu, la date et le client dans votre espace.", "/agent");
  if (ancien && ancien !== nouveau) await notifier(tx, ancien, "Une mission a changé d'agent", "Elle n'est plus dans votre liste.", "/agent");
}

// ───────── Remise de l'argent ─────────

export async function affecterRemise(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("paiements.confirmer");
  return traiter(f, rendezVous, async (v) => {
    await db.$transaction(async (tx) => {
      await agentActif(tx, v.agent);
      const d = await tx.disbursement.findUnique({ where: { id: v.id }, include: { loan: { include: { borrower: true } } } });
      if (!d || d.loan.borrower.userId === v.agent) throw new Refus("Choisissez un autre agent.", "agent");
      refuserSonDossier(d.loan.borrower.userId, s.user.id);
      const { count } = await tx.disbursement.updateMany({ where: { id: v.id, channel: "ESPECES", status: { in: [...REMISE_MODIFIABLE] } }, data: { agentId: v.agent, scheduledAt: v.quand, status: "PROGRAMMEE" } });
      if (!count) throw new Refus("Cette remise ne peut plus être programmée.");
      await auditer({ auteur: s.user.id, action: "remise.programmee", type: "Disbursement", id: v.id, details: { agent: v.agent } }, tx);
      await prevenirAgents(tx, v.agent, d.agentId);
      await notifier(tx, d.loan.borrower.userId, "Rendez-vous fixé", "Un agent est affecté à votre dossier. Consultez la date dans votre espace.", `/client/demandes/${d.loan.applicationId}`);
    });
    actualiser();
    return "Remise programmée. L'agent la voit dans ses missions.";
  });
}

export async function confirmerEnvoiOrange(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("paiements.confirmer");
  return traiter(f, z.object({ id: identifiant, reference: referenceOm, date: datePassee, verifie: z.literal("oui", "Confirmez la vérification avant de continuer.") }), async (v) => {
    await exigerCode(s.user, f);
    const r = await sansDoublon(() => db.$transaction(async (tx) => {
      if (!(await tx.disbursement.count({ where: { id: v.id, channel: "ORANGE_MONEY" } }))) throw new Refus("Cette remise n'est pas prévue par Orange Money.");
      return confirmerRemise(tx, v.id, { date: v.date, externalRef: v.reference }, s.user.id);
    }));
    actualiser();
    return `Remise enregistrée. Le prêt est actif. Reçu ${r.reference}.`;
  });
}

/** Remise en espèces prouvée par une photo : une deuxième personne, dans l'équipe, la confirme. */
export async function validerRemiseEspeces(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("paiements.confirmer");
  return traiter(f, z.object({ id: identifiant }), async (v) => {
    await exigerCode(s.user, f);
    const r = await db.$transaction(async (tx) => {
      const d = await tx.disbursement.findUnique({ where: { id: v.id } });
      if (d?.status !== "EFFECTUEE" || !d.completedAt) throw new Refus("L'agent n'a pas encore déclaré cette remise.");
      if (d.agentId === s.user.id) throw new Refus("Une autre personne doit confirmer votre remise.");
      return confirmerRemise(tx, v.id, { date: d.completedAt }, s.user.id);
    });
    actualiser();
    return `Remise confirmée. Le prêt est actif. Reçu ${r.reference}.`;
  });
}

/** Déclaration d'un agent que le client ou la photo contredit : la mission reprend, rien n'est comptabilisé. */
export async function rejeterDeclaration(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("paiements.confirmer");
  return traiter(f, z.object({ id: identifiant, note: texte(10, 300, "Expliquez pourquoi la preuve n'est pas retenue.") }), async (v) => {
    await db.$transaction(async (tx) => {
      const { count } = await tx.disbursement.updateMany({ where: { id: v.id, status: "EFFECTUEE" }, data: { status: "PROGRAMMEE", completedAt: null } });
      if (!count) throw new Refus("Cette remise n'attend pas de confirmation.");
      const d = await tx.disbursement.findUniqueOrThrow({ where: { id: v.id }, include: { loan: { include: { borrower: true } } } });
      refuserSonDossier(d.loan.borrower.userId, s.user.id);
      await auditer({ auteur: s.user.id, action: "remise.declaration_rejetee", type: "Disbursement", id: v.id, details: { note: v.note } }, tx);
    });
    actualiser();
    return "Déclaration rejetée. La mission est de nouveau ouverte.";
  });
}

export async function renvoyerChoixRemise(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("paiements.confirmer");
  return traiter(f, z.object({ id: identifiant, note: texte(10, 300, "Dites au client ce qu'il faut corriger.") }), async (v) => {
    await db.$transaction(async (tx) => {
      const { count } = await tx.disbursement.updateMany({ where: { id: v.id, status: { in: [...REMISE_MODIFIABLE] } }, data: { status: "ANNULEE" } });
      if (!count) throw new Refus("Cette remise ne peut plus être modifiée.");
      const d = await tx.disbursement.findUniqueOrThrow({ where: { id: v.id }, include: { loan: { include: { borrower: true } } } });
      refuserSonDossier(d.loan.borrower.userId, s.user.id);
      await auditer({ auteur: s.user.id, action: "remise.renvoyee", type: "Disbursement", id: v.id, details: { note: v.note } }, tx);
      await notifier(tx, d.loan.borrower.userId, "Réception de votre argent : à corriger", v.note, `/client/demandes/${d.loan.applicationId}`);
    });
    actualiser();
    return "Le client doit refaire son choix.";
  });
}

// ───────── Remboursements ─────────

const traitement = z.object({ id: identifiant, decision: z.enum(["CONFIRME", "EN_VERIFICATION", "REFUSE", "DOUBLON", "INTROUVABLE"]), montant: francs(), date: datePassee, reference: referenceOm, note: z.string().trim().max(300).default(""), verifie: z.string().optional() });

export async function traiterPaiement(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("paiements.confirmer");
  return traiter(f, traitement, async (v) => {
    if (v.decision === "CONFIRME") {
      if (v.verifie !== "oui") throw new Refus("Vérifiez d'abord l'arrivée de l'argent sur le compte Orange Money, puis cochez cette case.", "verifie");
      const r = await sansDoublon(() => db.$transaction((tx) => confirmerPaiement(tx, v.id, { montant: v.montant, date: v.date, externalRef: v.reference, compte: { code: "ORANGE_MONEY" } }, s.user.id)));
      actualiser();
      return `Paiement confirmé. Reçu ${r.recu.reference}.${r.cloture ? " Le prêt est soldé." : ""}`;
    }
    if (v.decision !== "EN_VERIFICATION" && v.note.length < 5) throw new Refus("Expliquez la raison au client.", "note");
    await db.$transaction(async (tx) => {
      const r = await tx.repayment.findUnique({ where: { id: v.id }, include: { loan: { include: { borrower: true } } } });
      if (!r) throw new Refus("Ce paiement n'existe pas.");
      refuserSonDossier(r.loan.borrower.userId, s.user.id);
      const { count } = await tx.repayment.updateMany({ where: { id: v.id, status: { in: ["EN_ATTENTE", "EN_VERIFICATION", "DOUBLON", "INTROUVABLE"] } }, data: { status: v.decision, reviewNote: v.note || null } });
      if (!count) throw new Refus("Ce paiement a déjà été traité.");
      await auditer({ auteur: s.user.id, action: `paiement.${v.decision.toLowerCase()}`, type: "Repayment", id: v.id, details: { note: v.note } }, tx);
      if (v.decision !== "EN_VERIFICATION") await notifier(tx, r.loan.borrower.userId, "Votre paiement n'a pas été confirmé", "Ouvrez vos remboursements pour connaître la raison.", "/client/remboursements");
    });
    actualiser();
    return "Décision enregistrée. Le solde du prêt n'a pas changé.";
  });
}

export async function encaisserAuBureau(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("paiements.confirmer");
  return traiter(f, z.object({ jeton: identifiant, pret: identifiant, montant: francs(), compte: z.literal("oui", "Confirmez que vous avez compté l'argent.") }), async (v) => {
    const r = await sansDoublon(() => db.$transaction(async (tx) => {
      const p = await tx.repayment.create({ data: { id: v.jeton, reference: await nouvelleReference(tx, "RB"), loanId: v.pret, channel: "ESPECES", amount: v.montant, paidAt: aujourdHui() } });
      return confirmerPaiement(tx, p.id, { montant: v.montant, date: aujourdHui(), compte: { code: "CAISSE" } }, s.user.id);
    }));
    actualiser();
    return `Encaissement enregistré. Reçu ${r.recu.reference}.`;
  });
}

export async function affecterRendezVous(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("paiements.confirmer");
  return traiter(f, rendezVous, async (v) => {
    await db.$transaction(async (tx) => {
      await agentActif(tx, v.agent);
      const a = await tx.cashAppointment.findUnique({ where: { id: v.id }, include: { loan: { include: { borrower: true } } } });
      if (!a || a.loan.borrower.userId === v.agent) throw new Refus("Choisissez un autre agent.", "agent");
      const { count } = await tx.cashAppointment.updateMany({ where: { id: v.id, status: { in: [...RDV_MODIFIABLE] } }, data: { agentId: v.agent, scheduledAt: v.quand, status: "PROGRAMME" } });
      if (!count) throw new Refus("Ce rendez-vous ne peut plus être modifié.");
      await auditer({ auteur: s.user.id, action: "rendez_vous.programme", type: "CashAppointment", id: v.id, details: { agent: v.agent } }, tx);
      await prevenirAgents(tx, v.agent, a.agentId);
      await notifier(tx, a.loan.borrower.userId, "Rendez-vous fixé", "Un agent est affecté. Consultez la date dans vos remboursements.", "/client/remboursements");
    });
    actualiser();
    return "Rendez-vous programmé.";
  });
}

export async function annulerRendezVous(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("paiements.confirmer");
  return traiter(f, z.object({ id: identifiant, note: texte(5, 300, "Expliquez la raison.") }), async (v) => {
    await db.$transaction(async (tx) => {
      const { count } = await tx.cashAppointment.updateMany({ where: { id: v.id, status: { in: [...RDV_MODIFIABLE] } }, data: { status: "ANNULE" } });
      if (!count) throw new Refus("Ce rendez-vous ne peut plus être annulé.");
      const a = await tx.cashAppointment.findUniqueOrThrow({ where: { id: v.id }, include: { loan: { include: { borrower: true } } } });
      await auditer({ auteur: s.user.id, action: "rendez_vous.annule", type: "CashAppointment", id: v.id, details: { note: v.note } }, tx);
      await notifier(tx, a.loan.borrower.userId, "Rendez-vous annulé", v.note, "/client/remboursements");
    });
    actualiser();
    return "Rendez-vous annulé.";
  });
}

// ───────── Espèces confiées aux agents ─────────

export async function mouvementAgent(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("paiements.confirmer");
  return traiter(f, z.object({ jeton: identifiant, agent: z.uuid("Choisissez un agent."), sens: z.enum(["confier", "recevoir"]), montant: francs() }), async (v) => {
    await exigerCode(s.user, f);
    if (v.agent === s.user.id) throw new Refus("Une autre personne doit enregistrer ce mouvement.", "agent");
    await sansDoublon(() => db.$transaction(async (tx) => {
      await verrouTresorerie(tx);
      const agent = await tx.user.findUnique({ where: { id: v.agent } });
      if (!agent) throw new Refus("Cet agent n'existe pas.", "agent");
      const confier = v.sens === "confier";
      if (confier) await agentActif(tx, v.agent);
      const solde = confier ? await soldeDe(tx, "CAISSE") : await soldeDe(tx, "CAISSE_AGENT", v.agent);
      if (solde.lt(v.montant)) throw new Refus(`${confier ? "La caisse contient" : "Cet agent détient"} ${fcfa(solde)}.`, "montant");
      await enregistrerOperation(tx, {
        id: v.jeton, type: "VERSEMENT_AGENT", libelle: confier ? `Fonds confiés à ${agent.firstName} ${agent.lastName}` : `Versement de ${agent.firstName} ${agent.lastName}`, date: new Date(), auteurId: s.user.id,
        lignes: [{ compte: "CAISSE_AGENT", sens: confier ? "DEBIT" : "CREDIT", montant: v.montant, agentId: v.agent }, { compte: "CAISSE", sens: confier ? "CREDIT" : "DEBIT", montant: v.montant }],
      });
      await auditer({ auteur: s.user.id, action: `caisse.${v.sens}`, type: "User", id: v.agent }, tx);
    }));
    actualiser();
    return "Mouvement enregistré.";
  });
}
