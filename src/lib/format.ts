import type { Valeur } from "@/finance/montant";

const nombre = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const pct = new Intl.NumberFormat("fr-FR", { style: "percent", maximumFractionDigits: 1 });
const date = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const dateCourte = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
const dateHeure = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

/** Espace insécable ordinaire : l'espace fine par défaut rend les milliers difficiles à lire. */
export const fcfa = (v: Valeur) => `${nombre.format(Number(v.toString())).replace(/\u202f/g, "\u00a0")}\u00a0F`;
export const pourcent = (v: Valeur) => pct.format(Number(v.toString()));
export const enDate = (d?: Date | null) => (d ? date.format(d) : "—");
export const enDateCourte = (d?: Date | null) => (d ? dateCourte.format(d) : "—");
export const enDateHeure = (d?: Date | null) => (d ? dateHeure.format(d) : "—");
/** Durée lisible : « 45 min », « 3 h », « 2 jours ». */
export const enDuree = (ms: number) => { const min = Math.max(0, Math.round(ms / 60_000)); return min < 60 ? `${min} min` : min < 2880 ? `${Math.round(min / 60)} h` : `${Math.round(min / 1440)} jours`; };
export const telephone = (t: string) => t.replace(/(\d{1,3})(?=(\d{2})+$)/g, "$1 ").trim();
