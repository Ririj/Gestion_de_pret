import { PageTutoriel } from "@/components/aide";
import { trouverTutoriel } from "@/modules/contenus/tutoriels";

type Props = { params: Promise<{ slug: string }> };
export const generateMetadata = async ({ params }: Props) => ({ title: trouverTutoriel((await params).slug)?.titre ?? "Tutoriel" });

export default async function Page({ params }: Props) {
  const { slug } = await params;
  return <div className="conteneur py-10 lg:py-14"><PageTutoriel key={slug} slug={slug} base="/aide" connecte={false} /></div>;
}
