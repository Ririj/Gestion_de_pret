import { Formulaire } from "@/components/formulaire";
import { EnTete } from "@/components/ui/page";
import { db } from "@/lib/db";
import { clientCourant } from "@/modules/auth/client";
import { CATEGORIES_RECLAMATION } from "@/modules/contenus/libelles";
import { nouvelleReclamation } from "@/modules/reclamations/actions";

export const metadata = { title: "Déposer une réclamation" };

export default async function Page({ searchParams }: { searchParams: Promise<{ pret?: string }> }) {
  const { borrower } = await clientCourant();
  const prets = await db.loan.findMany({ where: { borrowerId: borrower.id, status: { not: "ANNULE" } }, include: { application: { select: { purpose: true } } }, orderBy: { createdAt: "desc" } });
  const { pret } = await searchParams;
  const options: [string, string][] = [["", "Aucun en particulier"], ...prets.map((p): [string, string] => [p.id, `${p.application.purpose ?? "Prêt"}, ${p.reference}`])];
  return (
    <div className="max-w-2xl">
      <EnTete titre="Déposer une réclamation" intro="Expliquez ce qui vous semble incorrect. Une personne vérifiera et vous répondra." retour={["/client/reclamations", "Mes réclamations"]} />
      <section className="carte"><Formulaire action={nouvelleReclamation} valeurs={{ pret: prets.some((p) => p.id === pret) ? pret! : "" }} champs={[{ nom: "categorie", libelle: "Ce que je conteste", type: "choix", options: Object.entries(CATEGORIES_RECLAMATION) }, ...(prets.length ? [{ nom: "pret", libelle: "Prêt concerné", type: "choix" as const, options }] : []), { nom: "description", libelle: "Que s'est-il passé ?", type: "zone", max: 2000 }, { nom: "piece", libelle: "Reçu, capture ou document", type: "fichier", facultatif: true }]} bouton="Envoyer ma réclamation" /></section>
    </div>
  );
}
