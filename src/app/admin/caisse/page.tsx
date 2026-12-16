import { randomUUID } from "node:crypto";
import { Formulaire } from "@/components/formulaire";
import { FormulaireSensible } from "@/components/formulaire-sensible";
import { Donnees, EnTete } from "@/components/ui/page";
import { db } from "@/lib/db";
import { fcfa } from "@/lib/format";
import { exiger } from "@/modules/auth/session";
import { soldeDe, soldes } from "@/modules/comptabilite/grand-livre";
import { mouvementAgent } from "@/modules/tresorerie/actions";
import { agentsActifs } from "@/modules/tresorerie/agents";

export const metadata = { title: "Caisse et capital" };
const COMPTES: [string, string][] = [["ORANGE_MONEY", "Orange Money"], ["CAISSE", "Caisse"]];

export default async function Page() {
  const s = await exiger("dossiers.consulter");
  const [t, agents, detenteurs, n] = await Promise.all([soldes(), agentsActifs(), db.ledgerEntry.findMany({ where: { accountCode: "CAISSE_AGENT", agentId: { not: null } }, distinct: ["agentId"], include: { agent: true } }), db.financialTransaction.count()]);
  const detenus = await Promise.all(detenteurs.map(async (d) => ({ id: d.agentId!, nom: `${d.agent!.firstName} ${d.agent!.lastName}`, solde: await soldeDe(db, "CAISSE_AGENT", d.agentId!) })));
  const tous = [...agents, ...detenus.filter((d) => d.solde.gt(0) && !agents.some(([id]) => id === d.id)).map((d): [string, string] => [d.id, d.nom])];
  const bloc = (titre: string, contenu: React.ReactNode) => <details className="carte"><summary className="min-h-11 content-center text-lg font-bold text-foret">{titre}</summary><div className="mt-4">{contenu}</div></details>;
  return (
    <>
      <EnTete titre="Caisse et capital" intro="Les soldes viennent du grand livre. Ils doivent correspondre à l'argent compté et au relevé Orange Money." />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <section className="carte"><h2 className="text-xl">Soldes</h2><Donnees lignes={[["Orange Money", fcfa(t.ORANGE_MONEY)], ["Caisse", fcfa(t.CAISSE)], ["Espèces chez les agents", fcfa(t.CAISSE_AGENT)], ["Capital apporté", fcfa(t.CAPITAL)], ["Capital prêté, à récupérer", fcfa(t.CREANCES_CAPITAL)]]} /></section>
          <section className="carte"><h2 className="text-xl">Espèces par agent</h2>{detenus.length === 0 ? <p className="mt-2 text-sourdine">Aucun agent ne détient d&apos;espèces.</p> : <Donnees lignes={detenus.map((d) => [d.nom, fcfa(d.solde)])} />}</section>
        </div>
        <div className="space-y-4" key={n}>
          {s.permissions.has("paiements.confirmer") && (["confier", "recevoir"] as const).map((sens) => <div key={sens}>{bloc(sens === "confier" ? "Confier des espèces à un agent" : "Recevoir les espèces d'un agent", <Formulaire action={mouvementAgent} fixe={{ sens, jeton: randomUUID() }} code champs={[{ nom: "agent", libelle: "Agent", type: "choix", options: sens === "confier" ? agents : tous }, { nom: "montant", libelle: "Montant compté ensemble", suffixe: "F", type: "nombre" }]} bouton={sens === "confier" ? "Confier ce montant" : "Enregistrer le versement"} />)}</div>)}
          {s.permissions.has("configuration.gerer") && <>
            {bloc("Apporter ou retirer du capital", <FormulaireSensible operation="capital" champs={[{ nom: "sens", libelle: "Opération", type: "boutons", options: [["apport", "Apport"], ["retrait", "Retrait"]] }, { nom: "compte", libelle: "Compte", type: "choix", options: COMPTES }, { nom: "montant", libelle: "Montant", suffixe: "F", type: "nombre" }]} bouton="Enregistrer" />)}
            {bloc("Transférer entre la caisse et Orange Money", <FormulaireSensible operation="transfert" champs={[{ nom: "depuis", libelle: "Depuis", type: "choix", options: COMPTES }, { nom: "montant", libelle: "Montant", suffixe: "F", type: "nombre" }]} bouton="Enregistrer le transfert" />)}
          </>}
        </div>
      </div>
    </>
  );
}
