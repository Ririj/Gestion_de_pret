import { auditer } from "@/lib/audit";
import { documentLegal, pdfLegal } from "@/modules/documents/legal";
import { compteComplet, fichier, introuvable } from "@/modules/documents/reponse";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await compteComplet(), { id } = await params;
  const d = s && (await documentLegal(s, id));
  if (!s || !d) return introuvable();
  if (d.aAutrui) await auditer({ auteur: s.user.id, action: "document.telecharge", type: "Contract", id });
  return fichier(await pdfLegal(d), d.texte.reference, "pdf");
}
