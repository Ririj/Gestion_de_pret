/** Pays utilisant le franc CFA : indicatif et nombre de chiffres d'un numéro national. */
export const PAYS = {
  BJ: ["Bénin", "229", 10], BF: ["Burkina Faso", "226", 8], CI: ["Côte d'Ivoire", "225", 10], GW: ["Guinée-Bissau", "245", 9], ML: ["Mali", "223", 8], NE: ["Niger", "227", 8], SN: ["Sénégal", "221", 9], TG: ["Togo", "228", 8],
  CM: ["Cameroun", "237", 9], CF: ["Centrafrique", "236", 8], CG: ["Congo", "242", 9], GA: ["Gabon", "241", 8], GQ: ["Guinée équatoriale", "240", 9], TD: ["Tchad", "235", 8],
} as const satisfies Record<string, readonly [string, string, number]>;
export type CodePays = keyof typeof PAYS;
export const estPays = (v: string): v is CodePays => Object.hasOwn(PAYS, v);

/**
 * Forme unique d'un numéro : chiffres seuls, avec l'indicatif dès que le pays est réglé.
 * « 690 00 00 01 », « +237 690… » et « 00237 690… » désignent alors le même compte.
 */
export function normaliserTelephone(saisie: string, pays = ""): string | null {
  if (!/^[\d\s+().-]+$/.test(saisie)) return null;
  const international = /^\s*(\+|00)/.test(saisie);
  let chiffres = saisie.replace(/\D/g, "");
  if (international) chiffres = chiffres.replace(/^00/, "");
  if (!international && estPays(pays)) {
    const [, indicatif, longueur] = PAYS[pays];
    if (chiffres.length === longueur) chiffres = indicatif + chiffres;
    else if (pays === "GA" && chiffres.length === longueur + 1 && chiffres.startsWith("0")) chiffres = indicatif + chiffres.slice(1);
    else if (!(chiffres.startsWith(indicatif) && chiffres.length === indicatif.length + longueur)) return null;
  }
  return /^\d{8,15}$/.test(chiffres) ? chiffres : null;
}
