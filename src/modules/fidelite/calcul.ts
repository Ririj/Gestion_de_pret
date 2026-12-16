import { jour } from "@/finance";
import type { Situation } from "@/modules/prets/calcul";

export const POIDS = { ponctualite: 35, soldes: 25, anciennete: 15, incidents: 15, dossier: 10 } as const;
const JOUR = 86_400_000;
/** Nombre de prêts soldés, de mois d'ancienneté et de points perdus par incident. */
const PRETS_PLEINS = 3, MOIS_PLEINS = 12, PAR_INCIDENT = 5;

export type DossierClient = { identite: boolean; email: boolean; profil: boolean };
export type Score = { total: number; ponctualite: number; soldes: number; anciennete: number; incidents: number; dossier: number; pretsSoldes: number; nbIncidents: number; incidentOuvert: boolean; suivies: number; aTemps: number };

/**
 * Note sur 100 d'un client, déduite de ses échéances et paiements confirmés.
 * Renvoie null tant qu'aucune échéance n'a été payée ni n'est en retard : un nouveau client n'a pas de note.
 */
export function calculerScore(prets: Situation[], d: DossierClient, aujourdHui = new Date()): Score | null {
  const date = jour(aujourdHui).getTime();
  let suivies = 0, aTemps = 0, nbIncidents = 0, incidentOuvert = false;
  for (const p of prets) {
    const grace = (p.conditions?.penaltyGraceDays ?? 0) * JOUR;
    for (const e of p.echeances) {
      const limite = jour(e.date).getTime() + grace, reglee = e.reste.isZero(), enRetard = !reglee && date > limite;
      if (!reglee && !enRetard) continue;
      suivies++;
      const dernier = Math.max(0, ...p.remboursements.flatMap((r) => r.allocations.filter((a) => a.scheduleId === e.id && Number(a.principal) + Number(a.interest) > 0).map(() => jour(r.paidAt ?? r.confirmedAt!).getTime())));
      if (reglee && dernier <= limite) aTemps++;
      // Un incident est un retard assez long pour produire une pénalité, sauf si elle a été entièrement annulée.
      if (e.penaliteAcquise.gt(e.exoneree) && e.date.getTime() > date - 365 * JOUR) nbIncidents++;
      if (enRetard || e.penalite.gt(0)) incidentOuvert = true;
    }
  }
  if (suivies === 0) return null;
  const debut = Math.min(...prets.flatMap((p) => (p.decaisseLe ? [p.decaisseLe.getTime()] : [])));
  const mois = Number.isFinite(debut) ? Math.floor((date - debut) / (30.4375 * JOUR)) : 0;
  const pretsSoldes = prets.filter((p) => p.statut === "SOLDE").length;
  const s = {
    ponctualite: Math.round((POIDS.ponctualite * aTemps) / suivies),
    soldes: Math.round((POIDS.soldes * Math.min(pretsSoldes, PRETS_PLEINS)) / PRETS_PLEINS),
    anciennete: Math.round((POIDS.anciennete * Math.min(Math.max(mois, 0), MOIS_PLEINS)) / MOIS_PLEINS),
    incidents: incidentOuvert ? 0 : Math.max(0, POIDS.incidents - PAR_INCIDENT * nbIncidents),
    dossier: (d.identite ? 5 : 0) + (d.email ? 2 : 0) + (d.profil ? 3 : 0),
  };
  return { ...s, total: s.ponctualite + s.soldes + s.anciennete + s.incidents + s.dossier, pretsSoldes, nbIncidents, incidentOuvert, suivies, aTemps };
}

export const categorieDe = (note: number) => (note >= 95 ? "Premium" : note >= 85 ? "Très bon profil" : note >= 70 ? "Bon profil" : note >= 50 ? "Standard" : "Risque élevé");
