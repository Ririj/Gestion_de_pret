"use client";
import { Formulaire, type ChampFormulaire } from "@/components/formulaire";
import { deciderOperation, soumettreOperation } from "@/modules/operations/actions";

/** Toute opération sensible demande un motif et un code du second facteur. */
export function FormulaireSensible({ operation, champs, valeurs, bouton, fixe }: { operation: string; champs?: ChampFormulaire[]; valeurs?: Record<string, string | string[]>; bouton: string; fixe?: Record<string, string> }) {
  return <Formulaire action={soumettreOperation} champs={champs} valeurs={valeurs} bouton={bouton} fixe={{ ...fixe, _operation: operation }} motif="Raison du changement" code />;
}

export function FormulaireDecision({ id, peutApprouver }: { id: string; peutApprouver: boolean }) {
  return <Formulaire action={deciderOperation} fixe={{ _id: id }} motif="Commentaire (obligatoire pour rejeter)" code
    boutons={[...(peutApprouver ? [{ nom: "_decision", valeur: "approuver", texte: "Valider et appliquer" }] : []), { nom: "_decision", valeur: "rejeter", texte: peutApprouver ? "Rejeter" : "Retirer ma demande", secondaire: true }]} />;
}
