import Link from "next/link";
import { notFound } from "next/navigation";
import { Formulaire } from "@/components/formulaire";
import { Donnees, EnTete } from "@/components/ui/page";
import { Statut } from "@/components/ui/statut";
import { db } from "@/lib/db";
import { enDateHeure, fcfa, telephone } from "@/lib/format";
import { exiger } from "@/modules/auth/session";
import { affecterRendezVous, annulerRendezVous } from "@/modules/tresorerie/actions";
import { agentsActifs, champDateHeure } from "@/modules/tresorerie/agents";

export const metadata = { title: "Rendez-vous espèces" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const s = await exiger("dossiers.consulter");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [a, agents] = await Promise.all([db.cashAppointment.findUnique({ where: { id }, include: { agent: true, loan: { include: { borrower: { include: { user: true } } } } } }), agentsActifs()]);
  if (!a) notFound();
  const u = a.loan.borrower.user, ouvert = ["DEMANDE", "AGENT_AFFECTE", "PROGRAMME"].includes(a.status) && s.permissions.has("paiements.confirmer");
  return (
    <>
      <EnTete titre={`Encaisser ${fcfa(a.expectedAmount)}`} intro={`${u.firstName} ${u.lastName}, prêt ${a.loan.reference}`} retour={["/admin/rendez-vous", "Rendez-vous espèces"]} action={<Statut code={a.status} />} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="carte"><Donnees lignes={[["Prêt", <Link key="p" href={`/admin/prets/${a.loanId}`} className="lien">{a.loan.reference}</Link>], ["Téléphone", telephone(u.phone)], ["Lieu", `${a.district}, ${a.city}`], ["Souhait", a.preferredSlot], ["Agent", a.agent ? `${a.agent.firstName} ${a.agent.lastName}` : "À affecter"], ["Date", enDateHeure(a.scheduledAt)]]} /></section>
        {ouvert && <div key={`${a.status}${a.agentId}${a.scheduledAt?.getTime()}`} className="space-y-6"><section className="carte"><h2 className="mb-4 text-xl">{a.agentId ? "Programmer ou modifier" : "Affecter un agent"}</h2><Formulaire action={affecterRendezVous} fixe={{ id }} valeurs={{ agent: a.agentId ?? "", quand: champDateHeure(a.scheduledAt) }} champs={[{ nom: "agent", libelle: "Agent", type: "choix", options: agents }, { nom: "quand", libelle: "Date et heure", type: "dateheure" }]} bouton="Programmer le rendez-vous" /></section><details className="carte"><summary className="min-h-11 content-center font-bold text-alerte">Annuler ce rendez-vous</summary><div className="mt-4"><Formulaire action={annulerRendezVous} fixe={{ id }} champs={[{ nom: "note", libelle: "Message au client", type: "texte" }]} bouton="Annuler le rendez-vous" /></div></details></div>}
      </div>
    </>
  );
}
