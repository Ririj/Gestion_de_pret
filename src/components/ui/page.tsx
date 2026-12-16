import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export function EnTete({ titre, intro, retour, action }: { titre: string; intro?: string; retour?: [string, string]; action?: React.ReactNode }) {
  return (
    <header className="mb-7">
      {retour && <Link href={retour[0]} className="mb-3 inline-flex min-h-11 items-center gap-2 font-bold text-emeraude-fonce hover:underline"><ArrowLeft className="size-5" aria-hidden />{retour[1]}</Link>}
      <div className="flex flex-wrap items-end justify-between gap-4"><div className="min-w-0"><h1 className="text-3xl">{titre}</h1>{intro && <p className="mt-2 max-w-2xl">{intro}</p>}</div>{action}</div>
    </header>
  );
}

export function Vide({ titre, children }: { titre: string; children?: React.ReactNode }) {
  return <div className="rounded-xl border border-dashed border-[#a9b8b0] px-6 py-10"><h2 className="text-xl">{titre}</h2>{children && <div className="mt-2 max-w-prose space-y-4">{children}</div>}</div>;
}

export function Donnees({ lignes }: { lignes: (readonly [string, React.ReactNode])[] }) {
  return <dl className="divide-y divide-trait">{lignes.map(([k, v]) => <div key={k} className="flex items-baseline justify-between gap-6 py-2.5"><dt className="text-sourdine">{k}</dt><dd className="montant text-right font-bold whitespace-normal">{v}</dd></div>)}</dl>;
}
