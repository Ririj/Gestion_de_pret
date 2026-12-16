import "server-only";
import { enDateCourte, enDateHeure, fcfa } from "@/lib/format";
import { C, creerPdf, type Feuille } from "@/modules/documents/pdf";
import type { RapportFinancier, RapportUtilisation } from "./donnees";
import { enFrancs, lignesACeJour, lignesFlux, lignesPosition, NOTES, rendement } from "./lignes";
import { echelle } from "./echelle";

type Serie = { nom: string; couleur: string; valeurs: number[] };
function colonnes(f: Feuille, libelles: string[], series: Serie[]) {
  const H = 130, G = 44, { max, pas } = echelle(Math.max(...series.flatMap((s) => s.valeurs)));
  f.place(H + 50);
  if (series.length > 1) { let x = f.x + G; for (const s of series) { f.doc.roundedRect(x, f.y + 2, 9, 9, 2).fill(s.couleur); f.texte(s.nom, x + 14, f.y, 150, { taille: 9 }); x += 150; } f.espace(20); }
  const haut = f.y, l = f.largeur - G, y = (v: number) => haut + H - (v / max) * H, groupe = l / libelles.length;
  for (let v = 0; v <= max; v += pas) { f.doc.moveTo(f.x + G, y(v)).lineTo(f.x + f.largeur, y(v)).lineWidth(v ? 0.4 : 0.9).strokeColor(v ? C.trait : C.sourdine).stroke(); f.texte(v.toLocaleString("fr-FR"), f.x, y(v) - 6, G - 6, { taille: 7.5, couleur: C.sourdine, align: "right" }); }
  const b = Math.min(18, (groupe * 0.72) / series.length), tous = Math.ceil(libelles.length / 12);
  libelles.forEach((t, i) => {
    const x0 = f.x + G + groupe * (i + 0.5) - (b * series.length) / 2;
    series.forEach((s, j) => { const v = s.valeurs[i]!; if (v > 0) { const h = (v / max) * H, r = Math.min(2.5, b / 3, h); f.doc.path(`M${x0 + j * b + 0.6} ${haut + H}v${-(h - r)}q0 ${-r} ${r} ${-r}h${b - 1.2 - 2 * r}q${r} 0 ${r} ${r}v${h - r}z`).fill(s.couleur); } });
    if (i % tous === 0) f.texte(t, f.x + G + groupe * (i + 0.5) - 25, haut + H + 5, 50, { taille: 7.5, couleur: C.sourdine, align: "center" });
  });
  f.espace(H + 26);
}
function barres(f: Feuille, titre: string, l: [string, number][]) {
  const max = Math.max(1, ...l.map(([, n]) => n));
  f.section(titre, 34 + l.length * 17);
  for (const [t, n] of l) { f.place(17); f.texte(t, f.x, f.y, 130, { taille: 9 }); if (n) f.doc.roundedRect(f.x + 140, f.y + 2, (f.largeur - 190) * (n / max), 9, 2).fill(C.emeraude); f.texte(String(n), f.x + 146 + (n ? (f.largeur - 190) * (n / max) : 0), f.y, 40, { taille: 9, poids: "gras" }); f.espace(17); }
  f.espace(4);
}

export const MAX_RETARDS = 60;
export const pdfRapport = (r: RapportFinancier, u: RapportUtilisation, auteur: string, date = new Date()) => creerPdf({ titre: "Rapport d'activité", reference: r.periode.libelle, date, pied: `Confidentiel. Édité le ${enDateHeure(date)} (UTC) par ${auteur}.` }, (f) => {
  f.titre("Rapport d'activité", r.periode.libelle);
  f.section("Mouvements de la période"); f.donnees([...enFrancs(lignesFlux(r)), ["Prêts remis", String(r.remis)], ["Prêts soldés", String(r.soldes)], ["Rendement de la période", rendement(r)]]);
  f.section(`Situation au ${enDateCourte(r.situationAu)}`); f.donnees(enFrancs(lignesPosition(r)));
  f.section("À recevoir à ce jour"); f.donnees(enFrancs(lignesACeJour(r)));
  const t = r.points.map((p) => p.libelle);
  f.section("Argent prêté et remboursé, en francs", 220); colonnes(f, t, [{ nom: "Prêts décaissés", couleur: C.ocre, valeurs: r.points.map((p) => Math.max(0, p.decaisse.toNumber())) }, { nom: "Remboursements reçus", couleur: C.emeraude, valeurs: r.points.map((p) => Math.max(0, p.rembourse.toNumber())) }]);
  f.section("Gains encaissés, en francs", 200); colonnes(f, t, [{ nom: "Gains", couleur: C.bleu, valeurs: r.points.map((p) => Math.max(0, p.gains.toNumber())) }]);
  barres(f, "Répartition des prêts à ce jour", r.repartition); barres(f, "Ancienneté des retards", r.anciennetes); barres(f, "Fiabilité des clients", r.fiabilite);
  f.section("Prêts en retard à ce jour");
  if (r.retards.length) f.tableau([{ titre: "Client", largeur: 3 }, { titre: "Prêt", largeur: 2.4 }, { titre: "Retard", largeur: 1.3, droite: true }, { titre: "Pénalités", largeur: 1.7, droite: true }, { titre: "Total restant", largeur: 2, droite: true }], r.retards.slice(0, MAX_RETARDS).map((x) => [`${x.emprunteur.user.firstName} ${x.emprunteur.user.lastName}`, x.reference, `${x.joursRetard} j`, fcfa(x.penalites), fcfa(x.totalRestant)]));
  else f.paragraphe("Aucun retard.");
  if (r.retards.length > MAX_RETARDS) f.paragraphe(`Les ${MAX_RETARDS} retards les plus anciens sont affichés, sur ${r.retards.length}. La liste complète est dans l'export Excel.`);
  f.section("Utilisation de la plateforme");
  for (const [titre, l] of u) { f.place(60); f.paragraphe(titre, { poids: "gras" }); f.donnees(l.map(([k, n]) => [k, String(n)])); }
  f.section("Comment lire ce rapport"); for (const n of NOTES) f.paragraphe(n, { couleur: C.sourdine });
});
