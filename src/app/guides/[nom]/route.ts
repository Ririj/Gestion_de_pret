import { readFile } from "node:fs/promises";
import path from "node:path";
import { GUIDES } from "@/modules/contenus/guides-equipe";
import { compteComplet, fichier, introuvable } from "@/modules/documents/reponse";

/** Le guide des clients est public. Ceux de l'équipe demandent le droit correspondant. */
export async function GET(_: Request, { params }: { params: Promise<{ nom: string }> }) {
  const { nom } = await params;
  const g = GUIDES.find((x) => x.nom === nom);
  if (nom !== "client" && (!g || !(await compteComplet())?.permissions.has(g.permission))) return introuvable();
  const contenu = await readFile(path.join(process.cwd(), "DOCUMENTATION", `${g?.fichier ?? "GUIDE_VISUEL"}.pdf`)).catch(() => null);
  return contenu ? fichier(contenu, g?.fichier.toLowerCase() ?? "guide_illustre", "pdf") : introuvable();
}
