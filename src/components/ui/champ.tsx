"use client";
import { useId, useState, type InputHTMLAttributes } from "react";
import { CircleAlert, Eye, EyeOff } from "lucide-react";

type Props = InputHTMLAttributes<HTMLInputElement> & { libelle: string; aide?: string; erreur?: string };

export function Champ({ libelle, aide, erreur, type = "text", ...p }: Props) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const secret = type === "password";
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-bold">{libelle}</label>
      <div className="relative">
        <input {...p} id={id} type={secret && visible ? "text" : type} className={`champ ${secret ? "pr-14" : ""}`} aria-invalid={Boolean(erreur)} aria-describedby={`${id}-info`} />
        {secret && (
          <button type="button" onClick={() => setVisible(!visible)} aria-pressed={visible} className="absolute inset-y-0 right-0 grid w-12 place-items-center text-sourdine hover:text-foret">
            {visible ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}<span className="sr-only">{visible ? "Masquer" : "Afficher"} le mot de passe</span>
          </button>
        )}
      </div>
      <p id={`${id}-info`} className={`mt-1.5 text-sm empty:hidden ${erreur ? "flex gap-1.5 font-semibold text-alerte" : "text-sourdine"}`}>{erreur ? <><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />{erreur}</> : aide}</p>
    </div>
  );
}
