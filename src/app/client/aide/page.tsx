import { CentreAide } from "@/components/aide";
import { db } from "@/lib/db";
import { clientCourant } from "@/modules/auth/client";

export const metadata = { title: "Centre d'aide" };

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { user } = await clientCourant();
  const vus = await db.tutorialProgress.findMany({ where: { userId: user.id }, include: { tutorial: true } });
  return <CentreAide base="/client/aide" q={String((await searchParams).q ?? "").trim().slice(0, 80)} suivi={new Map(vus.map((v) => [v.tutorial.slug, v]))} />;
}
