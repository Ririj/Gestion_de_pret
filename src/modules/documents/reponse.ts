import "server-only";
import { sessionCourante } from "@/modules/auth/session";

export const introuvable = () => new Response("Document introuvable.", { status: 404, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" } });

/** Compte entièrement authentifié, ou null. Pour les adresses qui renvoient un fichier plutôt qu'une page. */
export async function compteComplet() {
  const s = await sessionCourante();
  return s && (!s.equipe || s.mfaOk) ? s : null;
}

const TYPES = { pdf: "application/pdf", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" } as const;
/** Document privé : jamais gardé en mémoire par un intermédiaire, toujours téléchargé. */
export function fichier(contenu: Buffer, nom: string, type: keyof typeof TYPES) {
  return new Response(new Uint8Array(contenu), { headers: {
    "Content-Type": TYPES[type], "Content-Length": String(contenu.length), "Content-Disposition": `attachment; filename="${nom.replace(/[^\w.-]/g, "_")}.${type}"`,
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
  } });
}
