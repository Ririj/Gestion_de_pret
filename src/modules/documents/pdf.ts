import { readFileSync } from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";

/** Mise en page commune à tous les PDF : contrats, reçus, rapports et guides. Les dimensions sont en points (A4 : 595 × 842). */
export const C = { foret: "#123d35", emeraude: "#16866a", menthe: "#e4f3ec", or: "#d8b76a", ocre: "#b5832a", bleu: "#3f6fb0", brume: "#f1f3f1", trait: "#dce3de", encre: "#26332e", sourdine: "#55645d", alerte: "#a8321f" } as const;
const MARGE = 42, HAUT = 92, BAS = 56;

const police = (p: string) => { let b: Buffer | undefined; return () => (b ??= readFileSync(path.join(process.cwd(), "node_modules", p))); };
const POLICES = {
  normal: police("@fontsource/manrope/files/manrope-latin-400-normal.woff"), gras: police("@fontsource/manrope/files/manrope-latin-700-normal.woff"), titre: police("@fontsource/manrope/files/manrope-latin-800-normal.woff"),
  // Prend le relais pour un nom écrit avec des lettres absentes de Manrope.
  secours: police("dejavu-fonts-ttf/ttf/DejaVuSansCondensed.ttf"), secoursGras: police("dejavu-fonts-ttf/ttf/DejaVuSansCondensed-Bold.ttf"),
};
const LATIN = /^[\n -~ -ÿŒœ–—‘-„•…€−]*$/;
const propre = (t: string) => t.normalize("NFC").replace(/[  ]/g, " ").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩﻿]/g, "");

type Style = { taille?: number; poids?: "normal" | "gras" | "titre"; couleur?: string; align?: "left" | "right" | "center"; interligne?: number };
export type Colonne = { titre: string; largeur: number; droite?: boolean };
export type Options = { titre: string; reference?: string; date?: Date; pied?: string; filigrane?: string; sujet?: string; /** Première page sans en-tête ni pied. */ couverture?: boolean };

export class Feuille {
  y = HAUT;
  readonly x = MARGE;
  readonly largeur: number;
  private readonly fond: number;
  constructor(readonly doc: PDFKit.PDFDocument, readonly options: Options) {
    this.largeur = doc.page.width - 2 * MARGE;
    this.fond = doc.page.height - BAS;
    doc.on("pageAdded", () => { this.y = HAUT; });
  }

  private style(t: string, s: Style) {
    const gras = s.poids && s.poids !== "normal";
    this.doc.font(LATIN.test(t) ? (s.poids ?? "normal") : gras ? "secoursGras" : "secours").fontSize(s.taille ?? 10).fillColor(s.couleur ?? C.encre);
    return { align: s.align ?? "left", lineGap: s.interligne ?? 2 } as const;
  }
  hauteur(texte: string, largeur: number, s: Style = {}) { const t = propre(texte); return this.doc.heightOfString(t || " ", { width: largeur, ...this.style(t, s) }); }
  /** Écrit à un endroit précis, sans déplacer le curseur. Renvoie la hauteur occupée. */
  texte(texte: string, x: number, y: number, largeur: number, s: Style = {}) {
    const t = propre(texte), h = this.hauteur(t, largeur, s);
    this.doc.text(t, x, y, { width: largeur, ...this.style(t, s) });
    return h;
  }
  /** Passe à la page suivante si la hauteur demandée ne tient plus. */
  place(h: number) { if (this.y + h > this.fond) this.doc.addPage(); }
  page() { this.doc.addPage(); }
  symbole(x: number, y: number, taille: number) { symbole(this.doc, x, y, taille); }
  espace(h: number) { this.y += h; }
  get reste() { return this.fond - this.y; }

