import Link from "next/link";
import { Logo } from "@/components/marque/logo";
import { MenuPublic } from "@/components/navigation/menu-public";
import { lireParametres } from "@/modules/parametres/parametres";

export const dynamic = "force-dynamic";

const PIED = [["/simulateur", "Simuler un prêt"], ["/#offres", "Offres et conditions"], ["/#questions", "Questions fréquentes"], ["/aide", "Aide en images"], ["/confidentialite", "Confidentialité"], ["/conditions", "Conditions d'utilisation"]] as const;

export default async function Public({ children }: { children: React.ReactNode }) {
  const p = await lireParametres();
  const contacts = [p["contact.telephone"], p["contact.email"], p["contact.adresse"]].filter(Boolean);
  return (
    <>
      <a href="#contenu" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">Aller au contenu</a>
      <header className="sticky top-0 z-30 border-b border-trait bg-ivoire/95 backdrop-blur">
        <div className="conteneur flex h-18 items-center justify-between gap-4">
          <Link href="/" aria-label="Accueil"><Logo /></Link>
          <MenuPublic />
        </div>
      </header>
      <main id="contenu">{children}</main>
      <footer className="bg-foret-fonce text-white/85">
        <div className="conteneur grid gap-10 py-12 md:grid-cols-[1.4fr_1fr_1fr]">
          <div><Logo clair /><p className="mt-4 max-w-sm">Votre projet mérite une solution.</p></div>
          <nav aria-label="Pied de page" className="grid content-start gap-1">
            {PIED.map(([h, t]) => <Link key={h} href={h} className="py-1.5 hover:text-white hover:underline">{t}</Link>)}
          </nav>
          <div id="contact"><h2 className="text-lg text-white">Nous contacter</h2>
            {contacts.length ? contacts.map((c) => <p key={c} className="mt-2">{c}</p>) : <p className="mt-2">Connectez-vous à votre espace pour joindre le service clientèle.</p>}
          </div>
        </div>
      </footer>
    </>
  );
}
