import { Formulaire } from "@/components/formulaire";
import { Statut } from "@/components/ui/statut";
import { enDateHeure } from "@/lib/format";
import { verifierDocument } from "@/modules/demandes/actions-equipe";
import { DOCUMENTS, type CodeDocument } from "@/modules/demandes/libelles";

type Doc = { id: string; fileId: string; type: string; status: string; reviewNote: string | null; createdAt: Date; reviewedAt: Date | null; file: { mimeType: string } };
const nom = (t: string) => (t === "PHOTO_PROFIL" ? "Photo du visage" : DOCUMENTS[t as CodeDocument]);

/** Fichier ouvert par la route protégée : chaque consultation est journalisée. */
export const Fichier = ({ id, children }: { id: string; children: React.ReactNode }) => <a href={`/api/fichiers/${id}`} target="_blank" rel="noreferrer" className="lien inline-block py-1">{children}</a>;

/** Carte et visage côte à côte. Les images ne sont lues, et la consultation journalisée, qu'à l'ouverture. */
function Comparaison({ documents }: { documents: Doc[] }) {
  const visage = documents.find((d) => d.type === "PHOTO_PROFIL"), carte = documents.find((d) => d.type === "CNI_RECTO");
  if (!visage || !carte) return null;
  return (
    <details className="mt-3 rounded-lg bg-menthe px-4 py-2"><summary className="min-h-11 content-center font-bold text-foret">Comparer le visage et la carte</summary>
      <div className="mt-2 grid gap-4 sm:grid-cols-2">{[visage, carte].map((d) => <figure key={d.id}><figcaption className="mb-1 font-semibold">{nom(d.type)}</figcaption>{d.file.mimeType.startsWith("image/") ? <img src={`/api/fichiers/${d.fileId}`} alt={nom(d.type)} loading="lazy" className="max-h-96 w-full rounded-lg bg-white object-contain" /> : <Fichier id={d.fileId}>Ouvrir le PDF</Fichier>}</figure>)}</div>
      <p className="my-3 text-sm">Même personne ? Vérifiez aussi que le nom et la date de naissance correspondent au dossier. En cas de doute, refusez la photo et demandez-en une nouvelle.</p>
    </details>
  );
}

export function DocumentsEquipe({ documents, modifiable }: { documents: Doc[]; modifiable: boolean }) {
  if (documents.length === 0) return <p className="mt-2 text-sourdine">Aucun document envoyé.</p>;
  return (
    <><Comparaison documents={documents} /><ul className="mt-2 divide-y divide-trait">{documents.map((d) => (
      <li key={d.id} className="py-3">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-bold">{nom(d.type)}</p><p className="text-sm text-sourdine">Envoyé le {enDateHeure(d.createdAt)}. <Fichier id={d.fileId}>Ouvrir</Fichier></p></div><Statut code={d.status} /></div>
        {d.reviewNote && <p className="text-sm">{d.reviewNote}</p>}
        {modifiable && <details className="mt-1"><summary className="lien min-h-11 content-center">{d.reviewedAt ? "Revoir la vérification" : "Vérifier"}<span className="sr-only"> : {nom(d.type)}</span></summary><div className="mt-2"><Formulaire key={`${d.id}${d.status}`} action={verifierDocument} fixe={{ id: d.id }} champs={[{ nom: "statut", libelle: "Résultat", type: "boutons", options: [["VALIDE", "Valide"], ["ILLISIBLE", "Illisible"], ["INCOMPLET", "Incomplet"], ["REFUSE", "Refusé"]] }, { nom: "note", libelle: "Message au client", type: "texte", facultatif: true, aide: "Nécessaire si le document est à refaire." }]} bouton="Enregistrer la vérification" /></div></details>}
      </li>
    ))}</ul></>
  );
}
