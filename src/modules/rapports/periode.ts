import { jour } from "@/finance";
import { enDate } from "@/lib/format";

const JOUR = 86_400_000;
export const PERIODES = { jour: "Aujourd'hui", semaine: "Cette semaine", mois: "Ce mois", annee: "Cette année" } as const;
/** `fin` est exclue : c'est le lendemain du dernier jour. */
export type Periode = { cle: keyof typeof PERIODES | "perso"; du: Date; fin: Date; dernier: Date; libelle: string; erreur?: string };
type Demande = { periode?: unknown; du?: unknown; au?: unknown };

const enJour = (v: unknown) => { const d = typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00Z`) : null; return d && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(String(v)) ? d : null; };

/** Les jours sont comptés en temps universel, comme dans tout le reste de l'application. La semaine commence le lundi. */
export function lirePeriode(q: Demande, maintenant = new Date()): Periode {
  const auj = jour(maintenant), a = auj.getUTCFullYear(), mo = auj.getUTCMonth();
  const creer = (cle: Periode["cle"], du: Date, fin: Date, erreur?: string): Periode => { const dernier = new Date(fin.getTime() - JOUR); return { cle, du, fin, dernier, erreur, libelle: du.getTime() === dernier.getTime() ? enDate(du) : `Du ${enDate(du)} au ${enDate(dernier)}` }; };
  const mois = (erreur?: string) => creer("mois", new Date(Date.UTC(a, mo, 1)), new Date(Date.UTC(a, mo + 1, 1)), erreur);
  if (q.periode === "perso") {
    const du = enJour(q.du), au = enJour(q.au);
    if (!du || !au) return mois("Choisissez deux dates valides.");
    if (du > au) return mois("La date de fin doit suivre la date de début.");
    if (au.getTime() - du.getTime() > 1096 * JOUR) return mois("Choisissez une période de trois ans au maximum.");
    return creer("perso", du, new Date(au.getTime() + JOUR));
  }
  if (q.periode === "jour") return creer("jour", auj, new Date(auj.getTime() + JOUR));
  if (q.periode === "semaine") { const lundi = new Date(auj.getTime() - ((auj.getUTCDay() + 6) % 7) * JOUR); return creer("semaine", lundi, new Date(lundi.getTime() + 7 * JOUR)); }
  if (q.periode === "annee") return creer("annee", new Date(Date.UTC(a, 0, 1)), new Date(Date.UTC(a + 1, 0, 1)));
  return mois();
}

export const adressePeriode = (p: Periode) => new URLSearchParams(p.cle === "perso" ? { periode: "perso", du: p.du.toISOString().slice(0, 10), au: p.dernier.toISOString().slice(0, 10) } : { periode: p.cle }).toString();

const moisCourt = new Intl.DateTimeFormat("fr-FR", { month: "short", year: "2-digit", timeZone: "UTC" }), jourCourt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
/** Découpage du graphique : par jour jusqu'à 31 jours, par mois au-delà. */
export function tranches(p: Pick<Periode, "du" | "fin">) {
  const parJour = p.fin.getTime() - p.du.getTime() <= 31 * JOUR, l: { cle: string; libelle: string }[] = [];
  for (let d = parJour ? p.du : new Date(Date.UTC(p.du.getUTCFullYear(), p.du.getUTCMonth(), 1)); d < p.fin; d = parJour ? new Date(d.getTime() + JOUR) : new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) l.push({ cle: d.toISOString().slice(0, 10), libelle: (parJour ? jourCourt : moisCourt).format(d) });
  return { pas: parJour ? "day" : "month", liste: l } as const;
}
