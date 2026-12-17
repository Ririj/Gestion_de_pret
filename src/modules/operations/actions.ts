"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { lireFormulaire, type Etat } from "@/lib/action";
import { auditer } from "@/lib/audit";
import { db, type Tx } from "@/lib/db";
import { propre } from "@/lib/texte";
import { verifierSecondFacteur } from "@/modules/auth/second-facteur";
import { exiger, exigerCompte, origineRequete } from "@/modules/auth/session";
import { estOperation, OperationRefusee, OPERATIONS, type CodeOperation } from "./registre";

type EtatOperation = Etat;
const VALIDITE_MS = 7 * 86_400_000;

async function appliquer(tx: Tx, action: CodeOperation, valeurs: unknown, auteurId: string, motif: string, decideurId = auteurId) {
  // Un changement de réglage à la fois.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(7210)`;
  if ((await OPERATIONS[action].beneficiaire?.(tx, valeurs)) === decideurId) throw new OperationRefusee("Vous ne pouvez pas traiter votre propre dossier.");
  await OPERATIONS[action].executer(tx, valeurs, auteurId, motif);
}

export async function soumettreOperation(_: EtatOperation, f: FormData): Promise<EtatOperation> {
  const s = await exigerCompte();
  const action = String(f.get("_operation") ?? "");
  if (!estOperation(action)) return { message: "Opération inconnue." };
  const proprietaire = s.permissions.has("configuration.gerer"), { delegation } = OPERATIONS[action];
  const delegue = !proprietaire && Boolean(delegation && s.permissions.has(delegation));
  if (!delegue) await exiger(OPERATIONS[action].permission ?? "configuration.gerer");
  const brut = lireFormulaire(f);
  const motif = propre(String(f.get("_motif") ?? "").trim().slice(0, 500));
  const definition = OPERATIONS[action];
  const r = definition.schema.safeParse(brut);
  const erreurs: Record<string, string> = {};
  if (!r.success) for (const i of r.error.issues) erreurs[String(i.path[0])] ??= i.message;
  if (motif.length < 5) erreurs._motif = "Expliquez la raison en quelques mots.";
  if (Object.keys(erreurs).length || !r.success) return { erreurs, valeurs: brut, message: "Vérifiez les champs signalés en rouge." };

  const v = await verifierSecondFacteur(s.user, String(f.get("_code") ?? ""));
  if (!v.ok) return { erreurs: { _code: v.message }, valeurs: brut };

  // Les valeurs d'origine sont conservées : elles seront revérifiées au moment de la validation.
  const payload = brut as Prisma.InputJsonObject;
  const ip = (await origineRequete()).ipAddress;
  const base = { action, payload, reason: motif, requestedById: s.user.id };
  try {
    const attente = await db.$transaction(async (tx) => {
      const autres = await tx.user.count({ where: { id: { not: s.user.id }, status: "ACTIF", totpEnabledAt: { not: null }, roles: { some: { roleCode: "SUPER_ADMIN" } } } });
      // Un administrateur demande ; le super administrateur décide, sauf pour un pouvoir qu'il lui a confié.
      if (!delegue && (!proprietaire || (autres > 0 && !definition.urgente?.(r.data)))) {
        const d = await tx.approvalRequest.create({ data: base });
        await auditer({ auteur: s.user.id, action: `${action}.demande`, type: "ApprovalRequest", id: d.id, details: { motif }, ip }, tx);
        return true;
      }
      await appliquer(tx, action, r.data, s.user.id, motif);
      const d = await tx.approvalRequest.create({ data: { ...base, status: "APPROUVEE", decidedById: s.user.id, decidedAt: new Date(), decisionNote: delegue ? "Pouvoir confié par le super administrateur, confirmé par second facteur" : autres > 0 ? "Mesure urgente" : "Seul super administrateur : confirmée par second facteur" } });
      await auditer({ auteur: s.user.id, action: `${action}.applique`, type: "ApprovalRequest", id: d.id, details: { motif, valeurs: payload }, ip }, tx);
      return false;
    });
    revalidatePath("/", "layout");
    return { succes: attente ? `Demande envoyée. Un ${proprietaire ? "autre " : ""}super administrateur doit la valider.` : "C'est fait. Le changement est enregistré dans le journal d'audit." };
  } catch (e) {
    if (e instanceof OperationRefusee) return { message: e.message, valeurs: brut };
    throw e;
  }
}

export async function deciderOperation(_: EtatOperation, f: FormData): Promise<EtatOperation> {
  const s = await exiger("configuration.gerer");
  const id = z.uuid().safeParse(f.get("_id"));
  const approuver = f.get("_decision") === "approuver";
  const note = propre(String(f.get("_motif") ?? "").trim().slice(0, 500));
  if (!id.success) return { message: "Demande introuvable." };
  if (!approuver && note.length < 5) return { erreurs: { _motif: "Indiquez la raison du rejet." } };
  const d = await db.approvalRequest.findUnique({ where: { id: id.data } });
  if (!d || d.status !== "EN_ATTENTE") return { message: "Cette demande a déjà été traitée." };
  if (approuver && d.requestedById === s.user.id) return { message: "Une autre personne doit valider votre demande." };
  const v = await verifierSecondFacteur(s.user, String(f.get("_code") ?? ""));
  if (!v.ok) return { erreurs: { _code: v.message } };
  const ip = (await origineRequete()).ipAddress;
  try {
    const message = await db.$transaction(async (tx) => {
      const expiree = Date.now() - d.createdAt.getTime() > VALIDITE_MS;
      const statut = expiree ? "EXPIREE" : approuver ? "APPROUVEE" : "REJETEE";
      const { count } = await tx.approvalRequest.updateMany({ where: { id: d.id, status: "EN_ATTENTE" }, data: { status: statut, decidedById: s.user.id, decidedAt: new Date(), decisionNote: note || null } });
      if (count === 0) throw new OperationRefusee("Cette demande a déjà été traitée.");
      if (statut === "APPROUVEE") {
        const permissionCode = estOperation(d.action) ? OPERATIONS[d.action].permission ?? "configuration.gerer" : "";
        const auteur = await tx.user.count({ where: { id: d.requestedById, status: "ACTIF", roles: { some: { role: { permissions: { some: { permissionCode } } } } } } });
        if (!auteur || !estOperation(d.action)) throw new OperationRefusee("L'auteur de cette demande n'a plus les droits nécessaires.");
        const r = OPERATIONS[d.action].schema.safeParse(d.payload);
        if (!r.success) throw new OperationRefusee("Cette demande n'est plus valable.");
        await appliquer(tx, d.action, r.data, d.requestedById, d.reason, s.user.id);
      }
      await auditer({ auteur: s.user.id, action: `${d.action}.${statut.toLowerCase()}`, type: "ApprovalRequest", id: d.id, details: { note, valeurs: d.payload as Prisma.InputJsonObject }, ip }, tx);
      return expiree ? "Cette demande datait de plus de 7 jours : elle a expiré sans être appliquée." : approuver ? "Demande validée et appliquée." : "Demande rejetée.";
    });
    revalidatePath("/", "layout");
    return { succes: message };
  } catch (e) {
    if (e instanceof OperationRefusee) return { message: e.message };
    throw e;
  }
}
