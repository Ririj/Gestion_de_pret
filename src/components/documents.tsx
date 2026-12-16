import Link from "next/link";
import { Formulaire } from "@/components/formulaire";
import { Statut } from "@/components/ui/statut";
import { enDateCourte } from "@/lib/format";
import { envoyerDocument } from "@/modules/demandes/actions";
import { DOCUMENTS, type CodeDocument } from "@/modules/demandes/libelles";

type Doc = { id: string; fileId: string; status: string; reviewNote: string | null; createdAt: Date };

/** Envoi et suivi des documents d'identité du client connecté. */
export function MesDocuments({ documents, types, facultatifs = [] }: { documents: Map<CodeDocument, Doc>; types: CodeDocument[]; facultatifs?: CodeDocument[] }) {
  return (
    <ul className="space-y-4">{[...types, ...facultatifs].map((t) => {
      const d = documents.get(t), refaire = !d || ["REFUSE", "ILLISIBLE", "INCOMPLET"].includes(d.status);
      return (
        <li key={t} className="carte">
          <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg">{DOCUMENTS[t]}{facultatifs.includes(t) && <span className="font-normal text-sourdine"> (facultatif)</span>}</h2>{d && <Statut code={d.status} />}</div>
          {d && <p className="mt-1 text-sm text-sourdine">Envoyé le {enDateCourte(d.createdAt)}. <Link href={`/api/fichiers/${d.fileId}`} target="_blank" prefetch={false} className="lien">Voir</Link></p>}
          {d?.reviewNote && refaire && <p className="mt-2 font-semibold text-alerte">{d.reviewNote}</p>}
          {refaire ? <div className="mt-4"><Formulaire key={d?.id ?? "nouveau"} action={envoyerDocument} fixe={{ type: t }} champs={[{ nom: "fichier", libelle: d ? "Nouvelle version" : "Photo ou document", type: "fichier" }]} bouton="Envoyer" /></div>
            : d.status === "EN_ATTENTE" && <details className="mt-3"><summary className="lien min-h-11 content-center">Remplacer ce document</summary><div className="mt-3"><Formulaire key={d.id} action={envoyerDocument} fixe={{ type: t }} champs={[{ nom: "fichier", libelle: "Nouvelle version", type: "fichier" }]} bouton="Envoyer" /></div></details>}
        </li>
      );
    })}</ul>
  );
}
