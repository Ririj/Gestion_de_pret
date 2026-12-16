import { db } from "@/lib/db";
import { sessionCourante } from "@/modules/auth/session";
import { consulter, visiblesPar } from "@/modules/messagerie/messagerie";

const SANS_CACHE = { headers: { "Cache-Control": "no-store" } };

/** Appelée toutes les quelques secondes par une conversation ouverte. Ne prolonge pas la session. */
export async function POST(r: Request, { params }: { params: Promise<{ id: string }> }) {
  if (r.headers.get("sec-fetch-site") !== "same-origin" && new URL(r.headers.get("origin") ?? "http://x").host !== r.headers.get("host")) return new Response(null, { status: 403 });
  const s = await sessionCourante(), { id } = await params;
  if (!s || (s.equipe && !s.mfaOk) || !/^[0-9a-f-]{36}$/i.test(id)) return new Response(null, { status: 404 });
  const c = await db.conversation.findUnique({ where: { id }, include: { borrower: true } });
  if (!c) return new Response(null, { status: 404 });
  const client = c.borrower.userId === s.user.id;
  if (!client && !(await db.conversation.count({ where: { id, ...visiblesPar({ id: s.user.id, permissions: s.permissions }) } }))) return new Response(null, { status: 404 });
  return Response.json({ repere: await consulter(id, client ? "client" : "equipe", c.borrower.userId) }, SANS_CACHE);
}
