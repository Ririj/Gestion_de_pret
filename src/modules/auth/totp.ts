import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const PERIODE = 30;

export function nouveauSecret(): string {
  return Array.from(randomBytes(32), (o) => ALPHABET[o % 32]).join("");
}

function octets(secret: string): Buffer {
  let bits = "";
  for (const c of secret.replace(/[\s=]/g, "").toUpperCase()) bits += ALPHABET.indexOf(c).toString(2).padStart(5, "0");
  return Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
}

/** RFC 6238, SHA-1, 6 chiffres, 30 secondes : compatible avec toutes les applications d'authentification. */
export function codeTotp(secret: string, intervalle = Math.floor(Date.now() / 1000 / PERIODE)): string {
  const compteur = Buffer.alloc(8);
  compteur.writeBigUInt64BE(BigInt(intervalle));
  const h = createHmac("sha1", octets(secret)).update(compteur).digest();
  return ((h.readUInt32BE(h[19]! & 15) & 0x7fffffff) % 1_000_000).toString().padStart(6, "0");
}

/** Renvoie l'intervalle reconnu, avec une tolérance de 30 secondes de décalage d'horloge. */
export function intervalleValide(secret: string, code: string, maintenant = Date.now()): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const i = Math.floor(maintenant / 1000 / PERIODE);
  return [i, i - 1, i + 1].find((x) => timingSafeEqual(Buffer.from(codeTotp(secret, x)), Buffer.from(code))) ?? null;
}
