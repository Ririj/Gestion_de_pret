import { Formulaire } from "@/components/formulaire";
import { Statut } from "@/components/ui/statut";
import { enDateHeure } from "@/lib/format";
import { verifierDocument } from "@/modules/demandes/actions-equipe";
import { DOCUMENTS, type CodeDocument } from "@/modules/demandes/libelles";

type Doc = { id: string; fileId: string; type: string; status: string; reviewNote: string | null; createdAt: Date; reviewedAt: Date | null };

/** Fichier ouvert par la route protégée : chaque consultation est journalisée. */
export const Fichier = ({ id, children }: { id: string; children: React.ReactNode }) => <a href={`/api/fichiers/${id}`} target="_blank" rel="noreferrer" className="lien inline-block py-1">{children}</a>;

export function DocumentsEquipe({ documents, modifiable }: { documents: Doc[]; modifiable: boolean }) {
  if (documents.length === 0) return <p className="mt-2 text-sourdine">Aucun document envoyé.</p>;
  return (
    <ul className="mt-2 divide-y divide-trait">{documents.map((d) => (
      <li key={d.id} className="py-3">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-bold">{DOCUMENTS[d.type as CodeDocument]}</p><p className="text-sm text-sourdine">Envoyé le {enDateHeure(d.createdAt)}. <Fichier id={d.fileId}>Ouvrir</Fichier></p></div><Statut code={d.status} /></div>
        {d.reviewNote && <p className="text-sm">{d.reviewNote}</p>}
        {modifiable && <details className="mt-1"><summary className="lien min-h-11 content-center">{d.reviewedAt ? "Revoir la vérification" : "Vérifier"}<span className="sr-only"> : {DOCUMENTS[d.type as CodeDocument]}</span></summary><div className="mt-2"><Formulaire key={`${d.id}${d.status}`} action={verifierDocument} fixe={{ id: d.id }} champs={[{ nom: "statut", libelle: "Résultat", type: "boutons", options: [["VALIDE", "Valide"], ["ILLISIBLE", "Illisible"], ["INCOMPLET", "Incomplet"], ["REFUSE", "Refusé"]] }, { nom: "note", libelle: "Message au client", type: "texte", facultatif: true, aide: "Nécessaire si le document est à refaire." }]} bouton="Enregistrer la vérification" /></div></details>}
      </li>
    ))}</ul>
  );
}
