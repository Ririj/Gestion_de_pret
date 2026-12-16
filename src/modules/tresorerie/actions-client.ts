"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { jour, soldeAnticipe } from "@/finance";
import { datePassee, francs, identifiant, referenceOm, Refus, texte, traiter, type Etat } from "@/lib/action";
import { db, type Tx } from "@/lib/db";
import { fcfa } from "@/lib/format";
import { normaliserTelephone } from "@/lib/telephone";
import { clientCourant } from "@/modules/auth/client";
import { nouvelleReference } from "@/modules/comptabilite/grand-livre";
import { CRENEAUX } from "@/modules/demandes/libelles";
import { deposer } from "@/modules/fichiers/stockage";
import { lireParametres } from "@/modules/parametres/parametres";
import { dues, situation } from "@/modules/prets/calcul";
import { verrouillerPret } from "./paiement";

const actualiser = () => { revalidatePath("/client", "layout"); revalidatePath("/admin", "layout"); };

/** Le prêt doit appartenir au client connecté et accepter ce montant à cette date. */
async function monPret(tx: Tx, loanId: string, borrowerId: string, montant: number, date: Date) {
  const p = await verrouillerPret(tx, loanId);
  if (p.borrowerId !== borrowerId || p.status !== "ACTIF") throw new Refus("Ce prêt n'attend pas de paiement.");
  if (p.disbursedAt && date < jour(p.disbursedAt)) throw new Refus("Cette date est antérieure à votre prêt.", "date");
  const { total } = soldeAnticipe(dues(situation(p, date)), jour(date));
  if (total.lt(montant)) throw new Refus(`Ce montant dépasse ce que vous devez à cette date : ${fcfa(total)} pour tout solder.`, "montant");
}

/** Simple déclaration : le solde ne change qu'après vérification par l'équipe. */
export async function declarerPaiement(_: Etat, f: FormData): Promise<Etat> {
  const s = await clientCourant();
  return traiter(f, z.object({ pret: identifiant, montant: francs(), numero: texte(8, 25, "Indiquez le numéro d'envoi."), expediteur: texte(3, 120, "Indiquez le nom de l'expéditeur."), reference: referenceOm, date: datePassee }), async (v) => {
    const numero = normaliserTelephone(v.numero, (await lireParametres()).pays);
    if (!numero) throw new Refus("Ce numéro ne semble pas correct.", "numero");
    const creer = async (tx: Tx, fileId?: string) => {
      await monPret(tx, v.pret, s.borrower.id, v.montant, v.date);
      if ((await tx.repayment.count({ where: { loanId: v.pret, status: { in: ["EN_ATTENTE", "EN_VERIFICATION"] } } })) >= 5) throw new Refus("Vous avez déjà 5 paiements à vérifier. Attendez leur confirmation.");
      const memes = await tx.repayment.findMany({ where: { externalRef: { equals: v.reference, mode: "insensitive" }, status: { notIn: ["REFUSE", "CORRIGE"] } }, include: { loan: true } });
      if (memes.some((x) => x.loan.borrowerId === s.borrower.id)) throw new Refus("Vous avez déjà déclaré cette transaction.", "reference");
      await tx.repayment.create({ data: { reference: await nouvelleReference(tx, "RB"), loanId: v.pret, channel: "ORANGE_MONEY", amount: v.montant, declaredAmount: v.montant, status: memes.length ? "DOUBLON" : "EN_ATTENTE", senderName: v.expediteur, senderPhone: numero, externalRef: v.reference, paidAt: v.date, proofs: fileId ? { create: { fileId } } : undefined } });
    };
    const photo = f.get("preuve");
    if (photo instanceof File && photo.size > 0) await deposer(s.user.id, photo, "preuve", creer);
    else await db.$transaction((tx) => creer(tx));
    actualiser();
    return "Merci. Nous vérifions l'arrivée de l'argent. Votre solde changera après confirmation.";
  });
}

export async function demanderRendezVous(_: Etat, f: FormData): Promise<Etat> {
  const s = await clientCourant();
  return traiter(f, z.object({ pret: identifiant, montant: francs(), ville: texte(2, 80), quartier: texte(2, 80), creneau: z.enum(Object.keys(CRENEAUX) as [keyof typeof CRENEAUX, ...(keyof typeof CRENEAUX)[]], "Choisissez un moment.") }), async (v) => {
    await db.$transaction(async (tx) => {
      await monPret(tx, v.pret, s.borrower.id, v.montant, jour(new Date()));
      if (await tx.cashAppointment.count({ where: { loanId: v.pret, status: { in: ["DEMANDE", "AGENT_AFFECTE", "PROGRAMME"] } } })) throw new Refus("Un rendez-vous est déjà en cours pour ce prêt.");
      await tx.cashAppointment.create({ data: { loanId: v.pret, city: v.ville, district: v.quartier, preferredSlot: CRENEAUX[v.creneau], expectedAmount: v.montant } });
    });
    actualiser();
    return "Votre demande est envoyée. Vous recevrez la date du rendez-vous dans vos notifications.";
  });
}
