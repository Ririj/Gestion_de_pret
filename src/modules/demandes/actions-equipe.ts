"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { francs, identifiant, Refus, texte, traiter, type Etat } from "@/lib/action";
import { auditer } from "@/lib/audit";
import { propre } from "@/lib/texte";
import { db } from "@/lib/db";
import { exigerCode } from "@/modules/auth/second-facteur";
import { exiger } from "@/modules/auth/session";
import { notifier } from "@/modules/notifications/notifier";
import { annuler, approuver } from "./decision";
import { DOCUMENTS } from "./libelles";
import { changerStatut, refuserSonDossier, verrouillerDemande } from "./statuts";

const actualiser = () => { revalidatePath("/admin", "layout"); revalidatePath("/client", "layout"); };
const motifDe = (f: FormData) => {
  const n = propre(String(f.get("_motif") ?? "").trim().slice(0, 500));
  if (n.length < 5) throw new Refus("Expliquez la raison en quelques mots.", "_motif");
  return n;
};

export async function prendreEnCharge(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("prets.approuver");
  return traiter(f, z.object({ id: identifiant }), async ({ id }) => {
    await db.$transaction(async (tx) => {
      const d = await verrouillerDemande(tx, id);
      refuserSonDossier(d.borrower.userId, s.user.id);
      await changerStatut(tx, d, "EN_EXAMEN", s.user.id);
    });
    actualiser();
    return "Le dossier est à l'étude.";
  });
}

export async function demanderComplement(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("prets.approuver");
  return traiter(f, z.object({ id: identifiant, message: texte(10, 500, "Expliquez au client ce qu'il doit fournir.") }), async ({ id, message }) => {
    await db.$transaction(async (tx) => {
      const d = await verrouillerDemande(tx, id);
      refuserSonDossier(d.borrower.userId, s.user.id);
      await changerStatut(tx, d, "DOCUMENTS_A_COMPLETER", s.user.id, message);
      await notifier(tx, d.borrower.userId, "Votre dossier est à compléter", "Ouvrez votre demande pour voir ce qu'il manque.", `/client/demandes/${id}`);
    });
    actualiser();
    return "Le client est prévenu.";
  });
}

const decision = z.object({ id: identifiant, decision: z.enum(["approuver", "refuser", "renvoyer"]), montant: francs(), mois: z.coerce.number("Indiquez une durée.").int().min(1).max(60), note: texte(10, 500, "Écrivez quelques mots. Le client les lira en cas de refus.") });

export async function deciderDemande(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("prets.approuver");
  return traiter(f, decision, async (v) => {
    await exigerCode(s.user, f);
    const r = await db.$transaction(async (tx) => {
      if (v.decision === "approuver") return (await approuver(tx, v.id, v, { id: s.user.id, permissions: s.permissions })) === "transmis" ? "Votre avis est enregistré. Le super administrateur doit maintenant décider." : "Prêt accordé. Le client choisit comment recevoir son argent, puis signe son contrat.";
      const d = await verrouillerDemande(tx, v.id);
      refuserSonDossier(d.borrower.userId, s.user.id);
      if (d.status === "EN_ATTENTE_VALIDATION" && !s.permissions.has("prets.approuver_superieur")) throw new Refus("Ce dossier attend la décision du super administrateur.");
      if (v.decision === "renvoyer") { await changerStatut(tx, d, "EN_EXAMEN", s.user.id, v.note); return "Dossier renvoyé à l'étude."; }
      await changerStatut(tx, d, "REFUSE", s.user.id, v.note, { decidedAt: new Date(), decisionNote: v.note });
      await notifier(tx, d.borrower.userId, "Réponse à votre demande", "Une décision a été prise sur votre dossier. Ouvrez votre demande pour la consulter.", `/client/demandes/${v.id}`);
      return "Demande refusée. Le client peut lire l'explication.";
    });
    actualiser();
    return r;
  });
}

export async function annulerDossier(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("prets.approuver");
  return traiter(f, z.object({ id: identifiant }), async ({ id }) => {
    const motif = motifDe(f);
    await exigerCode(s.user, f);
    await db.$transaction(async (tx) => {
      const d = await annuler(tx, id, s.user.id, motif);
      refuserSonDossier(d.borrower.userId, s.user.id);
      await notifier(tx, d.borrower.userId, "Votre demande est annulée", "Ouvrez votre demande pour plus de détails, ou contactez-nous.", `/client/demandes/${id}`);
    });
    actualiser();
    return "Dossier annulé.";
  });
}

export async function verifierDocument(_: Etat, f: FormData): Promise<Etat> {
  const s = await exiger("prets.approuver");
  return traiter(f, z.object({ id: identifiant, statut: z.enum(["VALIDE", "REFUSE", "ILLISIBLE", "INCOMPLET"], "Choisissez un résultat."), note: z.string().trim().max(300).default("") }), async (v) => {
    if (v.statut !== "VALIDE" && v.note.length < 5) throw new Refus("Dites au client ce qu'il faut corriger.", "note");
    await db.$transaction(async (tx) => {
      const d = await tx.identityDocument.findUnique({ where: { id: v.id }, include: { borrower: true } });
      if (!d) throw new Refus("Ce document n'existe pas.");
      refuserSonDossier(d.borrower.userId, s.user.id);
      if (await tx.identityDocument.count({ where: { borrowerId: d.borrowerId, type: d.type, createdAt: { gt: d.createdAt } } })) throw new Refus("Le client a envoyé une version plus récente. Actualisez la page.");
      await tx.identityDocument.update({ where: { id: v.id }, data: { status: v.statut, reviewNote: v.note || null, reviewedById: s.user.id, reviewedAt: new Date() } });
      await auditer({ auteur: s.user.id, action: `document.${v.statut.toLowerCase()}`, type: "IdentityDocument", id: v.id, details: { document: d.type, note: v.note } }, tx);
      if (v.statut !== "VALIDE") await notifier(tx, d.borrower.userId, "Un document est à renvoyer", `${DOCUMENTS[d.type]} : ouvrez vos documents pour voir comment le corriger.`, "/client/documents");
    });
    actualiser();
    return "Vérification enregistrée.";
  });
}
