"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";

const LIENS = [["/#etapes", "Comment ça marche"], ["/#offres", "Offres"], ["/#garanties", "Garanties"], ["/#questions", "Questions"]] as const;

export function MenuPublic() {
  const [ouvert, setOuvert] = useState(false);
  useEffect(() => {
    if (!ouvert) return;
    const fermer = (e: KeyboardEvent) => { if (e.key === "Escape") setOuvert(false); };
    document.addEventListener("keydown", fermer);
    return () => document.removeEventListener("keydown", fermer);
  }, [ouvert]);
  return (
    <>
      <nav aria-label="Principale" className="hidden items-center gap-6 lg:flex">
        {LIENS.map(([h, t]) => <Link key={h} href={h} className="py-3 font-semibold hover:text-emeraude-fonce">{t}</Link>)}
        <Link href="/connexion" className="btn-secondaire">Me connecter</Link>
        <Link href="/inscription" className="btn-principal">Créer mon compte</Link>
      </nav>
      <button type="button" className="grid size-12 place-items-center rounded-lg text-foret lg:hidden" aria-expanded={ouvert} aria-controls="menu-mobile" onClick={() => setOuvert(!ouvert)}>
        {ouvert ? <X aria-hidden /> : <Menu aria-hidden />}<span className="sr-only">{ouvert ? "Fermer le menu" : "Ouvrir le menu"}</span>
      </button>
      {ouvert && (
        <nav id="menu-mobile" aria-label="Principale" className="absolute inset-x-0 top-full grid gap-1 border-b border-trait bg-ivoire px-5 py-4 lg:hidden" onClick={() => setOuvert(false)}>
          {LIENS.map(([h, t]) => <Link key={h} href={h} className="flex min-h-12 items-center text-lg font-semibold">{t}</Link>)}
          <Link href="/inscription" className="btn-principal mt-2">Créer mon compte</Link>
          <Link href="/connexion" className="btn-secondaire mt-2">Me connecter</Link>
        </nav>
      )}
    </>
  );
}
