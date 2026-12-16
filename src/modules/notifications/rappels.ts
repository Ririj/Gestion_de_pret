import { jour } from "@/finance";
import { db } from "@/lib/db";
import { INCLURE_PRET, situation } from "@/modules/prets/calcul";
import { enregistrerScore } from "@/modules/fidelite/fidelite";

const JOUR = 86_400_000;
export const JOURS_AVANT = 3;

/**
 * Crée les rappels d'échéance du jour. Chaque rappel a une clé : relancer la tâche n'en envoie jamais deux.
 * Aucun montant n'apparaît. Rien n'est envoyé si un paiement du client attend encore notre vérification.
 */
export async function envoyerRappels(aujourdHui = new Date()) {
  const date = jour(aujourdHui).getTime();
  const prets = await db.loan.findMany({ where: { status: "ACTIF" }, include: { ...INCLURE_PRET, borrower: true, _count: { select: { repayments: { where: { status: { in: ["EN_ATTENTE", "EN_VERIFICATION"] } } } } } } });
  const data = prets.flatMap((p) => {
    const e = situation(p, aujourdHui).prochaine;
    if (!e || p._count.repayments > 0) return [];
    const reste = Math.round((jour(e.date).getTime() - date) / JOUR);
    const [quand, title, body] =
      reste > JOURS_AVANT ? [] : reste > 0 ? ["avant", "Une échéance approche", "Votre prochain remboursement est attendu dans quelques jours."]
      : reste === 0 ? ["jour", "Échéance aujourd'hui", "Votre remboursement est attendu aujourd'hui."]
      : e.penalite.gt(0) ? ["penalite", "Votre échéance a pris du retard", "Une pénalité s'applique maintenant. Payez dès que possible ou écrivez-nous."]
      : ["retard", "Votre échéance est passée", "Pensez à rembourser avant la fin du délai de grâce. Une difficulté ? Écrivez-nous."];
    return quand ? [{ userId: p.borrower.userId, title: title!, body: body!, href: `/client/remboursements?pret=${p.id}`, key: `echeance:${e.id}:${quand}` }] : [];
  });
  return data.length ? (await db.notification.createMany({ data, skipDuplicates: true })).count : 0;
}

/** Un retard fait baisser la note sans qu'aucune opération n'ait lieu : la trace est mise à jour chaque jour. */
export async function actualiserScores() {
  for (const b of await db.borrower.findMany({ where: { loans: { some: { status: { in: ["ACTIF", "SOLDE"] } } } }, select: { id: true } })) await db.$transaction((tx) => enregistrerScore(tx, b.id));
}
