import { CentreAide } from "@/components/aide";

export const metadata = { title: "Aide" };

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  return <div className="conteneur py-10 lg:py-14"><CentreAide base="/aide" q={String((await searchParams).q ?? "").trim().slice(0, 80)} /></div>;
}
