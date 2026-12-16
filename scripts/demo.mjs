/** Remet la base de développement à zéro avec des données fictives. Refuse s'il existe un vrai compte. */
import "dotenv/config";
import { execSync } from "node:child_process";
import pg from "pg";

const c = new pg.Client({ connectionString: process.env.DATABASE_URL.replace(/\?.*/, "") });
await c.connect();
const { rows } = await c.query(`SELECT to_regclass('"User"') IS NOT NULL AS existe`);
const reels = rows[0].existe ? (await c.query(`SELECT count(*)::int AS n FROM "User" WHERE NOT "isDemo"`)).rows[0].n : 0;
await c.end();
if (reels > 0 && !process.argv.includes("--effacer-les-vrais-comptes")) {
  console.error(`Cette base contient ${reels} compte(s) réel(s). Rien n'a été effacé.\nPour tout effacer définitivement : npm run db:demo -- --effacer-les-vrais-comptes`);
  process.exit(1);
}
execSync("npx prisma migrate reset --force", { stdio: "inherit" });
execSync("npx tsx prisma/seed.ts --demo", { stdio: "inherit" });
