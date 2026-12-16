import { NextResponse } from "next/server";
import { auditer } from "@/lib/audit";
import { db } from "@/lib/db";
import { origineRequete, sessionCourante } from "@/modules/auth/session";
import { droitDeLecture } from "@/modules/fichiers/acces";
import { ouvrir } from "@/modules/fichiers/stockage";

const absent = () => new NextResponse("Fichier introuvable.", { status: 404, headers: { "Cache-Control": "no-store" } });

/** Seul accès aux fichiers. Chaque consultation d'un document de client par l'équipe est journalisée. */
export async function GET(r: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await sessionCourante();
  if (!s || (s.equipe && !s.mfaOk) || !/^[0-9a-f-]{36}$/i.test(id)) return absent();
  const f = await db.storedFile.findUnique({ where: { id } });
  const droit = f && (await droitDeLecture(s, f));
  if (!f || !droit) return absent();
  const contenu = await ouvrir(f);
  if (droit.audit) await auditer({ auteur: s.user.id, action: "fichier.consulte", type: "StoredFile", id, ip: (await origineRequete()).ipAddress });
  const entetes = {
    "Content-Type": f.mimeType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Accept-Ranges": "bytes",
    "Content-Security-Policy": "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox",
    "Content-Disposition": `${/^(image|video)\//.test(f.mimeType) ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.originalName)}`,
  };
  // Les iPhone lisent une vidéo par morceaux.
  const p = r.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (p && (p[1] || p[2])) {
    const debut = p[1] ? Number(p[1]) : Math.max(0, contenu.length - Number(p[2]));
    const fin = p[1] && p[2] ? Math.min(Number(p[2]), contenu.length - 1) : contenu.length - 1;
    if (debut > fin) return new NextResponse(null, { status: 416, headers: { "Content-Range": `bytes */${contenu.length}` } });
    const part = contenu.subarray(debut, fin + 1);
    return new NextResponse(new Uint8Array(part), { status: 206, headers: { ...entetes, "Content-Length": String(part.length), "Content-Range": `bytes ${debut}-${fin}/${contenu.length}` } });
  }
  return new NextResponse(new Uint8Array(contenu), { headers: { ...entetes, "Content-Length": String(contenu.length) } });
}
