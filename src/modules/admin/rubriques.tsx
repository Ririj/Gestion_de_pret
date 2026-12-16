import "server-only";
import type { ReactNode } from "react";
import Link from "next/link";
import { Statut } from "@/components/ui/statut";
import { db } from "@/lib/db";
import { enDateCourte, enDateHeure, enDuree, fcfa, telephone } from "@/lib/format";
import type { Permission } from "@/modules/auth/permissions";
import { CATEGORIES_MESSAGE, CATEGORIES_RECLAMATION, TYPES_PUBLICATION } from "@/modules/contenus/libelles";
import { etatPublication } from "@/modules/contenus/publications";
import { statistiquesMessagerie } from "@/modules/messagerie/messagerie";
import { situations, statutAffiche } from "@/modules/prets/lecture";
import type { Prisma } from "@/generated/prisma/client";
import { filtreRetard } from "./tableau-de-bord";

export const PAR_PAGE = 20;
type Page = { take: number; skip: number };
type Resultat = { total: number; lignes: { id: string; cellules: ReactNode[] }[] };
export type Rubrique = { titre: string; intro?: string; vide: string; permission?: Permission; recherche?: string; colonnes: string[]; action?: [string, string]; filtres?: Record<string, string>; resume?: () => Promise<[string, ReactNode][]>; charger: (q: string, p: Page, c: { filtre: string; moi: string }) => Promise<Resultat> };

const QUI = { borrower: { include: { user: true } } } as const;
type Qui = { id: string; user: { firstName: string; lastName: string } };
const client = (b: Qui) => <Link href={`/admin/emprunteurs/${b.id}`} className="lien">{b.user.firstName} {b.user.lastName}</Link>;
const argent = (v: { toString(): string } | null) => (v ? <span className="montant">{fcfa(v)}</span> : "—");
const CANAL = { ORANGE_MONEY: "Orange Money", ESPECES: "Espèces" };

const contient = (q: string) => ({ contains: q, mode: "insensitive" as const });
const personne = (q: string): Prisma.UserWhereInput => {
  const t = /^[\d\s+().-]{3,}$/.test(q) ? q.replace(/\D/g, "").replace(/^00/, "") : null;
  return { OR: [{ lastName: contient(q) }, { firstName: contient(q) }, ...(t ? [{ phone: { contains: t } }] : [])] };
};
const dossier = (q: string) => (q ? { OR: [{ reference: contient(q) }, { borrower: { user: personne(q) } }] } : {});

const prets = (titre: string, filtre: () => Prisma.LoanWhereInput, vide: string, intro?: string): Rubrique => ({
  titre, intro, vide, recherche: "Nom, téléphone ou référence", colonnes: ["Emprunteur", "Référence", "Capital", "Capital restant", "Total restant", "Prochaine échéance", "Statut"],
  async charger(q, p) {
    const where = { AND: [filtre(), dossier(q)] };
    const [total, ids] = await Promise.all([db.loan.count({ where }), db.loan.findMany({ where, ...p, orderBy: { createdAt: "desc" }, select: { id: true } })]);
    const liste = await situations({ id: { in: ids.map((x) => x.id) } });
    return { total, lignes: liste.map((x) => ({ id: x.id, cellules: [client(x.emprunteur), <Link key="l" href={`/admin/prets/${x.id}`} className="lien">{x.reference}</Link>, argent(x.capital), argent(x.capitalRestant), argent(x.totalRestant), x.prochaine ? `${enDateCourte(x.prochaine.date)}${x.joursRetard ? ` (${x.joursRetard} j de retard)` : ""}` : "—", <Statut key="s" code={statutAffiche(x)} />] })) };
  },
});

const remboursements = (titre: string, filtre: Prisma.RepaymentWhereInput, vide: string): Rubrique => ({
  titre, vide, intro: "Un paiement ne modifie le solde qu'après confirmation.", recherche: "Nom, référence ou transaction", colonnes: ["Emprunteur", "Référence", "Montant", "Moyen", "Transaction", "Date", "Statut"],
  async charger(q, p) {
    const where: Prisma.RepaymentWhereInput = { AND: [filtre, q ? { OR: [{ reference: contient(q) }, { externalRef: contient(q) }, { loan: { borrower: { user: personne(q) } } }] } : {}] };
    const [total, l] = await Promise.all([db.repayment.count({ where }), db.repayment.findMany({ where, ...p, orderBy: { createdAt: "desc" }, include: { loan: { include: QUI } } })]);
    return { total, lignes: l.map((x) => ({ id: x.id, cellules: [client(x.loan.borrower), <Link key="l" href={`/admin/remboursements/${x.id}`} className="lien">{x.reference}</Link>, argent(x.amount), CANAL[x.channel], x.externalRef ?? "—", enDateCourte(x.paidAt ?? x.createdAt), <Statut key="s" code={x.status} />] })) };
  },
});

