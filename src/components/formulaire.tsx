"use client";
import { startTransition, useActionState, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Camera, CircleAlert, FileUp } from "lucide-react";
import { Bandeau } from "@/components/ui/bandeau";
import { Champ } from "@/components/ui/champ";
import type { Etat } from "@/lib/action";

type Commun = { nom: string; libelle: string; aide?: string; suffixe?: string; facultatif?: boolean };
export type ChampFormulaire = Commun & (
  | { type: "texte" | "nombre" | "date" | "dateheure" | "telephone" | "motdepasse"; max?: number }
  | { type: "zone"; max?: number }
  | { type: "choix" | "cases" | "boutons"; options: [string, string][] }
  | { type: "case" }
  | { type: "fichier"; pdf?: boolean; video?: boolean; /** Ouvre l'appareil photo avant du téléphone. */ portrait?: boolean }
);
export type ActionFormulaire = (etat: Etat, f: FormData) => Promise<Etat>;
type Bouton = { nom: string; valeur: string; texte: string; secondaire?: boolean };
type Props = {
  action: ActionFormulaire; champs?: ChampFormulaire[]; valeurs?: Record<string, string | string[]>; fixe?: Record<string, string>; bouton?: string; boutons?: Bouton[];
  /** Demande un motif (avec ce libellé) et, pour `code`, le second facteur. */
  motif?: string; code?: boolean; sauvegarde?: (f: FormData) => Promise<void>; children?: ReactNode;
};

const Message = ({ id, erreur, aide }: { id: string; erreur?: string; aide?: string }) =>
  <p id={id} className={`mt-1.5 text-sm empty:hidden ${erreur ? "flex gap-1.5 font-semibold text-alerte" : "text-sourdine"}`}>{erreur ? <><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />{erreur}</> : aide}</p>;

/** Réduit une photo avant l'envoi : moins de données mobiles, et sans la position enregistrée par le téléphone. */
export async function alleger(f: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return f;
  try {
    const image = await createImageBitmap(f);
    const k = Math.min(1, 2000 / Math.max(image.width, image.height));
    const toile = Object.assign(document.createElement("canvas"), { width: Math.round(image.width * k), height: Math.round(image.height * k) });
    const c = toile.getContext("2d")!;
    c.fillStyle = "#fff"; c.fillRect(0, 0, toile.width, toile.height); c.drawImage(image, 0, 0, toile.width, toile.height);
    const b = await new Promise<Blob | null>((ok) => toile.toBlob(ok, "image/jpeg", 0.85));
    return b ? new File([b], f.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : f;
  } catch { return f; }
}

function ChampFichier({ c, erreur }: { c: ChampFormulaire & { type: "fichier" }; erreur?: string }) {
  const id = useId();
  const [nom, setNom] = useState("");
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-bold">{c.libelle}{c.facultatif && " (facultatif)"}</label>
      <div className={`relative flex min-h-14 items-center gap-3 rounded-lg border border-dashed px-4 focus-within:outline-3 focus-within:outline-emeraude ${erreur ? "border-alerte bg-alerte-pale/40" : "border-[#8b9a92] bg-white"}`}>
        {c.portrait ? <Camera className="size-5 shrink-0 text-emeraude-fonce" aria-hidden /> : <FileUp className="size-5 shrink-0 text-emeraude-fonce" aria-hidden />}<span className="min-w-0 truncate">{nom || (c.video ? "Choisir une image ou une vidéo" : c.portrait ? "Prendre ma photo" : c.pdf === false ? "Choisir une photo" : "Choisir une photo ou un PDF")}</span>
        <input id={id} type="file" name={c.nom} capture={c.portrait ? "user" : undefined} accept={`image/jpeg,image/png,image/webp${c.video ? ",video/mp4,video/webm" : c.pdf === false ? "" : ",application/pdf"}`} aria-invalid={Boolean(erreur)} aria-describedby={`${id}-i`} onChange={(e) => setNom(e.target.files?.[0]?.name ?? "")} className="absolute inset-0 w-full cursor-pointer opacity-0" />
      </div>
      <Message id={`${id}-i`} erreur={erreur} aide={c.aide} />
    </div>
  );
}

