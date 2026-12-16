import { PageTutoriel } from "@/components/aide";
import { db } from "@/lib/db";
import { clientCourant } from "@/modules/auth/client";
import { trouverTutoriel } from "@/modules/contenus/tutoriels";

type Props = { params: Promise<{ slug: string }> };
export const generateMetadata = async ({ params }: Props) => ({ title: trouverTutoriel((await params).slug)?.titre ?? "Tutoriel" });

export default async function Page({ params }: Props) {
  const { user } = await clientCourant(), { slug } = await params;
  const s = await db.tutorialProgress.findFirst({ where: { userId: user.id, tutorial: { slug } } });
  return <PageTutoriel key={slug} slug={slug} base="/client/aide" debut={s?.currentStep ?? 0} connecte />;
}
