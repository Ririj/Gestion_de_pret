/** Deux chemins qui montent vers un même point : le projet et sa solution. */
export function Symbole({ className = "size-10" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <rect width="40" height="40" rx="10" fill="#16866a" />
      <path d="M9 30V22a7 7 0 0 1 7-7h6" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
      <path d="M17 30v-3a4 4 0 0 1 4-4h3a7 7 0 0 0 7-7v-1" fill="none" stroke="#e4f3ec" strokeOpacity=".65" strokeWidth="4" strokeLinecap="round" />
      <circle cx="30" cy="10" r="3.4" fill="#d8b76a" />
    </svg>
  );
}

export function Logo({ clair = false }: { clair?: boolean }) {
  return (
    <span className="flex items-center gap-3">
      <Symbole className="size-10 shrink-0" />
      <span className={`text-[0.95rem] leading-[1.15] font-extrabold ${clair ? "text-white" : "text-foret"}`}>
        Obtenez facilement
        <br />
        votre prêt
      </span>
    </span>
  );
}
