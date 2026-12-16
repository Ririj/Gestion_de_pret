import Link from "next/link";
import { notFound } from "next/navigation";
import { Composeur, Direct } from "@/components/conversation";
import { FilMessages, INCLURE_MESSAGE } from "@/components/fil-messages";
import { EnTete } from "@/components/ui/page";
import { Statut } from "@/components/ui/statut";
import { db } from "@/lib/db";
import { clientCourant } from "@/modules/auth/client";
import { CATEGORIES_MESSAGE } from "@/modules/contenus/libelles";
import { envoyerMessage } from "@/modules/messagerie/actions";

export const metadata = { title: "Conversation" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { borrower, user } = await clientCourant();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  // Les notes internes sont exclues dès la requête : elles ne quittent jamais le serveur.
  const c = await db.conversation.findFirst({ where: { id, borrowerId: borrower.id }, include: { messages: { where: { isInternalNote: false }, orderBy: { createdAt: "asc" }, include: INCLURE_MESSAGE } } });
  if (!c) notFound();
  return (
    <div className="max-w-3xl">
      <Direct id={id} />
      <EnTete titre={c.subject} intro={`${CATEGORIES_MESSAGE[c.category]}, ${c.reference}`} retour={["/client/messages", "Mes conversations"]} action={<Statut code={c.status === "TRANSMIS_ADMINISTRATION" ? "EN_COURS" : c.status === "ATTENTE_CLIENT" ? "A_VOUS" : c.status} />} />
      <FilMessages messages={c.messages} moi={user.id} clientId={user.id} />
      {c.status === "CLOTURE" ? <p className="mt-6 rounded-lg bg-brume p-4">Cette conversation est clôturée. <Link href="/client/messages/nouvelle" className="lien">Ouvrir une nouvelle conversation</Link></p> : <Composeur id={id} action={envoyerMessage} />}
    </div>
  );
}
