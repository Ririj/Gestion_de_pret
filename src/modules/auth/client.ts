import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { exiger } from "./session";

/** Session du client et identifiant de son dossier, seule source utilisée pour filtrer ses données. */
export const clientCourant = cache(async () => {
  const s = await exiger("espace.client");
  const borrower = await db.borrower.findUnique({ where: { userId: s.user.id } });
  if (!borrower) redirect("/");
  return { ...s, borrower };
});
