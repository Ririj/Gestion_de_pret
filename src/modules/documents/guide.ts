import { C, creerPdf, type Feuille } from "./pdf";

export type Image = { contenu: Buffer; largeur: number; hauteur: number; x: number; y: number; l: number; h: number };
export type ChapitrePdf = { titre: string; resume: string; etapes: { texte: string; image: Image }[] };
type Guide = { titre: string; sousTitre: string; format: "telephone" | "ordinateur"; chapitres: ChapitrePdf[]; questions: [string, string][]; date: Date };

function capture(f: Feuille, i: Image, x: number, y: number, largeur: number) {
  const h = (largeur * i.hauteur) / i.largeur, d = f.doc;
  d.image(i.contenu, x, y, { width: largeur, height: h });
  d.roundedRect(x, y, largeur, h, 2).lineWidth(1.2).strokeColor(C.foret).stroke();
  const rx = x + (i.x / 100) * largeur, ry = y + (i.y / 100) * h, rl = (i.l / 100) * largeur, rh = (i.h / 100) * h, t = 11;
  d.roundedRect(rx, ry, rl, rh, 3).lineWidth(3.4).strokeColor(C.foret).stroke().roundedRect(rx, ry, rl, rh, 3).lineWidth(2).strokeColor(C.or).stroke();
  // Flèche vers la zone, du côté où il y a de la place.
  const dessus = i.y > 12, cx = Math.min(x + largeur - t, Math.max(x + t, rx + rl / 2)), p = dessus ? ry - 2 : ry + rh + 2, s = dessus ? -1 : 1;
  d.polygon([cx, p], [cx - t * 0.7, p + s * t], [cx - t * 0.28, p + s * t], [cx - t * 0.28, p + s * t * 1.8], [cx + t * 0.28, p + s * t * 1.8], [cx + t * 0.28, p + s * t], [cx + t * 0.7, p + s * t]).lineWidth(0.8).fillAndStroke(C.or, C.foret);
  return h;
}
const numero = (f: Feuille, n: number, x: number, y: number) => { f.doc.circle(x + 10, y + 10, 10).fill(C.foret); f.texte(String(n), x, y + 3, 20, { poids: "gras", couleur: "#ffffff", align: "center", interligne: 0 }); };

/** Guide illustré : couverture, sommaire cliquable, un chapitre par page, puis les questions fréquentes. */
export const pdfGuide = (g: Guide) => creerPdf({ titre: g.titre, date: g.date, pied: `${g.titre}. Les noms et montants des images sont fictifs.`, couverture: true }, (f) => {
  const d = f.doc, L = d.page.width, H = d.page.height, ancre = (i: number) => `chapitre${i}`;
  d.rect(0, 0, L, H).fill(C.foret); d.rect(0, H - 14, L, 14).fill(C.or);
  f.symbole(f.x, 120, 84);
  const h = f.texte(g.titre, f.x, 250, f.largeur, { taille: 38, poids: "titre", couleur: "#ffffff", interligne: -2 });
  f.texte(g.sousTitre, f.x, 250 + h + 16, f.largeur * 0.8, { taille: 15, couleur: C.menthe });
  f.texte("Obtenez facilement votre prêt", f.x, H - 110, f.largeur, { taille: 13, poids: "gras", couleur: "#ffffff" });
  f.texte("Votre projet mérite une solution.", f.x, H - 90, f.largeur, { taille: 11, couleur: C.menthe });

  f.page(); f.titre("Sommaire");
  g.chapitres.forEach((c, i) => { f.place(38); const y = f.y; numero(f, i + 1, f.x, y); f.texte(c.titre, f.x + 32, y - 1, f.largeur - 32, { taille: 12, poids: "gras", couleur: C.foret }); f.texte(c.resume, f.x + 32, y + 15, f.largeur - 32, { couleur: C.sourdine }); d.goTo(f.x, y - 4, f.largeur, 34, ancre(i)); f.espace(38); });

  g.chapitres.forEach((c, i) => {
    f.page(); d.addNamedDestination(ancre(i)); d.outline.addItem(`${i + 1}. ${c.titre}`);
    f.titre(`${i + 1}. ${c.titre}`, c.resume);
    if (g.format === "telephone") {
      const cellule = (f.largeur - 20) / 2, li = 142;
      for (let k = 0; k < c.etapes.length; k += 2) {
        const rang = c.etapes.slice(k, k + 2), ht = Math.max(...rang.map((e) => (li * e.image.hauteur) / e.image.largeur));
        f.place(ht);
        rang.forEach((e, j) => { const x = f.x + j * (cellule + 20); capture(f, e.image, x, f.y, li); numero(f, k + j + 1, x + li + 10, f.y); f.texte(e.texte, x + li + 10, f.y + 28, cellule - li - 10); });
        f.espace(ht + 18);
      }
    } else for (const [k, e] of c.etapes.entries()) {
      const li = 392, ht = (li * e.image.hauteur) / e.image.largeur, tx = Math.max(22, f.hauteur(e.texte, f.largeur - 32, { taille: 11 }));
      f.place(ht + tx + 8);
      numero(f, k + 1, f.x, f.y - 1); f.texte(e.texte, f.x + 32, f.y + 1, f.largeur - 32, { taille: 11 });
      f.espace(tx + 8); capture(f, e.image, f.x + 32, f.y, li); f.espace(ht + 18);
    }
  });
  f.page(); d.outline.addItem("Questions fréquentes"); f.titre("Questions fréquentes");
  for (const [q, r] of g.questions) { f.section(q, 30 + f.hauteur(r, f.largeur)); f.paragraphe(r); }
});
