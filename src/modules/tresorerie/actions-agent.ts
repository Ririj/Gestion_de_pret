"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { francs, identifiant, Refus, texte, traiter, type Etat } from "@/lib/action";
import { auditer } from "@/lib/audit";
import { db } from "@/lib/db";
import { envoyerCode, messageEnvoi, verifierCode } from "@/modules/auth/otp";
import { exiger } from "@/modules/auth/session";
import { nouvelleReference } from "@/modules/comptabilite/grand-livre";
import { deposer } from "@/modules/fichiers/stockage";
import { confirmerPaiement } from "./paiement";
import { confirmerRemise, verifierDossier } from "./remise";

const actualiser = () => { for (const p of ["/admin", "/client", "/agent"]) revalidatePath(p, "layout"); };
const aujourdHui = () => new Date(new Date().toISOString().slice(0, 10));

/** Une mission affectée à cet agent, jamais celle d'un collègue. */
async function maRemise(id: string, agentId: string) {
  const d = await db.disbursement.findFirst({ where: { id, agentId, channel: "ESPECES", status: "PROGRAMMEE" }, include: { loan: { include: { application: true, contracts: true, debtAcks: true, guarantees: true, borrower: { include: { user: true } } } } } });
  if (!d) throw new Refus("Cette mission n'est plus disponible.");
  verifierDossier(d.loan, d.loan.application.conditions);
  return d;
}

export async function envoyerCodeClient(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("espace.agent");
  return traiter(f, z.object({ id: identifiant }), async ({ id }) => {
    const d = await maRemise(id, s.user.id);
    const e = await envoyerCode(d.loan.borrower.user, { objet: "CONFIRMATION_ESPECES", reference: d.id });
    if (!e.ok) throw new Refus(messageEnvoi(e));
    return "Code envoyé au client par e-mail. Demandez-le-lui après avoir compté l'argent ensemble.";
  });
}

export async function remettreEspeces(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("espace.agent");
  return traiter(f, z.object({ id: identifiant, code: texte(6, 8, "Entrez le code reçu par le client.") }), async (v) => {
    const d = await maRemise(v.id, s.user.id);
    if (!(await verifierCode(d.loan.borrower.userId, { objet: "CONFIRMATION_ESPECES", reference: d.id }, v.code))) throw new Refus("Ce code n'est pas correct ou a expiré.", "code");
    const r = await db.$transaction((tx) => confirmerRemise(tx, v.id, { date: aujourdHui() }, s.user.id));
    actualiser();
    return `Remise confirmée par le client. Reçu ${r.reference}.`;
  });
}

/** Sans code : la photo du reçu signé ne suffit pas, l'administration devra confirmer. */
export async function declarerRemise(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("espace.agent");
  return traiter(f, z.object({ id: identifiant }), async ({ id }) => {
    await maRemise(id, s.user.id);
    await deposer(s.user.id, f.get("photo"), "photo", async (tx, proofFileId) => {
      const { count } = await tx.disbursement.updateMany({ where: { id, agentId: s.user.id, status: "PROGRAMMEE" }, data: { status: "EFFECTUEE", completedAt: aujourdHui(), proofFileId } });
      if (!count) throw new Refus("Cette mission n'est plus disponible.");
      await auditer({ auteur: s.user.id, action: "remise.declaree", type: "Disbursement", id }, tx);
    });
    actualiser();
    return "Remise déclarée. L'administration doit la confirmer.";
  });
}

export async function encaisserRendezVous(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("espace.agent");
  return traiter(f, z.object({ id: identifiant, montant: francs(), compte: z.literal("oui", "Confirmez que vous avez compté l'argent.") }), async (v) => {
    const r = await db.$transaction(async (tx) => {
      const { count } = await tx.cashAppointment.updateMany({ where: { id: v.id, agentId: s.user.id, status: "PROGRAMME" }, data: { status: "EFFECTUE" } });
      if (!count) throw new Refus("Cette mission n'est plus disponible.");
      const a = await tx.cashAppointment.findUniqueOrThrow({ where: { id: v.id } });
      const p = await tx.repayment.create({ data: { reference: await nouvelleReference(tx, "RB"), loanId: a.loanId, channel: "ESPECES", amount: v.montant, declaredAmount: a.expectedAmount, paidAt: aujourdHui() } });
      await tx.cashAppointment.update({ where: { id: v.id }, data: { repaymentId: p.id } });
      return confirmerPaiement(tx, p.id, { montant: v.montant, date: aujourdHui(), compte: { code: "CAISSE_AGENT", agentId: s.user.id } }, s.user.id);
    });
    actualiser();
    return `Encaissement enregistré. Reçu ${r.recu.reference}, visible par le client dans son espace.`;
  });
}
