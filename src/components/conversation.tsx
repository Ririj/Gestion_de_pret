"use client";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { Paperclip, Send, X } from "lucide-react";
import { alleger, type ActionFormulaire } from "@/components/formulaire";
import { Bandeau } from "@/components/ui/bandeau";

/** Vérifie régulièrement s'il y a du nouveau et marque les messages comme lus. S'arrête quand l'onglet est caché. */
export function Direct({ id }: { id: string }) {
  const router = useRouter();
  useEffect(() => {
    let repere: string | undefined, actif = true;
    const voir = async () => {
      if (document.hidden) return;
      try {
        const r = await fetch(`/api/conversations/${id}`, { method: "POST" });
        if (!r.ok || !actif) return;
        const { repere: n } = await r.json();
        if (n !== repere) { repere = n; router.refresh(); }
      } catch { /* Réseau coupé : nouvel essai au passage suivant. */ }
    };
    void voir();
    const t = setInterval(voir, 4000);
    document.addEventListener("visibilitychange", voir);
    return () => { actif = false; clearInterval(t); document.removeEventListener("visibilitychange", voir); };
  }, [id, router]);
  return null;
}

const SUITES = [["EN_COURS", "Garder en cours"], ["ATTENTE_CLIENT", "Attendre la réponse du client"], ["RESOLU", "Marquer comme résolu"]] as const;

/** Zone de saisie. Elle se vide après l'envoi et garde le texte si l'envoi échoue. */
export function Composeur({ id, action, equipe = false }: { id: string; action: ActionFormulaire; equipe?: boolean }) {
  const [etat, envoyer, enCours] = useActionState(action, {});
  const [message, setMessage] = useState(""), [fichier, setFichier] = useState<File>(), [interne, setInterne] = useState(false), [prepare, setPrepare] = useState(false);
  const choix = useRef<HTMLInputElement>(null);
  useEffect(() => { if (etat.succes) { setMessage(""); setFichier(undefined); setInterne(false); if (choix.current) choix.current.value = ""; } }, [etat]);
  const erreur = etat.erreurs?.message ?? etat.erreurs?.piece ?? (etat.succes ? undefined : etat.message);

  async function soumettre(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    setPrepare(true);
    f.delete("piece");
    if (fichier) f.set("piece", await alleger(fichier));
    setPrepare(false);
    startTransition(() => envoyer(f));
  }
  const occupe = enCours || prepare;
  return (
    <form onSubmit={soumettre} className={`mt-6 rounded-xl border p-4 ${interne ? "border-or bg-or-pale" : "border-trait bg-white"}`}>
      {erreur && <div className="mb-3"><Bandeau ton="erreur">{erreur}</Bandeau></div>}
      <input type="hidden" name="id" value={id} />
      <label htmlFor="message" className="mb-1.5 block font-bold">{interne ? "Note interne, invisible pour le client" : "Votre message"}</label>
      <textarea id="message" name="message" rows={3} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} className="champ" />
      {equipe && <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="interne" value="oui" checked={interne} onChange={(e) => setInterne(e.target.checked)} className="size-5 accent-emeraude" />Note interne</label>
        {!interne && <label className="flex min-h-11 flex-wrap items-center gap-x-3">Après l&apos;envoi<select name="etat" className="champ w-auto!">{SUITES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>}
      </div>}
      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="relative flex min-h-12 min-w-0 items-center gap-2 rounded-lg px-2 font-bold text-emeraude-fonce focus-within:outline-3 focus-within:outline-emeraude hover:bg-menthe"><Paperclip className="size-5 shrink-0" aria-hidden /><span className="truncate">{fichier?.name ?? "Joindre"}</span><input ref={choix} type="file" name="piece" aria-label="Joindre une photo ou un PDF" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setFichier(e.target.files?.[0])} className="absolute inset-0 w-full cursor-pointer opacity-0" /></div>
        {fichier && <button type="button" aria-label="Retirer la pièce jointe" onClick={() => { setFichier(undefined); if (choix.current) choix.current.value = ""; }} className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-brume"><X className="size-5" aria-hidden /></button>}
        <button type="submit" disabled={occupe} className="btn-principal ml-auto shrink-0"><Send className="size-5" aria-hidden />{occupe ? "Envoi…" : interne ? "Ajouter" : "Envoyer"}</button>
      </div>
    </form>
  );
}
