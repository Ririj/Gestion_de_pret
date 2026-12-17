"use client";
import { useCallback, useEffect, useRef, useState } from "react";

const PING_MS = 60_000;

/**
 * Le serveur décide seul de l'expiration. Ce composant lui signale les actions réelles
 * (clic, saisie, toucher) au plus une fois par minute, et prévient l'utilisateur avant la fin.
 */
export function GardeSession({ resteMs, avertissementMs }: { resteMs: number; avertissementMs: number }) {
  const dialogue = useRef<HTMLDialogElement>(null);
  const echeance = useRef(0);
  const dernierPing = useRef(0);
  const [secondes, setSecondes] = useState(0);

  const synchroniser = useCallback(async (method: "GET" | "POST") => {
    try {
      const lire = async (m: "GET" | "POST") => ((await (await fetch("/api/session", { method: m, cache: "no-store" })).json()) as { resteMs: number | null }).resteMs;
      let reste = await lire(method);
      // La session vient peut-être d'être renouvelée (second facteur, mot de passe) : on revérifie avec le nouveau jeton.
      if (reste === null) { await new Promise((ok) => setTimeout(ok, 1500)); reste = await lire("GET"); }
      if (reste === null) return window.location.assign("/connexion?motif=expiree");
      echeance.current = Date.now() + reste;
      if (reste > avertissementMs) dialogue.current?.close();
    } catch {
      // Hors connexion : nouvel essai au prochain passage ; le serveur reste l'arbitre.
    }
  }, [avertissementMs]);

  useEffect(() => {
    echeance.current = Date.now() + resteMs;
    const activite = () => {
      if (dialogue.current?.open || Date.now() - dernierPing.current < PING_MS) return;
      dernierPing.current = Date.now();
      void synchroniser("POST");
    };
    const evenements = ["pointerdown", "keydown", "input"] as const;
    evenements.forEach((e) => window.addEventListener(e, activite, { passive: true }));
    const tic = window.setInterval(() => {
      const reste = echeance.current - Date.now();
      setSecondes(Math.max(0, Math.ceil(reste / 1000)));
      if (reste <= 0) void synchroniser("GET");
      else if (reste <= avertissementMs && !dialogue.current?.open) {
        dialogue.current?.showModal();
        // Un autre onglet a pu prolonger la session.
        void synchroniser("GET");
      }
    }, 1000);
    return () => { evenements.forEach((e) => window.removeEventListener(e, activite)); window.clearInterval(tic); };
  }, [resteMs, avertissementMs, synchroniser]);

  const quitter = async () => {
    await fetch("/api/session", { method: "DELETE" }).catch(() => undefined);
    window.location.assign("/connexion?motif=deconnexion");
  };
  return (
    <dialog ref={dialogue} onCancel={(e) => e.preventDefault()} aria-labelledby="titre-session" className="m-auto w-[min(92vw,28rem)] rounded-xl bg-white p-6 text-encre backdrop:bg-foret-fonce/70">
      <h2 id="titre-session" className="text-xl">Votre session va bientôt expirer pour protéger votre compte.</h2>
      <p className="mt-3">Souhaitez-vous continuer ? Déconnexion dans <strong className="montant">{Math.floor(secondes / 60)} min {String(secondes % 60).padStart(2, "0")} s</strong>.</p>
      <div className="mt-6 grid gap-3"><button type="button" className="btn-principal" onClick={() => { dernierPing.current = Date.now(); void synchroniser("POST"); }}>Continuer ma session</button><button type="button" className="btn-secondaire" onClick={quitter}>Me déconnecter</button></div>
    </dialog>
  );
}
