/** Vrai si la requête vient d'une page de ce site. */
export function memeOrigine(r: Request) {
  const site = r.headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  try { return new URL(r.headers.get("origin") ?? "").host === r.headers.get("host"); } catch { return false; }
}
