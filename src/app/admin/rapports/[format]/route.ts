import { auditer } from "@/lib/audit";
import { compteComplet, fichier, introuvable } from "@/modules/documents/reponse";
import { rapportFinancier, rapportUtilisation } from "@/modules/rapports/donnees";
import { excelRapport } from "@/modules/rapports/excel";
import { pdfRapport } from "@/modules/rapports/pdf";
import { lirePeriode } from "@/modules/rapports/periode";

export async function GET(r: Request, { params }: { params: Promise<{ format: string }> }) {
  const s = await compteComplet(), { format } = await params;
  if (!s || !s.permissions.has("dossiers.consulter") || (format !== "pdf" && format !== "excel")) return introuvable();
  const p = lirePeriode(Object.fromEntries(new URL(r.url).searchParams));
  if (p.erreur) return new Response(p.erreur, { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const [f, u] = await Promise.all([rapportFinancier(p), rapportUtilisation(p)]);
  const contenu = format === "pdf" ? await pdfRapport(f, u, `${s.user.firstName} ${s.user.lastName}`) : await excelRapport(f, u, p);
  await auditer({ auteur: s.user.id, action: `rapport.${format}`, type: "Rapport", details: { du: p.du.toISOString().slice(0, 10), au: p.dernier.toISOString().slice(0, 10) } });
  return fichier(contenu, `rapport_${p.du.toISOString().slice(0, 10)}_${p.dernier.toISOString().slice(0, 10)}`, format === "pdf" ? "pdf" : "xlsx");
}
