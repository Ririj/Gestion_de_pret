/**
 * Sauvegarde la base et les documents chiffrés : `npm run sauvegarder -- <dossier>`.
 * Chaque sauvegarde est aussitôt restaurée dans une base temporaire et comparée à l'original : une sauvegarde jamais relue ne vaut rien.
 * La clé ENCRYPTION_KEY n'est jamais copiée : à garder séparément, sans elle les documents sont illisibles.
 */
import "dotenv/config";
import { execFileSync } from "node:child_process";
import { createDecipheriv, createHash, hkdfSync } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import pg from "pg";

const dossier = path.resolve(process.argv[2] ?? process.env.SAUVEGARDES_DIR ?? "");
if (!process.argv[2] && !process.env.SAUVEGARDES_DIR) throw new Error("Indiquez le dossier : npm run sauvegarder -- D:/sauvegardes");
const GARDER = 30, source = new URL(process.env.DATABASE_URL), stockage = path.resolve(process.env.STORAGE_DIR);
source.search = "";
const base = (nom) => { const u = new URL(source); u.pathname = `/${nom}`; return u.href; };
const nom = source.pathname.slice(1), quand = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-"), fichier = path.join(dossier, `${nom}_${quand}.dump`), temporaire = `verif_${process.pid}_${Date.now()}`;
const requete = async (url, f) => { const c = new pg.Client(url); await c.connect(); try { return await f(c); } finally { await c.end(); } };
/** Nombre de lignes et empreinte du contenu de chaque table. */
const empreinte = (url) => requete(url, async (c) => {
  const o = {};
  for (const { t } of (await c.query(`SELECT tablename t FROM pg_tables WHERE schemaname='public' ORDER BY 1`)).rows) { const { n, h } = (await c.query(`SELECT count(*)::int n, md5(coalesce(string_agg(md5(x::text),'' ORDER BY md5(x::text)),'')) h FROM "${t}" x`)).rows[0]; o[t] = `${n}:${h}`; }
  return o;
});

mkdirSync(path.join(dossier, "documents"), { recursive: true });
execFileSync("pg_dump", ["-Fc", "-f", fichier, source.href], { stdio: "inherit" });
// Les documents ne changent jamais après leur dépôt : seuls les nouveaux sont copiés, aucun n'est effacé.
if (existsSync(stockage)) cpSync(stockage, path.join(dossier, "documents"), { recursive: true, force: false, errorOnExist: false });

await requete(base("postgres"), (c) => c.query(`CREATE DATABASE "${temporaire}"`));
try {
  execFileSync("pg_restore", ["--no-owner", "--exit-on-error", "-d", base(temporaire), fichier], { stdio: "inherit" });
  const [a, b] = [await empreinte(source.href), await empreinte(base(temporaire))], ecarts = Object.keys({ ...a, ...b }).filter((t) => a[t] !== b[t]);
  // Une application en service peut écrire pendant la copie : seules les tables de suivi ont le droit de différer.
  const graves = ecarts.filter((t) => !["Session", "LoginHistory", "UsageCounter"].includes(t));
  if (graves.length) throw new Error(`La copie diffère de l'original : ${graves.join(", ")}. Relancez quand l'application est au repos.`);
  const cle = Buffer.from(hkdfSync("sha256", Buffer.from(process.env.ENCRYPTION_KEY, "hex"), "", "pret:fichiers:v1", 32));
  const fichiers = await requete(base(temporaire), async (c) => (await c.query(`SELECT s.id, s."storageKey" k, s.sha256 h, c.data FROM "StoredFile" s LEFT JOIN "FileContent" c ON c."fileId"=s.id`)).rows), illisibles = fichiers.filter((f) => {
    try { const x = f.data ?? readFileSync(path.join(dossier, "documents", f.k)), d = createDecipheriv("aes-256-gcm", cle, x.subarray(0, 12), { authTagLength: 16 }).setAAD(Buffer.from(f.id)).setAuthTag(x.subarray(12, 28)); return createHash("sha256").update(Buffer.concat([d.update(x.subarray(28)), d.final()])).digest("hex") !== f.h; } catch { return true; }
  });
  writeFileSync(`${fichier}.json`, JSON.stringify({ date: new Date().toISOString(), base: nom, tables: Object.fromEntries(Object.entries(b).map(([t, v]) => [t, Number(v.split(":")[0])])), documents: fichiers.length, illisibles: illisibles.map((f) => f.id) }, null, 1));
  console.log(`Sauvegarde vérifiée : ${fichier} (${Math.ceil(statSync(fichier).size / 1024)} Ko), ${Object.keys(b).length} tables identiques, ${fichiers.length - illisibles.length} document(s) lisible(s) sur ${fichiers.length}.`);
  if (illisibles.length) { console.error("Attention : des documents sont absents ou illisibles. Voir le fichier .json."); process.exitCode = 2; }
  const anciennes = readdirSync(dossier).filter((f) => new RegExp(`^${nom}_\\d{4}-\\d{2}-\\d{2}-\\d{2}-\\d{2}-\\d{2}\\.dump$`).test(f)).sort().slice(0, -GARDER);
  for (const f of anciennes) for (const x of [f, `${f}.json`]) rmSync(path.join(dossier, x), { force: true });
} catch (e) { rmSync(fichier, { force: true }); throw e; } finally { await requete(base("postgres"), (c) => c.query(`DROP DATABASE IF EXISTS "${temporaire}" WITH (FORCE)`)); }
