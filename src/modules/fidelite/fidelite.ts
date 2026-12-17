import { m, ZERO } from "@/finance";
import { db, type Tx } from "@/lib/db";
import { INCLURE_PRET, situation } from "@/modules/prets/calcul";
import { lireParametres } from "@/modules/parametres/parametres";
import { calculerScore } from "./calcul";

/** Note et avantage d'un client, toujours recalculés à partir de ses opérations. */
export async function fideliteDe(tx: Tx | typeof db, borrowerId: string, aujourdHui = new Date()) {
  const b = await tx.borrower.findUniqueOrThrow({ where: { id: borrowerId }, include: { user: true, documents: { where: { type: { in: ["CNI_RECTO", "CNI_VERSO"] } }, orderBy: { createdAt: "desc" } }, loans: { where: { status: { in: ["ACTIF", "SOLDE"] } }, include: INCLURE_PRET } } });
  const regle = await tx.discountRule.findFirst({ where: { active: true } });
  const identite = (["CNI_RECTO", "CNI_VERSO"] as const).every((t) => b.documents.find((d) => d.type === t)?.status === "VALIDE");
  const score = calculerScore(b.loans.map((p) => situation(p, aujourdHui)), { identite, email: Boolean(b.user.emailVerifiedAt), profil: Boolean(b.profession && b.monthlyIncome && b.address) }, aujourdHui);
  const fidele = Boolean(regle && score && score.total >= regle.minScore && score.pretsSoldes >= regle.minSettledLoans && !score.incidentOuvert);
  // Les deux réductions ne s'ajoutent pas : le client reçoit la plus avantageuse.
  const recommande = (await tx.referralOtp.count({ where: { usedByBorrowerId: borrowerId } })) > 0;
  const fidelite = fidele ? m(regle!.rate) : ZERO, rabais = recommande ? m((await lireParametres())["parrainage.remise_pourcent"]).div(100) : ZERO;
  const tauxRemise = rabais.gt(fidelite) ? rabais : fidelite;
  return { score, regle, fidele, recommande, tauxRemise, motifRemise: (rabais.gt(fidelite) ? "recommandation" : "client fidèle") as "recommandation" | "client fidèle" };
}
export type Fidelite = Awaited<ReturnType<typeof fideliteDe>>;

/** Garde une trace de la note chaque fois qu'elle change. */
export async function enregistrerScore(tx: Tx, borrowerId: string) {
  const { score: s } = await fideliteDe(tx, borrowerId);
  const dernier = await tx.loyaltyScore.findFirst({ where: { borrowerId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
  if (!s) return;
  const v = { score: s.total, punctuality: s.ponctualite, settled: s.soldes, seniority: s.anciennete, noIncident: s.incidents, fileQuality: s.dossier };
  if (!dernier || (Object.keys(v) as (keyof typeof v)[]).some((k) => dernier[k] !== v[k])) await tx.loyaltyScore.create({ data: { borrowerId, ...v } });
}
