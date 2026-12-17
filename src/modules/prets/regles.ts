import { cache } from "react";
import { db } from "@/lib/db";

export const reglesActives = cache(async () => {
  const [interet, penalite, remise, tranches] = await Promise.all([
    db.interestRule.findFirst({ where: { active: true } }),
    db.penaltyRule.findFirst({ where: { active: true } }),
    db.discountRule.findFirst({ where: { active: true } }),
    db.loanTier.findMany({ where: { active: true }, orderBy: { position: "asc" } }),
  ]);
  return { interet, penalite, remise, tranches };
});

/** `tauxRemise` : part des intérêts offerte au client connecté, fidèle ou recommandé. */
export async function reglesSimulateur(tauxRemise = "0") {
  const { interet } = await reglesActives();
  if (!interet) return null;
  return {
    taux: interet.rate.toString(),
    tauxRemise,
    modeInteret: interet.mode,
    modesRemboursement: interet.repaymentModes,
    dureeMin: interet.minMonths,
    dureeMax: interet.maxMonths,
    montantMin: Number(interet.minAmount),
    montantMax: Number(interet.maxAmount),
  };
}
export type ReglesSimulateur = NonNullable<Awaited<ReturnType<typeof reglesSimulateur>>>;
