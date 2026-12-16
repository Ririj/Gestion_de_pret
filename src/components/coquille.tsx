import Link from "next/link";
import { LogOut, ShieldCheck } from "lucide-react";
import { GardeSession } from "./garde-session";
import { Logo } from "./marque/logo";
import { BarreBasse, Liens, MenuTiroir } from "./navigation/menu";
import type { Groupe, Lien } from "./navigation/liens";
import { deconnecter } from "@/modules/auth/actions";
import type { SessionActive } from "@/modules/auth/session";
import { lireParametres } from "@/modules/parametres/parametres";

export async function Coquille({ session, groupes, barre, titre, accueil, outils, children }: { session: SessionActive; groupes: Groupe[]; barre?: Lien[]; titre: string; accueil: string; outils?: React.ReactNode; children: React.ReactNode }) {
  const p = await lireParametres();
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">Aller au contenu</a>
      <aside aria-label="Menu" className="sticky top-0 hidden h-dvh flex-col gap-7 overflow-y-auto bg-foret p-5 lg:flex">
        <Link href={accueil} aria-label="Accueil de l'espace"><Logo clair /></Link>
        <nav aria-label="Principale"><Liens groupes={groupes} /></nav>
      </aside>
      <div className="min-w-0">
        {session.user.isDemo && <aside aria-label="Démonstration" className="bg-or px-4 py-1.5 text-center text-sm font-bold text-foret-fonce">Compte de démonstration : toutes les données sont fictives.</aside>}
        <header className="sticky top-0 z-20 border-b border-trait bg-ivoire/95 backdrop-blur">
          <div className="flex min-h-16 items-center justify-between gap-3 px-4 sm:px-8">
            <div className="flex items-center gap-3">{barre ? <Link href={accueil} aria-label="Accueil de l'espace" className="lg:hidden"><Logo /></Link> : <MenuTiroir groupes={groupes} />}<p className="hidden font-bold text-foret lg:block">{titre}</p></div>
            <div className="flex items-center gap-1">
              {outils}
              <Link href="/securite" className="flex min-h-12 items-center gap-2 rounded-lg px-3 font-bold text-foret hover:bg-menthe"><ShieldCheck className="size-5" aria-hidden /><span className="sr-only sm:not-sr-only">Ma sécurité</span></Link>
              <form action={deconnecter}><button type="submit" className="flex min-h-12 items-center gap-2 rounded-lg px-3 font-bold text-foret hover:bg-menthe"><LogOut className="size-5" aria-hidden /><span className="sr-only sm:not-sr-only">Me déconnecter</span></button></form>
            </div>
          </div>
        </header>
        <main id="contenu" className={`mx-auto max-w-6xl px-4 py-7 sm:px-8 lg:py-10 ${barre ? "pb-28 lg:pb-10" : ""}`}>{children}</main>
      </div>
      {barre && <BarreBasse liens={barre} />}
      <GardeSession resteMs={session.resteMs} avertissementMs={p["session.avertissement_minutes"] * 60_000} />
    </div>
  );
}
