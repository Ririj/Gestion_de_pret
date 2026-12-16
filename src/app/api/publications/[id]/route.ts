import { db } from "@/lib/db";
import { memeOrigine } from "@/lib/origine";
import { sessionCourante } from "@/modules/auth/session";
import { publicationsPour } from "@/modules/contenus/publications";

/** Enregistre une lecture par client, seulement pour une publication qui lui est destinée. */
export async function POST(r: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!memeOrigine(r)) return new Response(null, { status: 403 });
  const s = await sessionCourante(), { id } = await params;
  const client = s && (await db.borrower.findUnique({ where: { userId: s.user.id } }));
  if (!s || !client || !(await publicationsPour(client.id)).some((p) => p.id === id)) return new Response(null, { status: 404 });
  await db.publicationView.createMany({ data: { publicationId: id, userId: s.user.id }, skipDuplicates: true });
  return new Response(null, { status: 204 });
}
