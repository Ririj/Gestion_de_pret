"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { ICONES, type Groupe, type Lien } from "./liens";

const RACINES = ["/client", "/admin", "/agent", "/parrain"];
const actif = (chemin: string, href: string) => chemin === href || (!RACINES.includes(href) && chemin.startsWith(`${href}/`));

export function Liens({ groupes }: { groupes: Groupe[] }) {
  const chemin = usePathname();
  return (
    <div className="space-y-5">
      {groupes.map((g, i) => (
        <div key={g.titre ?? i}>
          {g.titre && <p className="mb-1.5 px-3 text-sm text-white/70">{g.titre}</p>}
          <ul className="space-y-0.5">
            {g.liens.map((l) => {
              const Icone = ICONES[l.icone], ici = actif(chemin, l.href);
              return <li key={l.href}><Link href={l.href} aria-current={ici ? "page" : undefined} className={`flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 leading-tight font-semibold ${ici ? "bg-white text-foret" : "text-white/90 hover:bg-white/10"}`}><Icone className="size-5 shrink-0" aria-hidden />{l.texte}</Link></li>;
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function BarreBasse({ liens }: { liens: Lien[] }) {
  const chemin = usePathname();
  return (
    <nav aria-label="Raccourcis" className="fixed inset-x-0 bottom-0 z-30 border-t border-trait bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="mx-auto grid max-w-xl grid-cols-5">
        {liens.map((l) => {
          const Icone = ICONES[l.icone], ici = actif(chemin, l.href);
          return <li key={l.href}><Link href={l.href} aria-current={ici ? "page" : undefined} className={`flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-bold ${ici ? "text-emeraude-fonce" : "text-sourdine"}`}><span className={`grid h-7 w-12 place-items-center rounded-full ${ici ? "bg-menthe" : ""}`}><Icone className="size-5" aria-hidden /></span>{l.texte}</Link></li>;
        })}
      </ul>
    </nav>
  );
}

export function MenuTiroir({ groupes }: { groupes: Groupe[] }) {
  const [ouvert, setOuvert] = useState(false);
  const chemin = usePathname();
  const bouton = useRef<HTMLButtonElement>(null);
  useEffect(() => setOuvert(false), [chemin]);
  return (
    <div className="lg:hidden" onKeyDown={(e) => { if (e.key === "Escape" && ouvert) { setOuvert(false); bouton.current?.focus(); } }}>
      <button ref={bouton} type="button" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)} className="flex min-h-12 items-center gap-2 rounded-lg px-3 font-bold text-foret">{ouvert ? <X aria-hidden /> : <Menu aria-hidden />}Menu</button>
      {ouvert && <nav aria-label="Principale" className="absolute inset-x-0 top-full max-h-[calc(100dvh-4.5rem)] overflow-y-auto bg-foret p-4"><Liens groupes={groupes} /></nav>}
    </div>
  );
}