  titre(t: string, sous?: string) {
    this.y += this.texte(t, this.x, this.y, this.largeur, { taille: 22, poids: "titre", couleur: C.foret, interligne: 0 }) + 2;
    if (sous) this.y += this.texte(sous, this.x, this.y, this.largeur, { couleur: C.sourdine }) + 4;
    this.y += 10;
  }
  section(t: string, garder = 60) {
    this.place(garder);
    this.y += 8;
    this.y += this.texte(t, this.x, this.y, this.largeur, { taille: 13, poids: "gras", couleur: C.foret, interligne: 0 }) + 5;
  }
  paragraphe(t: string, s: Style = {}) {
    const h = this.hauteur(t, this.largeur, s);
    this.place(h);
    this.texte(t, this.x, this.y, this.largeur, s);
    this.y += h + 6;
  }
  encadre(t: string, ton: "menthe" | "alerte" = "menthe") {
    const s = { couleur: ton === "alerte" ? C.alerte : C.encre, poids: ton === "alerte" ? "gras" : "normal" } as const, h = this.hauteur(t, this.largeur - 28, s) + 20;
    this.place(h + 8);
    this.doc.roundedRect(this.x, this.y, this.largeur, h, 6).fill(ton === "alerte" ? "#fbe9e5" : C.menthe);
    this.texte(t, this.x + 14, this.y + 11, this.largeur - 28, s);
    this.y += h + 8;
  }
  montant(chiffres: string, lettres: string) {
    const h = 40 + this.hauteur(lettres, this.largeur - 32) + 18;
    this.place(h);
    this.doc.roundedRect(this.x, this.y, this.largeur, h, 8).fill(C.menthe);
    this.texte(chiffres, this.x + 16, this.y + 12, this.largeur - 32, { taille: 24, poids: "titre", couleur: C.foret, interligne: 0 });
    this.texte(lettres, this.x + 16, this.y + 46, this.largeur - 32);
    this.y += h + 12;
  }
  /** Lignes « libellé, valeur » séparées par un filet. */
  donnees(lignes: (readonly [string, string])[]) {
    const g = this.largeur * 0.42, d = this.largeur - g - 12;
    for (const [k, v] of lignes) {
      const h = Math.max(this.hauteur(k, g, { couleur: C.sourdine }), this.hauteur(v, d, { poids: "gras" })) + 9;
      this.place(h);
      this.texte(k, this.x, this.y + 4, g, { couleur: C.sourdine });
      this.texte(v, this.x + g + 12, this.y + 4, d, { poids: "gras", align: "right" });
      this.y += h;
      this.filet();
    }
    this.y += 6;
  }
  filet() { this.doc.moveTo(this.x, this.y).lineTo(this.x + this.largeur, this.y).lineWidth(0.6).strokeColor(C.trait).stroke(); }
  deuxBlocs(blocs: [string, string[]][]) {
    const l = (this.largeur - 24) / 2, texte = (b: string[]) => b.join("\n");
    const h = 20 + Math.max(...blocs.map(([, b]) => this.hauteur(texte(b), l)));
    this.place(h);
    blocs.forEach(([t, b], i) => { const x = this.x + i * (l + 24); this.texte(t, x, this.y, l, { taille: 11, poids: "gras", couleur: C.foret }); this.texte(texte(b), x, this.y + 18, l); });
    this.y += h + 8;
  }
  /** L'en-tête est répété en haut de chaque page ; une ligne n'est jamais coupée en deux. */
  tableau(colonnes: Colonne[], lignes: string[][], total?: string[]) {
    const unite = this.largeur / colonnes.reduce((s, c) => s + c.largeur, 0), taille = 9;
    const ligne = (cellules: string[], s: Style, fond?: string) => {
      const h = Math.max(...cellules.map((c, i) => this.hauteur(c, colonnes[i]!.largeur * unite - 10, { taille, ...s }))) + 9;
      if (fond !== "entete" && this.y + h > this.fond) { this.doc.addPage(); entete(); }
      if (fond) this.doc.rect(this.x, this.y, this.largeur, h).fill(C.brume);
      let x = this.x;
      cellules.forEach((c, i) => { const l = colonnes[i]!.largeur * unite; this.texte(c, x + 5, this.y + 4.5, l - 10, { taille, align: colonnes[i]!.droite ? "right" : "left", ...s }); x += l; });
      this.y += h;
      this.filet();
    };
    const entete = () => ligne(colonnes.map((c) => c.titre), { poids: "gras", couleur: C.foret }, "entete");
    this.place(60);
    entete();
    for (const l of lignes) ligne(l, {});
    if (total) ligne(total, { poids: "gras" }, "total");
    this.y += 10;
  }
}

