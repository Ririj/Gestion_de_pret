import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes, randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { Refus } from "@/lib/action";
import { db, type Tx } from "@/lib/db";

export const TAILLE_MAX = 8 * 1024 * 1024;
const PAR_JOUR = 40;
const ACCEPTES = { document: /^(image\/|application\/pdf)/, portrait: /^image\//, publication: /^(image|video)\// };

/** STOCKAGE=base : le contenu chiffré va dans PostgreSQL, car certains hébergeurs effacent leur disque à chaque redémarrage. */
const enBase = () => process.env.STOCKAGE === "base";
const racine = () => {
  const d = process.env.STORAGE_DIR;
  if (!d) throw new Error("STORAGE_DIR n'est pas configuré.");
  return path.resolve(d);
};
const cle = () => {
  const maitre = process.env.ENCRYPTION_KEY ?? "";
  if (!/^[0-9a-f]{64}$/i.test(maitre)) throw new Error("ENCRYPTION_KEY doit contenir 64 caractères hexadécimaux.");
  return Buffer.from(hkdfSync("sha256", Buffer.from(maitre, "hex"), "", "pret:fichiers:v1", 32));
};
const chemin = (storageKey: string) => {
  if (!/^\d{4}\/[0-9a-f-]{36}$/.test(storageKey)) throw new Error("Emplacement de fichier invalide.");
  return path.join(racine(), storageKey);
};

/** Le type est déduit du contenu. Le nom et le type annoncés par le navigateur ne sont pas crus. */
export function typeReel(b: Buffer): string | null {
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  if (b.subarray(4, 8).toString("latin1") === "ftyp") return "video/mp4";
  if (b.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) return "video/webm";
  if (b.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  return null;
}

/** Vérifie, chiffre et écrit le fichier, puis l'enregistre. En cas d'échec en base, le fichier est retiré du disque. */
export async function deposer<T>(ownerId: string, f: unknown, champ: string, suite: (tx: Tx, fileId: string) => Promise<T>, pour: keyof typeof ACCEPTES = "document"): Promise<T> {
  if (!(f instanceof File) || f.size === 0) throw new Refus("Choisissez un fichier.", champ);
  if (f.size > TAILLE_MAX) throw new Refus("Ce fichier dépasse 8 Mo. Choisissez un fichier plus léger.", champ);
  const clair = Buffer.from(await f.arrayBuffer());
  const mimeType = typeReel(clair);
  if (!mimeType || !ACCEPTES[pour].test(mimeType)) throw new Refus(pour === "publication" ? "Choisissez une image (JPG, PNG, WebP) ou une vidéo MP4 ou WebM." : pour === "portrait" ? "Envoyez une photo (JPG, PNG, WebP)." : "Envoyez une photo (JPG, PNG, WebP) ou un PDF.", champ);
  if ((await db.storedFile.count({ where: { ownerId, createdAt: { gt: new Date(Date.now() - 86_400_000) } } })) >= PAR_JOUR) throw new Refus("Vous avez envoyé trop de fichiers aujourd'hui. Réessayez demain.", champ);

  const id = randomUUID();
  const storageKey = `${new Date().getUTCFullYear()}/${id}`;
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", cle(), iv).setAAD(Buffer.from(id));
  const corps = Buffer.concat([c.update(clair), c.final()]);
  const chiffre = Buffer.concat([iv, c.getAuthTag(), corps]), destination = enBase() ? null : chemin(storageKey);
  if (destination) {
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, chiffre, { flag: "wx" });
  }
  try {
    return await db.$transaction(async (tx) => {
      await tx.storedFile.create({ data: { id, ownerId, storageKey, originalName: path.basename(f.name.replace(/[\u0000-\u001f"\\/]/g, "_")).slice(0, 120) || "fichier", mimeType, sizeBytes: clair.length, sha256: createHash("sha256").update(clair).digest("hex"), ...(!destination && { content: { create: { data: chiffre } } }) } });
      return suite(tx, id);
    });
  } catch (e) {
    if (destination) await rm(destination, { force: true });
    throw e;
  }
}

export async function ouvrir(f: { id: string; storageKey: string }): Promise<Buffer> {
  const emplacement = chemin(f.storageKey), contenu = await db.fileContent.findUnique({ where: { fileId: f.id } });
  const b = contenu ? Buffer.from(contenu.data) : await readFile(emplacement);
  const d = createDecipheriv("aes-256-gcm", cle(), b.subarray(0, 12), { authTagLength: 16 }).setAAD(Buffer.from(f.id)).setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]);
}
