import { Paperclip } from "lucide-react";
import { enDateHeure } from "@/lib/format";

type Piece = { file: { id: string; originalName: string; mimeType: string } };
type M = { id: string; authorId: string; body: string; isInternalNote: boolean; readAt: Date | null; createdAt: Date; author: { firstName: string }; attachments: Piece[] };
export const INCLURE_MESSAGE = { author: { select: { firstName: true } }, attachments: { include: { file: { select: { id: true, originalName: true, mimeType: true } } } } } as const;

/** Pièce jointe ouverte par la route protégée. */
export const PieceJointe = ({ file, clair = false }: Piece & { clair?: boolean }) => (
  <a href={`/api/fichiers/${file.id}`} target="_blank" rel="noreferrer" className={`mt-2 inline-flex max-w-full items-center gap-2 py-1 font-bold underline underline-offset-4 ${clair ? "text-white" : "text-emeraude-fonce"}`}><Paperclip className="size-4 shrink-0" aria-hidden /><span className="truncate">{file.originalName}</span></a>
);

export function FilMessages({ messages, moi, clientId }: { messages: M[]; moi: string; clientId: string }) {
  return (
    <ol className="space-y-4" aria-label="Messages">{messages.map((x) => {
      // Pour l'équipe, toutes les réponses de l'équipe sont du même côté.
      const cote = moi === clientId ? x.authorId === moi : x.authorId !== clientId, fonce = cote && !x.isInternalNote;
      return (
        <li key={x.id} className={`flex ${cote ? "justify-end" : ""}`}><div className={`max-w-[88%] rounded-xl px-4 py-3 sm:max-w-[70%] ${x.isInternalNote ? "border border-or bg-or-pale" : fonce ? "bg-foret text-white" : "border border-trait bg-white"}`}>
          <p className="text-sm font-bold">{x.isInternalNote ? `Note interne de ${x.author.firstName}` : x.authorId === moi ? "Vous" : x.author.firstName}</p>
          <p className="mt-1 break-words whitespace-pre-wrap">{x.body}</p>
          {x.attachments.map((a) => <div key={a.file.id}><PieceJointe file={a.file} clair={fonce} /></div>)}
          <p className={`mt-1.5 text-sm ${fonce ? "text-white/75" : "text-sourdine"}`}>{enDateHeure(x.createdAt)}{fonce && (x.readAt ? ", lu" : ", envoyé")}</p>
        </div></li>
      );
    })}</ol>
  );
}