export const RUBRIQUES: Record<string, Rubrique> = {
  emprunteurs: {
    titre: "Emprunteurs", vide: "Aucun client inscrit", recherche: "Nom, téléphone ou référence", colonnes: ["Nom", "Numéro client", "Téléphone", "Ville", "Prêts", "Inscrit le"],
    async charger(q, p) {
      const where: Prisma.BorrowerWhereInput = q ? { OR: [{ reference: contient(q) }, { user: personne(q) }] } : {};
      const [total, l] = await Promise.all([db.borrower.count({ where }), db.borrower.findMany({ where, ...p, orderBy: { createdAt: "desc" }, include: { user: true, _count: { select: { loans: true } } } })]);
      return { total, lignes: l.map((x) => ({ id: x.id, cellules: [client(x), x.reference, telephone(x.user.phone), `${x.user.city}, ${x.user.district}`, x._count.loans, enDateCourte(x.createdAt)] })) };
    },
  },
  demandes: {
    titre: "Demandes", vide: "Aucune demande reçue", intro: "Le système prépare l'étude. La décision reste humaine.", recherche: "Nom, téléphone ou référence", colonnes: ["Emprunteur", "Référence", "Montant", "Durée", "Objet", "Reçue le", "Statut"],
    async charger(q, p) {
      const where: Prisma.LoanApplicationWhereInput = { AND: [{ status: { not: "BROUILLON" } }, dossier(q)] };
      const [total, l] = await Promise.all([db.loanApplication.count({ where }), db.loanApplication.findMany({ where, ...p, orderBy: { submittedAt: "desc" }, include: QUI })]);
      return { total, lignes: l.map((x) => ({ id: x.id, cellules: [client(x.borrower), <Link key="l" href={`/admin/demandes/${x.id}`} className="lien">{x.reference}</Link>, argent(x.requestedAmount), x.durationMonths ? `${x.durationMonths} mois` : "—", x.purpose ?? "—", enDateCourte(x.submittedAt), <Statut key="s" code={x.status} />] })) };
    },
  },
  "prets-actifs": prets("Prêts actifs", () => ({ status: "ACTIF" }), "Aucun prêt actif"),
  "prets-soldes": prets("Prêts soldés", () => ({ status: "SOLDE" }), "Aucun prêt soldé"),
  "prets-en-retard": prets("Prêts en retard", filtreRetard, "Aucun retard", "Prêts dont au moins une échéance passée n'est pas entièrement payée."),
  decaissements: {
    titre: "Décaissements", vide: "Aucun décaissement", intro: "Un prêt devient actif seulement après une remise confirmée.", recherche: "Nom ou référence", colonnes: ["Emprunteur", "Référence", "Montant", "Moyen", "Agent", "Remis le", "Statut"],
    async charger(q, p) {
      const where: Prisma.DisbursementWhereInput = q ? { OR: [{ reference: contient(q) }, { loan: { borrower: { user: personne(q) } } }] } : {};
      const [total, l] = await Promise.all([db.disbursement.count({ where }), db.disbursement.findMany({ where, ...p, orderBy: { createdAt: "desc" }, include: { agent: true, loan: { include: QUI } } })]);
      return { total, lignes: l.map((x) => ({ id: x.id, cellules: [client(x.loan.borrower), <Link key="l" href={`/admin/decaissements/${x.id}`} className="lien">{x.reference}</Link>, argent(x.amount), CANAL[x.channel], x.agent?.firstName ?? "—", enDateCourte(x.completedAt), <Statut key="s" code={x.status} />] })) };
    },
  },
  remboursements: remboursements("Remboursements", {}, "Aucun remboursement"),
  "paiements-orange-money": remboursements("Paiements Orange Money", { channel: "ORANGE_MONEY" }, "Aucun paiement Orange Money"),
  "paiements-especes": remboursements("Paiements en espèces", { channel: "ESPECES" }, "Aucun paiement en espèces"),
  preuves: {
    titre: "Preuves de paiement", vide: "Aucune preuve envoyée", intro: "Une capture aide à vérifier un paiement. Elle ne le confirme jamais seule.", colonnes: ["Emprunteur", "Paiement", "Montant", "Envoyée le", "Statut"],
    async charger(_, p) {
      const [total, l] = await Promise.all([db.paymentProof.count(), db.paymentProof.findMany({ ...p, orderBy: { createdAt: "desc" }, include: { repayment: { include: { loan: { include: QUI } } } } })]);
      return { total, lignes: l.map((x) => ({ id: x.id, cellules: [client(x.repayment.loan.borrower), <Link key="l" href={`/admin/remboursements/${x.repayment.id}`} className="lien">{x.repayment.reference}</Link>, argent(x.repayment.amount), enDateHeure(x.createdAt), <Statut key="s" code={x.repayment.status} />] })) };
    },
  },
  "rendez-vous": {
    titre: "Rendez-vous espèces", vide: "Aucun rendez-vous demandé", intro: "Clients qui souhaitent rembourser en espèces.", colonnes: ["Emprunteur", "Prêt", "Montant prévu", "Lieu", "Agent", "Date", "Statut"],
    async charger(_, p) {
      const [total, l] = await Promise.all([db.cashAppointment.count(), db.cashAppointment.findMany({ ...p, orderBy: { createdAt: "desc" }, include: { agent: true, loan: { include: QUI } } })]);
      return { total, lignes: l.map((x) => ({ id: x.id, cellules: [client(x.loan.borrower), <Link key="l" href={`/admin/rendez-vous/${x.id}`} className="lien">{x.loan.reference}</Link>, argent(x.expectedAmount), `${x.district}, ${x.city}`, x.agent?.firstName ?? "À affecter", x.scheduledAt ? enDateHeure(x.scheduledAt) : x.preferredSlot, <Statut key="s" code={x.status} />] })) };
    },
  },
  garanties: {
    titre: "Garanties", vide: "Aucune garantie enregistrée", intro: "Inventaire des biens et documents confiés.", recherche: "Nom ou référence", colonnes: ["Emprunteur", "Référence", "Description", "Valeur estimée", "Déposée le", "Statut"],
    async charger(q, p) {
      const where: Prisma.GuaranteeWhereInput = dossier(q);
      const [total, l] = await Promise.all([db.guarantee.count({ where }), db.guarantee.findMany({ where, ...p, orderBy: { createdAt: "desc" }, include: QUI })]);
      return { total, lignes: l.map((x) => ({ id: x.id, cellules: [client(x.borrower), <Link key="l" href={`/admin/garanties/${x.id}`} className="lien">{x.reference}</Link>, x.description, argent(x.estimatedValue), enDateCourte(x.depositedAt), <Statut key="s" code={x.status} />] })) };
    },
  },
  recommandeurs: {
    titre: "Recommandeurs", vide: "Aucun recommandeur", colonnes: ["Nom", "Référence", "Téléphone", "Codes créés", "Codes utilisés", "Actif"],
    async charger(_, p) {
      const [total, l] = await Promise.all([db.referrer.count(), db.referrer.findMany({ ...p, orderBy: { createdAt: "desc" }, include: { user: true, otps: { select: { usedAt: true } } } })]);
      return { total, lignes: l.map((x) => ({ id: x.id, cellules: [`${x.user.firstName} ${x.user.lastName}`, x.reference, telephone(x.user.phone), x.otps.length, x.otps.filter((o) => o.usedAt).length, x.active ? "Oui" : "Non"] })) };
    },
  },
  otp: {
    titre: "Codes de recommandation", vide: "Aucun code créé", intro: "Les codes eux-mêmes ne sont jamais conservés en clair.", colonnes: ["Recommandeur", "Créé le", "Expire le", "Utilisé par", "État"],
    async charger(_, p) {
      const [total, l] = await Promise.all([db.referralOtp.count(), db.referralOtp.findMany({ ...p, orderBy: { createdAt: "desc" }, include: { referrer: { include: { user: true } }, usedBy: { include: { user: true } } } })]);
      return { total, lignes: l.map((x) => ({ id: x.id, cellules: [`${x.referrer.user.firstName} ${x.referrer.user.lastName}`, enDateHeure(x.createdAt), enDateHeure(x.expiresAt), x.usedBy ? client(x.usedBy) : "—", <Statut key="s" code={x.usedAt ? "UTILISE" : x.revokedAt ? "REVOQUE" : x.expiresAt < new Date() ? "EXPIRE" : "VALABLE"} />] })) };
    },
  },
  contrats: {
    titre: "Contrats", vide: "Aucun contrat généré", colonnes: ["Emprunteur", "Référence", "Prêt", "Signé le", "Statut"],
    async charger(_, p) {
      const [total, l] = await Promise.all([db.contract.count(), db.contract.findMany({ ...p, orderBy: { createdAt: "desc" }, include: { loan: { include: QUI } } })]);
      return { total, lignes: l.map((x) => ({ id: x.id, cellules: [client(x.loan.borrower), <Link key="l" href={`/contrats/${x.id}`} className="lien">{x.reference}</Link>, x.loan.reference, enDateCourte(x.signedAt), <Statut key="s" code={x.status} />] })) };
    },
  },
  publications: {
    titre: "Publications", vide: "Aucune publication", colonnes: ["Titre", "Type", "Épinglée", "Lectures", "Date", "Statut"], action: ["/admin/publications/nouvelle", "Nouvelle publication"],
    async charger(_, p) {
      const [total, l] = await Promise.all([db.publication.count(), db.publication.findMany({ ...p, orderBy: { createdAt: "desc" }, include: { _count: { select: { views: true } } } })]);
      return { total, lignes: l.map((x) => ({ id: x.id, cellules: [<Link key="l" href={`/admin/publications/${x.id}`} className="lien">{x.title}</Link>, TYPES_PUBLICATION[x.type], x.pinned ? "Oui" : "Non", x._count.views, enDateHeure(x.publishAt), <Statut key="s" code={etatPublication(x)} />] })) };
    },
  },
  messagerie: {
    titre: "Messagerie", vide: "Aucune conversation", recherche: "Nom ou référence", colonnes: ["Sujet", "Client", "Catégorie", "Agent", "Attend depuis", "Statut"], filtres: { "": "Toutes", attente: "En attente de réponse", affecter: "À affecter", transmises: "Transmises" },
    async resume() {
      const s = await statistiquesMessagerie();
      return [["Conversations ouvertes", s.ouvertes], ["Sans agent", s.sansAgent], ["En attente de réponse", s.enAttente], ["Attente la plus longue", s.attenteMaxMs === null ? "—" : enDuree(s.attenteMaxMs)], ["Première réponse, délai médian sur 30 jours", s.delaiMedianMs === null ? "—" : enDuree(s.delaiMedianMs)]];
    },
    async charger(q, p, { filtre, moi }) {
      const selon: Record<string, Prisma.ConversationWhereInput> = { attente: { waitingSince: { not: null } }, affecter: { status: { notIn: ["RESOLU", "CLOTURE"] }, assignments: { none: { endedAt: null } } }, transmises: { status: "TRANSMIS_ADMINISTRATION" } };
      const where: Prisma.ConversationWhereInput = { AND: [dossier(q), selon[filtre] ?? {}, { borrower: { userId: { not: moi } } }] };
      const [total, l] = await Promise.all([db.conversation.count({ where }), db.conversation.findMany({ where, ...p, orderBy: [{ waitingSince: { sort: "asc", nulls: "last" } }, { updatedAt: "desc" }], include: { ...QUI, assignments: { where: { endedAt: null }, include: { agent: true } } } })]);
      return { total, lignes: l.map((x) => ({ id: x.id, cellules: [<Link key="l" href={`/admin/messagerie/${x.id}`} className="lien">{x.subject}</Link>, client(x.borrower), CATEGORIES_MESSAGE[x.category], x.assignments.map((a) => a.agent.firstName).join(", ") || "Aucun", enDateHeure(x.waitingSince), <Statut key="s" code={x.status} />] })) };
    },
  },
  reclamations: {
    titre: "Réclamations", vide: "Aucune réclamation", recherche: "Nom ou référence", colonnes: ["Client", "Référence", "Objet", "Responsable", "Reçue le", "Statut"], filtres: { "": "Toutes", ouvertes: "En cours", miennes: "Confiées à moi" },
    async charger(q, p, { filtre, moi }) {
      const selon: Record<string, Prisma.ComplaintWhereInput> = { ouvertes: { status: { notIn: ["RESOLUE", "REJETEE"] } }, miennes: { handlerId: moi } };
      const where: Prisma.ComplaintWhereInput = { AND: [dossier(q), selon[filtre] ?? {}, { borrower: { userId: { not: moi } } }] };
      const [total, l] = await Promise.all([db.complaint.count({ where }), db.complaint.findMany({ where, ...p, orderBy: { createdAt: "desc" }, include: { ...QUI, handler: true } })]);
      return { total, lignes: l.map((x) => ({ id: x.id, cellules: [client(x.borrower), <Link key="l" href={`/admin/reclamations/${x.id}`} className="lien">{x.reference}</Link>, CATEGORIES_RECLAMATION[x.category], x.handler?.firstName ?? "Personne", enDateCourte(x.createdAt), <Statut key="s" code={x.status} />] })) };
    },
  },
  notifications: {
    titre: "Notifications envoyées", vide: "Aucune notification envoyée", intro: "Elles ne contiennent jamais de montant.", colonnes: ["Destinataire", "Titre", "Envoyée le", "Lue le"],
    async charger(_, p) {
      const [total, l] = await Promise.all([db.notification.count(), db.notification.findMany({ ...p, orderBy: { createdAt: "desc" }, include: { user: true } })]);
      return { total, lignes: l.map((x) => ({ id: x.id, cellules: [`${x.user.firstName} ${x.user.lastName}`, x.title, enDateHeure(x.createdAt), enDateHeure(x.readAt)] })) };
    },
  },
  "grand-livre": {
    titre: "Grand livre", vide: "Aucune opération enregistrée", intro: "Chaque opération financière, de la plus récente à la plus ancienne. Rien ne s'efface : une erreur se corrige par une opération inverse.", recherche: "Référence ou libellé", colonnes: ["Date", "Référence", "Libellé", "Écritures"],
    async charger(q, p) {
      const where: Prisma.FinancialTransactionWhereInput = q ? { OR: [{ reference: contient(q) }, { label: contient(q) }] } : {};
      const [total, l] = await Promise.all([db.financialTransaction.count({ where }), db.financialTransaction.findMany({ where, ...p, orderBy: { occurredAt: "desc" }, include: { entries: { include: { account: true }, orderBy: { direction: "asc" } } } })]);
      return { total, lignes: l.map((x) => ({ id: x.id, cellules: [enDateCourte(x.occurredAt), x.reference, x.label, <ul key="e" className="text-left">{x.entries.map((e) => <li key={e.id}>{e.direction === "DEBIT" ? "Débit" : "Crédit"} {e.account.label} : {argent(e.amount)}</li>)}</ul>] })) };
    },
  },
  utilisateurs: {
    titre: "Utilisateurs", vide: "Aucun compte", permission: "utilisateurs.consulter", recherche: "Nom ou téléphone", colonnes: ["Nom", "Téléphone", "Rôle", "Créé le", "Statut"], action: ["/admin/utilisateurs/nouveau", "Créer un compte"],
    async charger(q, p) {
      const where: Prisma.UserWhereInput = q ? personne(q) : {};
      const [total, l] = await Promise.all([db.user.count({ where }), db.user.findMany({ where, ...p, orderBy: { createdAt: "desc" }, include: { roles: { include: { role: true } } } })]);
      return { total, lignes: l.map((x) => ({ id: x.id, cellules: [<Link key="l" href={`/admin/utilisateurs/${x.id}`} className="lien">{x.firstName} {x.lastName}</Link>, telephone(x.phone), x.roles.map((r) => r.role.label).join(", "), enDateCourte(x.createdAt), <Statut key="s" code={x.status} />] })) };
    },
  },
  audit: {
    titre: "Journal d'audit", vide: "Aucune action enregistrée", permission: "audit.consulter", intro: "L'application ne peut ni modifier ni effacer une ligne de ce journal.", colonnes: ["Date", "Auteur", "Action", "Objet"],
    async charger(_, p) {
      const [total, l] = await Promise.all([db.auditLog.count(), db.auditLog.findMany({ ...p, orderBy: { createdAt: "desc" }, include: { actor: true } })]);
      return { total, lignes: l.map((x) => ({ id: x.id, cellules: [enDateHeure(x.createdAt), x.actor ? `${x.actor.firstName} ${x.actor.lastName}` : "Système", x.action, x.entityType ?? "—"] })) };
    },
  },
};
