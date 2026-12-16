/**
 * Démarrage sur un hébergeur : `npm run start:serveur`.
 * Met la base à jour, pose les réglages initiaux, puis écoute sur toutes les interfaces (PORT, 3000 par défaut).
 * DEMO=oui et DEMO_MOT_DE_PASSE : ajoute des données fictives, seulement si la base ne contient aucun compte.
 */
import "dotenv/config";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import pg from "pg";

// CLE_SECRETE : valeur aléatoire générée par l'hébergeur. ENCRYPTION_KEY en est tirée, toujours de la même façon.
if (!process.env.ENCRYPTION_KEY && (process.env.CLE_SECRETE?.length ?? 0) >= 32)
  process.env.ENCRYPTION_KEY = createHash("sha256").update(`pret:cle:v1:${process.env.CLE_SECRETE}`).digest("hex");

// Adresse collée avec des espaces, des guillemets ou la commande psql ; chez Neon, l'accès direct est nécessaire aux migrations.
const adresse = process.env.DATABASE_URL?.match(/postgres(?:ql)?:\/\/[^\s'"]+/)?.[0];
if (process.env.DATABASE_URL && !adresse) { console.error("DATABASE_URL doit commencer par postgresql://"); process.exit(1); }
if (adresse) process.env.DATABASE_URL = adresse.replace(/-pooler(?=\.[^/@]*neon\.tech)/, "");

const manque = ["DATABASE_URL", "ENCRYPTION_KEY", "APP_URL", "STORAGE_DIR"].filter((v) => !process.env[v]);
if (manque.length) { console.error(`Variables à renseigner : ${manque.join(", ")} (ENCRYPTION_KEY peut être remplacée par CLE_SECRETE, 32 caractères aléatoires au moins)`); process.exit(1); }
if (!/^[0-9a-f]{64}$/i.test(process.env.ENCRYPTION_KEY)) { console.error("ENCRYPTION_KEY doit contenir 64 caractères hexadécimaux."); process.exit(1); }
mkdirSync(process.env.STORAGE_DIR, { recursive: true });

const lancer = (nom, ...args) => {
  const r = spawnSync(process.execPath, args, { stdio: "inherit" });
  if (r.status !== 0) { console.error(`Échec : ${nom}`); process.exit(1); }
};
lancer("mise à jour de la base", "node_modules/prisma/build/index.js", "migrate", "deploy");

let demo = false;
if (process.env.DEMO === "oui") {
  if (!process.env.DEMO_MOT_DE_PASSE) { console.error("DEMO=oui demande DEMO_MOT_DE_PASSE."); process.exit(1); }
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  demo = (await c.query(`SELECT count(*)::int n FROM "User"`)).rows[0].n === 0;
  await c.end();
}
lancer("réglages initiaux", "node_modules/tsx/dist/cli.mjs", "prisma/seed.ts", ...(demo ? ["--demo"] : []));

const s = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "0.0.0.0", "-p", process.env.PORT || "3000"], { stdio: "inherit" });
for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => s.kill(signal));
s.on("exit", (code) => process.exit(code ?? 0));
