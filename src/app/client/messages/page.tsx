import Link from "next/link";
import { EnTete, Vide } from "@/components/ui/page";
import { Statut } from "@/components/ui/statut";
import { db } from "@/lib/db";
import { enDateHeure } from "@/lib/format";
import { clientCourant } from "@/modules/auth/client";
import { CATEGORIES_MESSAGE } from "@/modules/contenus/libelles";

export const metadata = { title: "Assistance et messagerie" };

export default async function Page() {
  const { borrower, user } = await clientCourant();
  const liste = await db.conversation.findMany({ where: { borrowerId: borrower.id }, orderBy: { updatedAt: "desc" }, include: { _count: { select: { messages: { where: { isInternalNote: false, readAt: null, authorId: { not: user.id } } } } } } });
  return (
    <>
      <EnTete titre="Assistance et messagerie" intro="Une conversation par sujet, pour retrouver facilement chaque réponse." action={<Link href="/client/messages/nouvelle" className="btn-principal">Nouvelle conversation</Link>} />
      {liste.length === 0 ? <Vide titre="Aucune conversation"><p>Une question sur votre demande, votre argent ou un paiement ? Écrivez-nous, une personne vous répondra.</p></Vide> : <ul className="carte divide-y divide-trait py-1! sm:py-2!">{liste.map((c) => <li key={c.id}><Link href={`/client/messages/${c.id}`} className="flex flex-wrap items-center justify-between gap-3 py-4 hover:text-emeraude-fonce"><span><strong className="block">{c.subject}{c._count.messages > 0 && <span className="ml-2 rounded-full bg-emeraude px-2.5 py-0.5 text-sm text-white">{c._count.messages} nouveau{c._count.messages > 1 ? "x" : ""}</span>}</strong><span className="text-sm text-sourdine">{CATEGORIES_MESSAGE[c.category]}, {enDateHeure(c.updatedAt)}</span></span><Statut code={c.status === "TRANSMIS_ADMINISTRATION" ? "EN_COURS" : c.status === "ATTENTE_CLIENT" ? "A_VOUS" : c.status} /></Link></li>)}</ul>}
      <p className="mt-6">Un montant ou une décision vous semble incorrect ? <Link href="/client/reclamations" className="lien inline-block py-1">Déposer une réclamation</Link></p>
    </>
  );
}
