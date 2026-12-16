const JOUR = 86_400_000;

/** Les échéances sont des dates sans heure, manipulées à minuit UTC. */
export const jour = (d: Date): Date => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

/** Ajoute des mois ; le 31 janvier + 1 mois donne le dernier jour de février. */
export function ajouterMois(d: Date, n: number): Date {
  const base = jour(d);
  const cible = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + n, 1));
  const dernier = new Date(Date.UTC(cible.getUTCFullYear(), cible.getUTCMonth() + 1, 0)).getUTCDate();
  cible.setUTCDate(Math.min(base.getUTCDate(), dernier));
  return cible;
}

export const joursEntre = (a: Date, b: Date): number => Math.round((jour(b).getTime() - jour(a).getTime()) / JOUR);
