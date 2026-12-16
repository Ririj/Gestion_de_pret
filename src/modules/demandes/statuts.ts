import { Refus } from "@/lib/action";
import { auditer } from "@/lib/audit";
import type { Tx } from "@/lib/db";
import type { ApplicationStatus, Prisma } from "@/generated/prisma/client";

const SUITES: Record<ApplicationStatus, ApplicationStatus[]> = {
  BROUILLON: ["SOUMIS", "ANNULE"],
  SOUMIS: ["EN_EXAMEN", "ANNULE"],
  EN_EXAMEN: ["DOCUMENTS_A_COMPLETER", "EN_ATTENTE_VALIDATION", "APPROUVE", "REFUSE", "ANNULE"],
  DOCUMENTS_A_COMPLETER: ["EN_EXAMEN", "ANNULE"],
  EN_ATTENTE_VALIDATION: ["EN_EXAMEN", "APPROUVE", "REFUSE", "ANNULE"],
  APPROUVE: ["CONTRAT_A_SIGNER", "ANNULE"],
  CONTRAT_A_SIGNER: ["EN_ATTENTE_DECAISSEMENT", "ANNULE"],
  EN_ATTENTE_DECAISSEMENT: ["DECAISSE", "ANNULE"],
  // Uniquement par la correction d'une remise enregistrée par erreur.
  DECAISSE: ["EN_ATTENTE_DECAISSEMENT"],
  REFUSE: [],
  ANNULE: [],
};

export async function verrouillerDemande(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT 1 FROM "LoanApplication" WHERE "id" = ${id}::uuid FOR UPDATE`;
  const d = await tx.loanApplication.findUnique({ where: { id }, include: { borrower: { include: { user: true } }, loan: { include: { terms: true } } } });
  if (!d) throw new Refus("Cette demande n'existe pas.");
  return d;
}
export type DemandeVerrouillee = Awaited<ReturnType<typeof verrouillerDemande>>;

/** Seul point de passage d'un statut à l'autre. La demande doit être verrouillée. */
export async function changerStatut(tx: Tx, d: { id: string; status: ApplicationStatus }, vers: ApplicationStatus, auteurId: string, note?: string, data: Prisma.LoanApplicationUncheckedUpdateInput = {}) {
  if (!SUITES[d.status].includes(vers)) throw new Refus("Le dossier a changé d'état entre-temps. Actualisez la page.");
  await tx.loanApplication.update({ where: { id: d.id }, data: { ...data, status: vers } });
  await tx.applicationStatusHistory.create({ data: { applicationId: d.id, fromStatus: d.status, toStatus: vers, note, changedById: auteurId } });
  await auditer({ auteur: auteurId, action: `demande.${vers.toLowerCase()}`, type: "LoanApplication", id: d.id, details: note ? { note } : {} }, tx);
}

/** Personne ne traite son propre dossier, même avec un rôle dans l'équipe. */
export function refuserSonDossier(proprietaireId: string, acteurId: string) {
  if (proprietaireId === acteurId) throw new Refus("Vous ne pouvez pas traiter votre propre dossier.");
}
