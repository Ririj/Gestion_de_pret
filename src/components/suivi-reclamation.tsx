import { PieceJointe } from "@/components/fil-messages";
import { Statut } from "@/components/ui/statut";
import { enDateHeure } from "@/lib/format";

type E = { id: string; authorId: string; status: string; note: string | null; createdAt: Date; author: { firstName: string } };
type P = { file: { id: string; originalName: string; mimeType: string } };
export const INCLURE_SUIVI = { events: { orderBy: { createdAt: "asc" as const }, include: { author: { select: { firstName: true } } } }, attachments: { include: { file: { select: { id: true, originalName: true, mimeType: true } } } }, handler: true, loan: true } as const;

export const SuiviReclamation = ({ events, moi }: { events: E[]; moi: string }) => (
  <section className="carte"><h2 className="text-xl">Suivi</h2>{events.length === 0 ? <p className="mt-2 text-sourdine">Rien de nouveau depuis le dépôt.</p> : <ol className="mt-3 space-y-4 border-l-2 border-trait pl-5">{events.map((e) => <li key={e.id}><div className="flex flex-wrap items-center gap-3"><Statut code={e.status} /><span className="text-sm text-sourdine">{enDateHeure(e.createdAt)}, {e.authorId === moi ? "vous" : e.author.firstName}</span></div>{e.note && <p className="mt-2 break-words whitespace-pre-wrap">{e.note}</p>}</li>)}</ol>}</section>
);
export const PiecesReclamation = ({ pieces }: { pieces: P[] }) => (pieces.length ? <ul className="mt-3">{pieces.map((p) => <li key={p.file.id}><PieceJointe file={p.file} /></li>)}</ul> : null);
