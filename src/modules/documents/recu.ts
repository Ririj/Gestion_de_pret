import "server-only";
import { m, somme } from "@/finance";
import { db } from "@/lib/db";
import { enDate, enDateHeure, fcfa } from "@/lib/format";
import { enLettres } from "@/lib/lettres";
import type { SessionActive } from "@/modules/auth/session";
import { CANAUX } from "@/modules/demandes/libelles";
import { lireParametres } from "@/modules/parametres/parametres";
import { creerPdf } from "./pdf";

const TITRES = { DECAISSEMENT: "Reçu de remise d'un prêt", REMBOURSEMENT: "Reçu de remboursement", DEPOT_GARANTIE: "Reçu de dépôt de garantie", RESTITUTION_GARANTIE: "Reçu de restitution de garantie" };

/** Contenu d'un reçu, identique à l'écran et en PDF. Visible par le client, l'équipe des dossiers et l'agent qui a fait l'opération. */
export async function recuPour(s: SessionActive, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const qui = { include: { borrower: { include: { user: true } } } } as const;
  const [r, p] = await Promise.all([db.receipt.findUnique({ where: { id }, include: { guarantee: { include: { borrower: { include: { user: true } }, loan: true } }, transaction: { include: { reversedBy: true, loan: qui, disbursement: true, repayment: { include: { allocations: true } } } } } }), lireParametres()]);
  const b = r?.guarantee?.borrower ?? r?.transaction?.loan?.borrower;
  if (!r || !b || (b.userId !== s.user.id && !s.permissions.has("dossiers.consulter") && r.transaction?.createdById !== s.user.id)) return null;
  const t = r.transaction, g = r.guarantee, x = t?.disbursement ?? t?.repayment, depot = r.type === "DEPOT_GARANTIE";
  const part = (k: "principal" | "interest" | "penalty") => fcfa(somme((t?.repayment?.allocations ?? []).map((a) => m(a[k]))));
  const lignes: [string, string][] = [
    ["Client", `${b.user.firstName} ${b.user.lastName}`], ["Numéro client", b.reference],
    ...(t && x ? [["Prêt", t.loan!.reference], ["Opération", t.reference], ["Date", enDate(t.occurredAt)], ["Moyen", CANAUX[x.channel]], ...(x.externalRef ? [["Référence Orange Money", x.externalRef]] : [])] as [string, string][] : []),
    ...(t?.repayment ? [["Capital réglé", part("principal")], ["Intérêts réglés", part("interest")], ["Pénalités réglées", part("penalty")]] as [string, string][] : []),
    ...(g ? [["Garantie", g.reference], ["Description", g.description], ["Propriétaire", g.ownerName], ["Valeur estimée", g.estimatedValue ? fcfa(g.estimatedValue) : "—"], ["Prêt", g.loan?.reference ?? "—"], [depot ? "Déposée le" : "Restituée le", enDate(depot ? g.depositedAt : g.returnedAt)]] as [string, string][] : []),
  ];
  return {
    titre: TITRES[r.type], reference: r.reference, creeLe: r.createdAt, lignes, aAutrui: b.userId !== s.user.id,
    annule: t?.reversedBy ? `Reçu annulé : cette opération a été corrigée le ${enDate(t.reversedBy.occurredAt)} (${t.reversedBy.reference}).` : null,
    montant: x ? { chiffres: fcfa(x.amount), lettres: `${enLettres(Number(x.amount))} francs CFA` } : null,
    note: g ? (depot ? "Le bien reste la propriété de son propriétaire. Il sera rendu après le remboursement complet du prêt." : "Le bien a été rendu. Plus aucun bien n'est conservé à ce titre.") : null,
    pied: [p["entreprise.nom"] || "Obtenez facilement votre prêt", p["contact.adresse"], p["contact.telephone"]].filter(Boolean).join(". "),
  };
}
export type Recu = NonNullable<Awaited<ReturnType<typeof recuPour>>>;

export const pdfRecu = (r: Recu) => creerPdf({ titre: r.titre, reference: r.reference, date: r.creeLe, pied: r.pied, filigrane: r.annule ? "ANNULÉ" : undefined }, (f) => {
  f.titre(r.titre, `${r.reference}, établi le ${enDateHeure(r.creeLe)} (UTC)`);
  if (r.annule) f.encadre(r.annule, "alerte");
  if (r.montant) f.montant(r.montant.chiffres, r.montant.lettres);
  f.donnees(r.lignes);
  if (r.note) f.paragraphe(r.note);
});
