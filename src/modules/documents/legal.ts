import "server-only";
import { db } from "@/lib/db";
import { enDateHeure } from "@/lib/format";
import type { SessionActive } from "@/modules/auth/session";
import { empreinteTexte, type DocumentLegal } from "@/modules/contrats/contenu";
import { C, creerPdf } from "./pdf";

/** Contrat ou reconnaissance de dette. Le client ne trouve que les siens ; l'équipe doit avoir accès aux dossiers. */
export async function documentLegal(s: SessionActive, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const ou = { where: { id, ...(s.permissions.has("dossiers.consulter") ? {} : { loan: { borrower: { userId: s.user.id } } }) }, include: { loan: { include: { borrower: { include: { user: true } } } } } };
  const c = (await db.contract.findFirst(ou)) ?? (await db.debtAcknowledgment.findFirst(ou));
  if (!c?.content) return null;
  const u = c.loan.borrower.user, signe = c.status === "SIGNE";
  return {
    texte: JSON.parse(c.content) as DocumentLegal, empreinte: c.contentHash ?? "", intact: empreinteTexte(c.content) === c.contentHash, signe, creeLe: c.signedAt ?? c.createdAt, aAutrui: u.id !== s.user.id,
    etat: signe ? `Signé par ${u.firstName} ${u.lastName} le ${enDateHeure(c.signedAt)} (UTC), par code envoyé à son adresse e-mail confirmée.` : c.status === "A_SIGNER" ? "Document à signer." : "Document annulé, jamais signé.",
    filigrane: signe ? undefined : c.status === "A_SIGNER" ? "NON SIGNÉ" : "ANNULÉ",
  };
}
export type Legal = NonNullable<Awaited<ReturnType<typeof documentLegal>>>;

/** Le PDF est composé à partir du texte figé : il dit exactement ce qui a été signé. */
export const pdfLegal = (x: Legal) => {
  const d = x.texte;
  return creerPdf({ titre: d.titre, reference: d.reference, date: x.creeLe, filigrane: x.filigrane }, (f) => {
    f.titre(d.titre, `${d.reference}, établi le ${d.date}`);
    f.deuxBlocs([["Le prêteur", d.preteur], ["L'emprunteur", d.emprunteur]]);
    f.section("Conditions"); f.donnees(d.donnees);
    f.section("Échéancier");
    f.tableau([{ titre: "Échéance", largeur: 4 }, { titre: "Capital", largeur: 2, droite: true }, { titre: "Intérêts", largeur: 2, droite: true }, { titre: "À payer", largeur: 2, droite: true }], d.echeances.map((e) => [e.terme, e.capital, e.interet, e.total]));
    d.articles.forEach((a, i) => { // La signature reste avec le dernier article.
      f.section(`${i + 1}. ${a.titre}`, 24 + f.hauteur(a.texte, f.largeur) + (i === d.articles.length - 1 ? 100 : 0)); f.paragraphe(a.texte); });
    f.espace(10); f.filet(); f.espace(12);
    if (!x.intact) f.encadre("Attention : ce texte ne correspond plus à son empreinte.", "alerte");
    f.paragraphe(x.etat, { poids: "gras" });
    f.paragraphe(`Empreinte SHA-256 du texte : ${x.empreinte}`, { taille: 8, couleur: C.sourdine });
  });
};
