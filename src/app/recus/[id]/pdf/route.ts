import { auditer } from "@/lib/audit";
import { pdfRecu, recuPour } from "@/modules/documents/recu";
import { compteComplet, fichier, introuvable } from "@/modules/documents/reponse";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await compteComplet(), { id } = await params;
  const r = s && (await recuPour(s, id));
  if (!s || !r) return introuvable();
  if (r.aAutrui) await auditer({ auteur: s.user.id, action: "document.telecharge", type: "Receipt", id });
  return fichier(await pdfRecu(r), r.reference, "pdf");
}
