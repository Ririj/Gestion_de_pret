/** Next.js appelle cette fonction une fois, au démarrage du serveur. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.TACHES !== "non") (await import("@/modules/taches/planificateur")).planifier();
}