function Controle({ c, valeur, erreur }: { c: ChampFormulaire; valeur?: string | string[]; erreur?: string }) {
  const id = useId();
  const v = Array.isArray(valeur) ? valeur : valeur ? [valeur] : [];
  const libelle = `${c.libelle}${c.suffixe ? ` (${c.suffixe})` : ""}${c.facultatif ? " (facultatif)" : ""}`;
  switch (c.type) {
    case "fichier": return <ChampFichier c={c} erreur={erreur} />;
    case "cases": return <fieldset><legend className="mb-2 font-bold">{libelle}</legend><div className="grid gap-x-5 sm:grid-cols-2">{c.options.map(([k, t]) => <label key={k} className="flex min-h-11 items-center gap-3"><input type="checkbox" name={c.nom} value={k} defaultChecked={v.includes(k)} className="size-5 shrink-0 accent-emeraude" />{t}</label>)}</div><Message id={id} erreur={erreur} aide={c.aide} /></fieldset>;
    case "boutons": return <fieldset aria-describedby={id}><legend className="mb-2 font-bold">{libelle}</legend><div className="grid gap-2 sm:grid-cols-2">{c.options.map(([k, t]) => <label key={k} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-[#8b9a92] px-4 py-2 has-checked:border-emeraude has-checked:bg-menthe"><input type="radio" name={c.nom} value={k} defaultChecked={v[0] === k} className="size-5 shrink-0 accent-emeraude" />{t}</label>)}</div><Message id={id} erreur={erreur} aide={c.aide} /></fieldset>;
    case "case": return <div><label className="flex min-h-12 items-start gap-3"><input type="checkbox" name={c.nom} value="oui" defaultChecked={v[0] === "oui"} aria-invalid={Boolean(erreur)} aria-describedby={id} className="mt-0.5 size-6 shrink-0 accent-emeraude" /><span>{c.libelle}</span></label><Message id={id} erreur={erreur} aide={c.aide} /></div>;
    case "choix": return <div><label htmlFor={`${id}-c`} className="mb-1.5 block font-bold">{libelle}</label><select id={`${id}-c`} name={c.nom} defaultValue={v[0] ?? ""} aria-invalid={Boolean(erreur)} aria-describedby={id} className="champ">{!c.options.some(([k]) => k === "") && !v[0] && <option value="" disabled>Choisir…</option>}{c.options.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select><Message id={id} erreur={erreur} aide={c.aide} /></div>;
    case "zone": return <div><label htmlFor={`${id}-c`} className="mb-1.5 block font-bold">{libelle}</label><textarea id={`${id}-c`} name={c.nom} defaultValue={v[0] ?? ""} rows={4} maxLength={c.max ?? 500} aria-invalid={Boolean(erreur)} aria-describedby={id} className="champ" /><Message id={id} erreur={erreur} aide={c.aide} /></div>;
    default: return <Champ libelle={libelle} name={c.nom} type={c.type === "date" ? "date" : c.type === "dateheure" ? "datetime-local" : c.type === "telephone" ? "tel" : c.type === "motdepasse" ? "password" : "text"} inputMode={c.type === "nombre" ? "decimal" : undefined} maxLength={c.max ?? 200} autoComplete={c.type === "motdepasse" ? "current-password" : "off"} defaultValue={c.type === "motdepasse" ? "" : v[0] ?? ""} aide={c.aide} erreur={erreur} />;
  }
}

/** Formulaire piloté par une description. Les erreurs du serveur sont affichées sous chaque champ, sans perdre la saisie. */
export function Formulaire({ action, champs = [], valeurs = {}, fixe = {}, bouton = "Enregistrer", boutons, motif, code, sauvegarde, children }: Props) {
  const [etat, envoyerAction, enCours] = useActionState(action, {});
  const [prepare, setPrepare] = useState(false);
  const [enregistre, setEnregistre] = useState<string>();
  const formulaire = useRef<HTMLFormElement>(null);
  const minuterie = useRef<ReturnType<typeof setTimeout>>(undefined);
  const e = etat.erreurs ?? {};
  const v = { ...valeurs, ...etat.valeurs };

  useEffect(() => () => clearTimeout(minuterie.current), []);
  useEffect(() => { if (etat.erreurs) formulaire.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus(); }, [etat]);

  async function envoyer(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    clearTimeout(minuterie.current);
    const d = new FormData(ev.currentTarget, (ev.nativeEvent as SubmitEvent).submitter);
    setPrepare(true);
    for (const c of champs) if (c.type === "fichier") { const f = d.get(c.nom); if (f instanceof File && f.size > 0) d.set(c.nom, await alleger(f)); }
    setPrepare(false);
    startTransition(() => envoyerAction(d));
  }
  function modifier() {
    if (!sauvegarde) return;
    clearTimeout(minuterie.current);
    setEnregistre(undefined);
    minuterie.current = setTimeout(async () => {
      if (!formulaire.current) return;
      try { await sauvegarde(new FormData(formulaire.current)); setEnregistre("Brouillon enregistré"); } catch { setEnregistre("Brouillon non enregistré. Vérifiez votre connexion."); }
    }, 1200);
  }
  if (etat.succes) return <Bandeau ton="succes">{etat.succes}</Bandeau>;
  const occupe = enCours || prepare;
  return (
    <form ref={formulaire} action={envoyerAction} onSubmit={envoyer} onChange={modifier} noValidate className="space-y-5">
      {etat.message && <Bandeau ton="erreur">{etat.message}</Bandeau>}
      {Object.entries(fixe).map(([k, x]) => <input key={k} type="hidden" name={k} value={x} />)}
      {champs.map((c) => <Controle key={c.nom} c={c} valeur={v[c.nom]} erreur={e[c.nom]} />)}
      {children}
      {(motif || code) && <fieldset className="space-y-5 border-t border-trait pt-5 first:border-0 first:pt-0"><legend className="sr-only">Confirmation</legend>
        {motif && <Champ libelle={motif} name="_motif" autoComplete="off" maxLength={500} erreur={e._motif} />}
        {code && <Champ libelle="Code de votre application d'authentification" name="_code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} erreur={e._code} />}
      </fieldset>}
      {boutons ? <div className="flex flex-wrap gap-3">{boutons.map((b) => <button key={b.valeur} type="submit" name={b.nom} value={b.valeur} disabled={occupe} className={b.secondaire ? "btn-secondaire" : "btn-principal"}>{b.texte}</button>)}</div>
        : <button type="submit" disabled={occupe} className="btn-principal w-full">{occupe ? "Envoi en cours…" : bouton}</button>}
      {sauvegarde && <p role="status" className="min-h-6 text-sm text-sourdine">{enregistre}</p>}
    </form>
  );
}
