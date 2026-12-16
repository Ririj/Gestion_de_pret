import Link from "next/link";
import { notFound } from "next/navigation";
import { Composeur, Direct } from "@/components/conversation";
import { FilMessages, INCLURE_MESSAGE } from "@/components/fil-messages";
import { Formulaire } from "@/components/formulaire";
import { Donnees, EnTete } from "@/components/ui/page";
import { Statut } from "@/components/ui/statut";
import { db } from "@/lib/db";
import { enDateHeure, telephone } from "@/lib/format";
import { exiger } from "@/modules/auth/session";
import { CATEGORIES_MESSAGE } from "@/modules/contenus/libelles";
import { affecterConversation, changerCloture, repondre, transmettreConversation } from "@/modules/messagerie/actions";
import { membresAffectables, visiblesPar } from "@/modules/messagerie/messagerie";

/** Vue commune à l'administration et à l'agent. L'agent ne trouve que ses conversations. */
export async function ConversationEquipe({ id, retour }: { id: string; retour: [string, string] }) {
  const s = await exiger("messagerie.repondre");
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [c, equipe] = await Promise.all([db.conversation.findFirst({ where: { id, ...visiblesPar({ id: s.user.id, permissions: s.permissions }) }, include: { borrower: { include: { user: true } }, assignments: { orderBy: { assignedAt: "desc" }, include: { agent: true } }, messages: { orderBy: { createdAt: "asc" }, include: INCLURE_MESSAGE } } }), membresAffectables()]);
  if (!c) notFound();
  const u = c.borrower.user, admin = s.permissions.has("messagerie.superviser"), actuel = c.assignments.find((a) => !a.endedAt), close = c.status === "CLOTURE";
  return (
    <>
      <Direct id={id} />
      <EnTete titre={c.subject} intro={`${CATEGORIES_MESSAGE[c.category]}, ${c.reference}`} retour={retour} action={<Statut code={c.status} />} />
      <div className="grid items-start gap-6 xl:grid-cols-[1.7fr_1fr]">
        <section><FilMessages messages={c.messages} moi={s.user.id} clientId={u.id} />{close ? <p className="mt-6 rounded-lg bg-brume p-4">Conversation clôturée le {enDateHeure(c.closedAt)}.</p> : <Composeur id={id} action={repondre} equipe />}</section>
        <aside aria-label="Informations et suivi" className="space-y-5">
          <section className="carte"><h2 className="text-lg">Le client</h2><Donnees lignes={[["Nom", admin ? <Link key="c" href={`/admin/emprunteurs/${c.borrowerId}`} className="lien">{u.firstName} {u.lastName}</Link> : `${u.firstName} ${u.lastName}`], ["Téléphone", telephone(u.phone)], ["Ouverte le", enDateHeure(c.createdAt)], ["En attente depuis", enDateHeure(c.waitingSince)], ["Suivie par", actuel ? `${actuel.agent.firstName} ${actuel.agent.lastName}` : "Personne"]]} /></section>
          {!close && <details className="carte" open={admin && !actuel}><summary className="min-h-11 content-center font-bold text-foret">{actuel ? "Confier à une autre personne" : "Affecter à une personne"}</summary><div className="mt-3"><Formulaire key={actuel?.id ?? "aucun"} action={affecterConversation} fixe={{ id }} champs={[{ nom: "agent", libelle: "Personne", type: "choix", options: equipe.filter(([x]) => x !== actuel?.agentId && x !== u.id) }]} bouton="Confier la conversation" />{!admin && <p className="mt-3 text-sm text-sourdine">Vous n&apos;y aurez plus accès ensuite.</p>}</div></details>}
          {!admin && !close && c.status !== "TRANSMIS_ADMINISTRATION" && <details className="carte"><summary className="min-h-11 content-center font-bold text-foret">Transmettre à l&apos;administration</summary><div className="mt-3"><Formulaire action={transmettreConversation} fixe={{ id }} champs={[{ nom: "note", libelle: "Pourquoi ?", type: "zone", aide: "Note interne, invisible pour le client." }]} bouton="Transmettre" /></div></details>}
          <section className="carte"><Formulaire key={String(close)} action={changerCloture} fixe={close ? { id, rouvrir: "oui" } : { id }} boutons={[{ nom: "_b", valeur: "1", texte: close ? "Rouvrir la conversation" : "Clôturer la conversation", secondaire: true }]} /></section>
          {admin && c.assignments.length > 1 && <section className="carte"><h2 className="text-lg">Affectations</h2><ul className="mt-2 space-y-1 text-sm">{c.assignments.map((a) => <li key={a.id}>{a.agent.firstName}, depuis le {enDateHeure(a.assignedAt)}{a.endedAt && ` jusqu'au ${enDateHeure(a.endedAt)}`}</li>)}</ul></section>}
        </aside>
      </div>
    </>
  );
}