function symbole(doc: PDFKit.PDFDocument, x: number, y: number, t: number) {
  doc.save().translate(x, y).scale(t / 40);
  doc.roundedRect(0, 0, 40, 40, 10).fill(C.emeraude);
  doc.lineWidth(4).lineCap("round").path("M9 30V22a7 7 0 0 1 7-7h6").strokeColor("#ffffff").stroke();
  doc.path("M17 30v-3a4 4 0 0 1 4-4h3a7 7 0 0 0 7-7v-1").strokeColor("#9dcdbd").stroke();
  doc.circle(30, 10, 3.4).fill(C.or).restore();
}

/** Produit un PDF complet en mémoire. L'en-tête, le pied et la numérotation sont ajoutés sur chaque page. */
export async function creerPdf(options: Options, remplir: (f: Feuille) => void): Promise<Buffer> {
  const date = options.date ?? new Date();
  const doc = new PDFDocument({ size: "A4", margin: 0, bufferPages: true, autoFirstPage: false, lang: "fr-FR", displayTitle: true, pdfVersion: "1.7", info: { Title: propre(options.titre + (options.reference ? `, ${options.reference}` : "")), Author: "Obtenez facilement votre prêt", Subject: propre(options.sujet ?? options.titre), Creator: "Obtenez facilement votre prêt", CreationDate: date, ModDate: date } });
  const morceaux: Buffer[] = [];
  const fin = new Promise<Buffer>((ok, ko) => { doc.on("data", (x: Buffer) => morceaux.push(x)); doc.on("end", () => ok(Buffer.concat(morceaux))); doc.on("error", ko); });
  for (const [nom, lire] of Object.entries(POLICES)) doc.registerFont(nom, lire());
  doc.addPage();
  const f = new Feuille(doc, options);
  remplir(f);
  const { start, count } = doc.bufferedPageRange();
  for (let i = start; i < start + count; i++) {
    if (options.couverture && i === start) continue;
    doc.switchToPage(i);
    const bas = doc.page.height - 38;
    symbole(doc, MARGE, 30, 30);
    f.texte("Obtenez facilement\nvotre prêt", MARGE + 40, 32, 200, { taille: 10, poids: "titre", couleur: C.foret, interligne: -1 });
    if (options.reference) f.texte(options.reference, doc.page.width - MARGE - 200, 39, 200, { taille: 9, couleur: C.sourdine, align: "right" });
    doc.moveTo(MARGE, bas - 8).lineTo(doc.page.width - MARGE, bas - 8).lineWidth(0.6).strokeColor(C.trait).stroke();
    f.texte(options.pied ?? "Obtenez facilement votre prêt", MARGE, bas, f.largeur - 80, { taille: 8, couleur: C.sourdine });
    f.texte(`Page ${i - start + 1} sur ${count}`, doc.page.width - MARGE - 80, bas, 80, { taille: 8, couleur: C.sourdine, align: "right" });
    if (options.filigrane) { doc.save().rotate(-38, { origin: [doc.page.width / 2, doc.page.height / 2] }).opacity(0.1); f.texte(options.filigrane, 0, doc.page.height / 2 - 40, doc.page.width, { taille: 62, poids: "titre", couleur: C.alerte, align: "center", interligne: 0 }); doc.restore(); }
  }
  doc.end();
  return fin;
}
