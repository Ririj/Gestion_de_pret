import { z } from "zod";
import { propre } from "./texte";

/** Refus prévu, dont le message peut être montré à l'utilisateur. */
export class Refus extends Error {
  constructor(message: string, readonly champ?: string) { super(message); }
}
export type Etat = { message?: string; succes?: string; erreurs?: Record<string, string>; valeurs?: Record<string, string | string[]> };

/** Champs texte d'un formulaire ; ceux qui commencent par « _ » ou « $ » et les fichiers sont laissés de côté. */
export function lireFormulaire(f: FormData) {
  const brut: Record<string, string | string[]> = {};
  for (const k of new Set(f.keys())) {
    if (k.startsWith("_") || k.startsWith("$")) continue;
    const v = f.getAll(k).filter((x): x is string => typeof x === "string").map(propre);
    if (v.length) brut[k] = v.length > 1 ? v : v[0]!;
  }
  return brut;
}

export function erreursDe(e: z.ZodError) {
  const erreurs: Record<string, string> = {};
  for (const i of e.issues) erreurs[String(i.path[0])] ??= i.message;
  return erreurs;
}

/** Valide la saisie, exécute, et transforme un refus prévu en message. Toute autre erreur remonte. */
export async function traiter<T extends z.ZodType>(f: FormData, schema: T, agir: (v: z.infer<T>) => Promise<string | void>): Promise<Etat> {
  const valeurs = lireFormulaire(f);
  const r = schema.safeParse(valeurs);
  if (!r.success) return { message: "Vérifiez les champs signalés en rouge.", erreurs: erreursDe(r.error), valeurs };
  try {
    return { succes: (await agir(r.data)) || "C'est enregistré." };
  } catch (e) {
    if (e instanceof Refus) return e.champ ? { erreurs: { [e.champ]: e.message }, message: "Vérifiez les champs signalés en rouge.", valeurs } : { message: e.message, valeurs };
    throw e;
  }
}

// ───────── Saisies courantes ─────────

export const texte = (min: number, max: number, message = "Ce champ est nécessaire.") => z.string().trim().min(min, message).max(max, `${max} caractères au maximum.`);
export const francs = (min = 1, max = 1e9) => z.string().trim().transform((v, ctx) => {
  const n = v.replace(/[\s.]|FCFA|F$/gi, "");
  if (!/^\d{1,10}$/.test(n) || Number(n) < min || Number(n) > max) { ctx.addIssue({ code: "custom", message: min > 1 || max < 1e9 ? `Entrez un montant entre ${min.toLocaleString("fr-FR")} et ${max.toLocaleString("fr-FR")} F.` : "Entrez un montant en francs, sans virgule." }); return z.NEVER; }
  return Number(n);
});
/** Date sans heure, jamais dans le futur. */
export const datePassee = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choisissez une date.").transform((v, ctx) => {
  const d = new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.getTime() > Date.now() || d.getUTCFullYear() < 2000) { ctx.addIssue({ code: "custom", message: "Cette date n'est pas possible." }); return z.NEVER; }
  return d;
});
export const identifiant = z.uuid("Élément introuvable.");
export const referenceOm = z.string().trim().transform((v) => v.replace(/\s/g, "").toUpperCase()).pipe(z.string().regex(/^[A-Z0-9._-]{6,40}$/, "Recopiez la référence complète, sans espace."));
