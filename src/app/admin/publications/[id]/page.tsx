import { notFound } from "next/navigation";
import { CartePublication } from "@/components/publication";
import { Formulaire } from "@/components/formulaire";
import { EnTete } from "@/components/ui/page";
import { Statut } from "@/components/ui/statut";
import { db } from "@/lib/db";
import { exiger } from "@/modules/auth/session";
import { changerPublication, enregistrerPublication } from "@/modules/contenus/actions-publications";
import { DESTINATIONS, PUBLICS, TYPES_PUBLICATION } from "@/modules/contenus/libelles";
import { etatPublication } from "@/modules/contenus/publications";
import { champDateHeure } from "@/modules/tresorerie/agents";

export const metadata = { title: "Publication" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await exiger("contenus.gerer");
  const { id } = await params, nouvelle = id === "nouvelle";
  if (!nouvelle && !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const p = nouvelle ? null : await db.publication.findUnique({ where: { id }, include: { media: { select: { id: true, mimeType: true } }, _count: { select: { views: true } } } });
  if (!nouvelle && !p) notFound();
  const etat = p && etatPublication(p), archivee = etat === "ARCHIVEE";
  const valeurs: Record<string, string> = p ? { type: p.type, titre: p.title, texte: p.body, public: p.audience, description: p.mediaAlt ?? "", banniere: p.banner ? "oui" : "", destination: p.ctaHref ?? "", bouton: p.ctaLabel ?? "", epingler: p.pinned ? "oui" : "", suite: etat === "PUBLIEE" || etat === "PROGRAMMEE" ? etat : "BROUILLON", quand: etat === "PROGRAMMEE" ? champDateHeure(p.publishAt) : "" } : { public: "TOUS", destination: "", suite: "BROUILLON" };
  return (
    <>
      <EnTete titre={p?.title ?? "Nouvelle publication"} intro={p ? `${p._count.views} lecture${p._count.views > 1 ? "s" : ""}` : "Elle apparaît dans « Actualités et opportunités », dans l'espace des clients choisis."} retour={["/admin/publications", "Publications"]} action={etat && <Statut code={etat} />} />
      <div className="grid items-start gap-6 xl:grid-cols-[1.2fr_1fr]">
        {!archivee && <section className="carte"><Formulaire action={enregistrerPublication} fixe={p ? { id: p.id } : {}} valeurs={valeurs} champs={[
          { nom: "type", libelle: "Type", type: "choix", options: Object.entries(TYPES_PUBLICATION) }, { nom: "titre", libelle: "Titre", type: "texte", max: 120 }, { nom: "texte", libelle: "Contenu", type: "zone", max: 3000 },
          { nom: "public", libelle: "Public", type: "choix", options: Object.entries(PUBLICS) },
          { nom: "media", libelle: p?.media ? "Remplacer l'image ou la vidéo" : "Image ou courte vidéo", type: "fichier", video: true, facultatif: true, aide: "8 Mo au maximum." },
          ...(p?.media ? [{ nom: "retirer", libelle: "Retirer l'image ou la vidéo actuelle", type: "case" as const }] : []),
          { nom: "description", libelle: "Description de l'image ou de la vidéo", type: "texte", facultatif: true, max: 200 }, { nom: "banniere", libelle: "Afficher l'image en bannière large, au-dessus du titre", type: "case" },
          { nom: "destination", libelle: "Page ouverte par le bouton", type: "choix", options: [["", "Aucun bouton"], ...Object.entries(DESTINATIONS)] }, { nom: "bouton", libelle: "Texte du bouton", type: "texte", facultatif: true, max: 40 },
          { nom: "epingler", libelle: "Épingler en haut du fil", type: "case" },
          { nom: "suite", libelle: "Publication", type: "boutons", options: [["BROUILLON", "Garder en brouillon"], ["PUBLIEE", "Publier maintenant"], ["PROGRAMMEE", "Programmer"]] }, { nom: "quand", libelle: "Date programmée", type: "dateheure", facultatif: true },
        ]} /></section>}
        <div className="space-y-6">
          {p && <section><h2 className="mb-3 text-xl">Aperçu</h2><CartePublication p={p} /></section>}
          {p && !archivee && <section className="carte"><h2 className="mb-3 text-lg">Retirer du fil</h2><Formulaire key={p.status} action={changerPublication} fixe={{ id: p.id }} boutons={[etat === "PUBLIEE" || etat === "PROGRAMMEE" ? { nom: "geste", valeur: "desactiver", texte: "Désactiver", secondaire: true } : { nom: "geste", valeur: "reactiver", texte: "Publier", secondaire: true }, { nom: "geste", valeur: "archiver", texte: "Archiver définitivement", secondaire: true }]} /></section>}
        </div>
      </div>
    </>
  );
}
