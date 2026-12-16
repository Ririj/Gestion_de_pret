"use client";
import { Download } from "lucide-react";
import { useRouter } from "next/navigation";

/** Mise en page d'un document à lire, télécharger ou imprimer. */
export function Papier({ pdf, children }: { pdf: string; children: React.ReactNode }) {
  const router = useRouter();
  return (
    <main className="conteneur max-w-3xl! py-8 print:p-0">
      <div className="mb-6 flex flex-wrap gap-3 print:hidden"><button type="button" onClick={() => router.back()} className="btn-secondaire">Retour</button><a href={pdf} download className="btn-principal"><Download className="size-5" aria-hidden />Télécharger le PDF</a><button type="button" onClick={() => window.print()} className="btn-secondaire">Imprimer</button></div>
      <article className="carte sm:p-10! print:border-0 print:p-0!">{children}</article>
    </main>
  );
}
