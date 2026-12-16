"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { accueilPour, exigerCompte } from "@/modules/auth/session";

export async function toutMarquerLu() {
  const { user } = await exigerCompte();
  await db.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/", "layout");
}

export async function ouvrirNotification(f: FormData) {
  const s = await exigerCompte();
  const id = z.uuid().safeParse(f.get("id"));
  const n = id.success ? await db.notification.findFirst({ where: { id: id.data, userId: s.user.id } }) : null;
  if (n && !n.readAt) await db.notification.update({ where: { id: n.id }, data: { readAt: new Date() } });
  revalidatePath("/", "layout");
  redirect(n?.href && /^\/(?!\/)/.test(n.href) ? n.href : accueilPour(s));
}
