const UNITES = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize"];
const DIZAINES = ["", "dix", "vingt", "trente", "quarante", "cinquante", "soixante"];

function cent(n: number, final: boolean): string {
  if (n < 17) return UNITES[n]!;
  if (n < 20) return `dix-${UNITES[n - 10]}`;
  if (n < 70) { const d = Math.floor(n / 10), u = n % 10; return u === 0 ? DIZAINES[d]! : u === 1 ? `${DIZAINES[d]} et un` : `${DIZAINES[d]}-${UNITES[u]}`; }
  if (n < 80) return n === 71 ? "soixante et onze" : `soixante-${cent(n - 60, false)}`;
  return n === 80 ? (final ? "quatre-vingts" : "quatre-vingt") : `quatre-vingt-${cent(n - 80, false)}`;
}
function mille(n: number, final: boolean): string {
  const c = Math.floor(n / 100), r = n % 100;
  if (c === 0) return cent(r, final);
  const tete = c === 1 ? "cent" : `${UNITES[c]} cent${r === 0 && final ? "s" : ""}`;
  return r === 0 ? tete : `${tete} ${cent(r, final)}`;
}

/** Montant entier en toutes lettres, jusqu'à 999 999 999. */
export function enLettres(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 999_999_999) throw new RangeError("Montant hors limites.");
  if (n === 0) return UNITES[0]!;
  const millions = Math.floor(n / 1e6), milliers = Math.floor(n / 1000) % 1000, reste = n % 1000;
  return [millions && `${mille(millions, true)} million${millions > 1 ? "s" : ""}`, milliers && (milliers === 1 ? "mille" : `${mille(milliers, false)} mille`), reste && mille(reste, true)].filter(Boolean).join(" ");
}
