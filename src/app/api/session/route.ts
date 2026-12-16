import { fermerSession, prolongerSession, sessionCourante } from "@/modules/auth/session";

const SANS_CACHE = { headers: { "Cache-Control": "no-store" } };
const memeOrigine = (r: Request) => r.headers.get("sec-fetch-site") === "same-origin" || new URL(r.headers.get("origin") ?? "http://x").host === r.headers.get("host");

/** État de la session, sans la prolonger. */
export async function GET() {
  return Response.json({ resteMs: (await sessionCourante())?.resteMs ?? null }, SANS_CACHE);
}

/** Appelée uniquement après un clic, une saisie ou un toucher. */
export async function POST(r: Request) {
  if (!memeOrigine(r)) return new Response(null, { status: 403 });
  return Response.json({ resteMs: await prolongerSession() }, SANS_CACHE);
}

export async function DELETE(r: Request) {
  if (!memeOrigine(r)) return new Response(null, { status: 403 });
  await fermerSession("deconnexion");
  return Response.json({ resteMs: null }, SANS_CACHE);
}
