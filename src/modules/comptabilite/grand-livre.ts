import type { Tx } from "@/lib/db";
import { db } from "@/lib/db";
import { m, ZERO, type Montant, type Valeur } from "@/finance/montant";
import type { LedgerAccountCode, TransactionType } from "@/generated/prisma/client";

type Ligne = { compte: LedgerAccountCode; sens: "DEBIT" | "CREDIT"; montant: Valeur; /** Obligatoire pour CAISSE_AGENT : qui détient les espèces. */ agentId?: string };

type Operation = {
  /** Identifiant fourni par le formulaire : un double envoi est refusé par la base. */
  id?: string;
  type: TransactionType;
  libelle: string;
  date: Date;
  lignes: Ligne[];
  loanId?: string;
  disbursementId?: string;
  repaymentId?: string;
  auteurId?: string;
  annule?: string;
};

export async function nouvelleReference(tx: Tx, prefixe: string, date = new Date()): Promise<string> {
  const [r] = await tx.$queryRaw<{ n: bigint }[]>`SELECT nextval('reference_seq') AS n`;
  return `${prefixe}-${date.getUTCFullYear()}-${r!.n.toString().padStart(6, "0")}`;
}

/** Seul point d'entrée pour écrire un mouvement d'argent. La base revérifie l'équilibre à la validation. */
export async function enregistrerOperation(tx: Tx, op: Operation) {
  const lignes = op.lignes.filter((l) => !m(l.montant).isZero());
  const total = (sens: Ligne["sens"]) => lignes.filter((l) => l.sens === sens).reduce((s, l) => s.plus(m(l.montant)), ZERO);
  if (lignes.length < 2 || !total("DEBIT").eq(total("CREDIT"))) throw new Error(`Opération déséquilibrée : ${op.libelle}`);
  if (lignes.some((l) => (l.compte === "CAISSE_AGENT") !== Boolean(l.agentId))) throw new Error(`Agent manquant ou en trop : ${op.libelle}`);
  return tx.financialTransaction.create({
    data: {
      id: op.id,
      reference: await nouvelleReference(tx, "OP", op.date),
      type: op.type,
      label: op.libelle,
      occurredAt: op.date,
      loanId: op.loanId,
      disbursementId: op.disbursementId,
      repaymentId: op.repaymentId,
      createdById: op.auteurId,
      reversesId: op.annule,
      entries: { create: lignes.map((l) => ({ accountCode: l.compte, direction: l.sens, amount: l.montant.toString(), agentId: l.agentId })) },
    },
  });
}

/** Soldes de tous les comptes, déduits des écritures. */
export async function soldes(): Promise<Record<LedgerAccountCode, Montant>> {
  const [comptes, totaux] = await Promise.all([
    db.ledgerAccount.findMany(),
    db.ledgerEntry.groupBy({ by: ["accountCode", "direction"], _sum: { amount: true } }),
  ]);
  return Object.fromEntries(
    comptes.map((c) => [
      c.code,
      totaux
        .filter((t) => t.accountCode === c.code)
        .reduce((s, t) => (t.direction === c.normal ? s.plus(m(t._sum.amount ?? 0)) : s.minus(m(t._sum.amount ?? 0))), ZERO),
    ]),
  ) as Record<LedgerAccountCode, Montant>;
}

/** Une seule sortie d'argent à la fois : deux remises simultanées ne peuvent pas dépenser le même solde. */
export const verrouTresorerie = (tx: Tx) => tx.$executeRaw`SELECT pg_advisory_xact_lock(7211)`;

/** Solde d'un compte de trésorerie, ou des espèces détenues par un agent. */
export async function soldeDe(tx: Tx | typeof db, compte: "CAISSE" | "ORANGE_MONEY" | "CAISSE_AGENT" | "CAPITAL", agentId?: string): Promise<Montant> {
  const t = await tx.ledgerEntry.groupBy({ by: ["direction"], where: { accountCode: compte, ...(agentId && { agentId }) }, _sum: { amount: true } });
  const de = (d: "DEBIT" | "CREDIT") => m(t.find((x) => x.direction === d)?._sum.amount ?? 0);
  return compte === "CAPITAL" ? de("CREDIT").minus(de("DEBIT")) : de("DEBIT").minus(de("CREDIT"));
}

/** Opération inverse d'une opération existante, qui reste visible. */
export async function contrePasser(tx: Tx, id: string, libelle: string, auteurId: string) {
  const t = await tx.financialTransaction.findUniqueOrThrow({ where: { id }, include: { entries: true, reversedBy: true } });
  if (t.reversedBy) throw new Error("Opération déjà corrigée.");
  return enregistrerOperation(tx, {
    type: "CORRECTION", libelle, date: new Date(), annule: t.id, auteurId, loanId: t.loanId ?? undefined, disbursementId: t.disbursementId ?? undefined, repaymentId: t.repaymentId ?? undefined,
    lignes: t.entries.map((e) => ({ compte: e.accountCode, sens: e.direction === "DEBIT" ? "CREDIT" : "DEBIT", montant: e.amount, agentId: e.agentId ?? undefined })),
  });
}
