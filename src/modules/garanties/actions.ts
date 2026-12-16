"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { GuaranteeStatus, Prisma } from "@/generated/prisma/client";
import { datePassee, francs, identifiant, Refus, texte, traiter, type Etat } from "@/lib/action";
import { auditer } from "@/lib/audit";
import { db, type Tx } from "@/lib/db";
import { exiger } from "@/modules/auth/session";
import { nouvelleReference } from "@/modules/comptabilite/grand-livre";
import { refuserSonDossier } from "@/modules/demandes/statuts";
import { notifier } from "@/modules/notifications/notifier";

type Garantie = Prisma.GuaranteeGetPayload<{ include: { borrower: true; loan: true } }>;
async function changer(id: string, depuis: GuaranteeStatus[], acteurId: string, note: string, agir: (tx: Tx, g: Garantie) => Promise<Prisma.GuaranteeUncheckedUpdateInput & { status: GuaranteeStatus }>) {
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Guarantee" WHERE "id" = ${id}::uuid FOR UPDATE`;
    const g = await tx.guarantee.findUnique({ where: { id }, include: { borrower: true, loan: true } });
    if (!g) throw new Refus("Cette garantie n'existe pas.");
    refuserSonDossier(g.borrower.userId, acteurId);
    if (!depuis.includes(g.status)) throw new Refus("Cette garantie a changé d'état entre-temps. Actualisez la page.");
    const data = await agir(tx, g);
    await tx.guarantee.update({ where: { id }, data });
    await auditer({ auteur: acteurId, action: `garantie.${data.status.toLowerCase()}`, type: "Guarantee", id, details: { note } }, tx);
  });
  revalidatePath("/admin", "layout"); revalidatePath("/client", "layout");
}

export async function evaluerGarantie(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("prets.approuver");
  return traiter(f, z.object({ id: identifiant, resultat: z.enum(["ACCEPTEE", "REFUSEE"], "Choisissez un résultat."), valeur: francs(0), note: texte(5, 500, "Expliquez votre évaluation.") }), async (v) => {
    if (v.resultat === "ACCEPTEE" && v.valeur === 0) throw new Refus("Une garantie acceptée doit avoir une valeur estimée.", "valeur");
    await changer(v.id, ["A_VERIFIER", "EN_ATTENTE", "ACCEPTEE"], s.user.id, v.note, async (_tx, g) => {
      if (g.loanId) throw new Refus("Le prêt est déjà accordé : l'évaluation ne change plus.");
      return { status: v.resultat, estimatedValue: v.valeur };
    });
    return "Évaluation enregistrée.";
  });
}

export async function deposerGarantie(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("prets.approuver");
  return traiter(f, z.object({ id: identifiant, date: datePassee, etat: texte(5, 300, "Décrivez l'état du bien reçu.") }), async (v) => {
    await changer(v.id, ["ACCEPTEE"], s.user.id, v.etat, async (tx, g) => {
      await tx.receipt.create({ data: { reference: await nouvelleReference(tx, "RE"), type: "DEPOT_GARANTIE", guaranteeId: g.id } });
      await notifier(tx, g.borrower.userId, "Garantie reçue", "Votre reçu de dépôt est disponible. Le bien reste la propriété de son propriétaire.", "/client/garanties");
      return { status: "CONSERVEE", depositedAt: v.date };
    });
    return "Dépôt enregistré. Le reçu est créé.";
  });
}

export async function restituerGarantie(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("prets.approuver");
  return traiter(f, z.object({ id: identifiant, date: datePassee, etat: texte(5, 300, "Décrivez l'état du bien rendu et à qui il est remis.") }), async (v) => {
    await changer(v.id, ["CONSERVEE", "EN_LITIGE"], s.user.id, v.etat, async (tx, g) => {
      if (g.loan && !["SOLDE", "ANNULE"].includes(g.loan.status)) throw new Refus("Le prêt garanti n'est pas encore soldé.");
      if (g.depositedAt && v.date.toISOString().slice(0, 10) < g.depositedAt.toISOString().slice(0, 10)) throw new Refus("La restitution ne peut pas précéder le dépôt.", "date");
      await tx.receipt.create({ data: { reference: await nouvelleReference(tx, "RE"), type: "RESTITUTION_GARANTIE", guaranteeId: g.id } });
      await notifier(tx, g.borrower.userId, "Garantie restituée", "Votre reçu de restitution est disponible.", "/client/garanties");
      return { status: "RESTITUEE", returnedAt: v.date };
    });
    return "Restitution enregistrée. Le reçu est créé.";
  });
}

/** Signale un désaccord. N'entraîne aucune vente ni confiscation. */
export async function signalerLitige(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("prets.approuver");
  return traiter(f, z.object({ id: identifiant, sens: z.enum(["ouvrir", "clore"]), note: texte(10, 500, "Expliquez la situation.") }), async (v) => {
    await changer(v.id, [v.sens === "ouvrir" ? "CONSERVEE" : "EN_LITIGE"], s.user.id, v.note, async () => ({ status: v.sens === "ouvrir" ? "EN_LITIGE" : "CONSERVEE" }));
    return "Situation enregistrée.";
  });
}
