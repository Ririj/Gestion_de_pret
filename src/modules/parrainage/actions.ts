"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { clientCourant } from "@/modules/auth/client";
import { exiger } from "@/modules/auth/session";
import { genererCode, revoquerCode, utiliserCode } from "./parrainage";

export type EtatCode = { message?: string; code?: string; minutes?: number };

export async function creerCode(): Promise<EtatCode> {
  const { user } = await exiger("espace.parrain");
  const r = await genererCode(user.id);
  revalidatePath("/parrain");
  return r.ok ? { code: r.code, minutes: r.minutes } : { message: r.message };
}

export async function annulerCode(f: FormData) {
  const { user } = await exiger("espace.parrain");
  const id = z.uuid().safeParse(f.get("id"));
  if (id.success) await revoquerCode(user.id, id.data);
  revalidatePath("/parrain");
}

export async function validerRecommandation(_: EtatCode, f: FormData): Promise<EtatCode> {
  const { user, borrower } = await clientCourant();
  if (!user.emailVerifiedAt) redirect("/client/verification");
  const r = await utiliserCode({ borrowerId: borrower.id, userId: user.id }, String(f.get("code") ?? "").slice(0, 20));
  if (!r.ok) return { message: r.message };
  revalidatePath("/client", "layout");
  return {};
}
