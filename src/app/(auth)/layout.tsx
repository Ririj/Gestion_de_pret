import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/marque/logo";
import { accueilPour, sessionCourante } from "@/modules/auth/session";

export default async function Auth({ children }: { children: React.ReactNode }) {
  const s = await sessionCourante();
  if (s) redirect(accueilPour(s));
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="hidden bg-foret p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <Link href="/" aria-label="Accueil"><Logo clair /></Link>
        <div><p className="text-4xl leading-tight font-bold tracking-tight">Votre projet mérite une solution.</p><p className="mt-5 max-w-md border-t border-or pt-5 text-lg text-white/85">Vos informations restent privées. Votre session se ferme seule après une période sans activité.</p></div>
        <Link href="/confidentialite" className="font-bold underline underline-offset-4">Nos engagements de confidentialité</Link>
      </aside>
      <main className="px-5 py-8 sm:px-10 lg:py-14">
        <div className="mx-auto max-w-lg"><Link href="/" aria-label="Accueil" className="mb-10 inline-block lg:hidden"><Logo /></Link>{children}</div>
      </main>
    </div>
  );
}
