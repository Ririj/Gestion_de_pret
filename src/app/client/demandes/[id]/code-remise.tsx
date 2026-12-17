"use client";
import { useState, useTransition } from "react";
import { Bandeau } from "@/components/ui/bandeau";
import { afficherCodeRemise } from "@/modules/demandes/actions";

/** Le client montre ce code à l'agent seulement après avoir compté l'argent avec lui. */
export function CodeRemise({ id }: { id: string }) {
  const [r, setR] = useState<{ code?: string; message?: string }>({});
  const [occupe, demarrer] = useTransition();
  return (
    <div className="mt-4 space-y-3">
      <p>Le jour de la remise, comptez l&apos;argent avec l&apos;agent. Ensuite seulement, affichez votre code et dictez-le-lui.</p>
      {r.message && <Bandeau ton="erreur">{r.message}</Bandeau>}
      {r.code && <div className="rounded-xl bg-menthe p-5 text-center"><p>Votre code de remise, valable 5 minutes :</p><p className="mt-2 text-4xl font-bold tracking-[0.3em]" aria-live="polite">{r.code}</p></div>}
      <button type="button" disabled={occupe} onClick={() => demarrer(async () => setR(await afficherCodeRemise(id)))} className="btn-secondaire w-full">{r.code ? "Afficher un nouveau code" : "J'ai compté l'argent : afficher mon code"}</button>
    </div>
  );
}
