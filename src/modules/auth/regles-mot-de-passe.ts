export const REGLES_MOT_DE_PASSE = [
  { libelle: "8 caractères au moins", ok: (v: string) => v.length >= 8 },
  { libelle: "Une majuscule", ok: (v: string) => /\p{Lu}/u.test(v) },
  { libelle: "Une minuscule", ok: (v: string) => /\p{Ll}/u.test(v) },
  { libelle: "Un chiffre", ok: (v: string) => /\d/.test(v) },
];
