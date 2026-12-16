import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";

const VERSION = "v1";

/** Clés distinctes par usage, dérivées de ENCRYPTION_KEY. */
function cle(usage: "chiffrement" | "empreinte"): Buffer {
  const maitre = process.env.ENCRYPTION_KEY ?? "";
  if (!/^[0-9a-f]{64}$/i.test(maitre)) throw new Error("ENCRYPTION_KEY doit contenir 64 caractères hexadécimaux.");
  return Buffer.from(hkdfSync("sha256", Buffer.from(maitre, "hex"), "", `pret:${usage}:${VERSION}`, 32));
}

/** AES-256-GCM. Le contexte (par exemple l'identifiant du propriétaire) empêche de déplacer une valeur d'un compte à l'autre. */
export function chiffrer(clair: string, contexte: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", cle("chiffrement"), iv).setAAD(Buffer.from(contexte));
  const corps = Buffer.concat([c.update(clair, "utf8"), c.final()]);
  return [VERSION, iv.toString("base64url"), c.getAuthTag().toString("base64url"), corps.toString("base64url")].join(".");
}

export function dechiffrer(valeur: string, contexte: string): string {
  const [version, iv, sceau, corps] = valeur.split(".");
  if (version !== VERSION || !iv || !sceau || corps === undefined) throw new Error("Valeur chiffrée illisible.");
  const d = createDecipheriv("aes-256-gcm", cle("chiffrement"), Buffer.from(iv, "base64url"), { authTagLength: 16 }).setAAD(Buffer.from(contexte)).setAuthTag(Buffer.from(sceau, "base64url"));
  return Buffer.concat([d.update(Buffer.from(corps, "base64url")), d.final()]).toString("utf8");
}

/** Empreinte à clé : un code court ne peut pas être retrouvé à partir d'une copie de la base. */
export const empreinteCode = (code: string, contexte: string) => createHmac("sha256", cle("empreinte")).update(`${contexte}:${code}`).digest("hex");
