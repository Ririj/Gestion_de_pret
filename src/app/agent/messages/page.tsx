import Link from "next/link";
import { EnTete, Vide } from "@/components/ui/page";
import { Statut } from "@/components/ui/statut";
import { db } from "@/lib/db";
import { enDateHeure } from "@/lib/format";
import { exiger } from "@/modules/auth/session";
import { CATEGORIES_MESSAGE } from "@/modules/contenus/libelles";
import { visiblesPar } from "@/modules/messagerie/messagerie";

export const metadata = { title: "Mes conversations" };

export default async function Page() {
  const s = await exiger("espace.agent");
  const liste = await db.conversation.findMany({ where: visiblesPar({ id: s.user.id, permissions: s.permissions }), orderBy: [{ waitingSince: { sort: "asc", nulls: "last" } }, { updatedAt: "desc" }], include: { borrower: { include: { user: true } } }, take: 100 });
  return (
    <>
      <EnTete titre="Mes conversations" intro="Seules les conversations qui vous sont affectées apparaissent ici. Les clients qui attendent depuis le plus longtemps sont en premier." />
      {liste.length === 0 ? <Vide titre="Aucune conversation affectée" /> : <ul className="carte divide-y divide-trait py-1! sm:py-2!">{liste.map((c) => <li key={c.id}><Link href={`/agent/messages/${c.id}`} className="flex flex-wrap items-center justify-between gap-3 py-4 hover:text-emeraude-fonce"><span><strong className="block">{c.subject}</strong><span className="text-sm text-sourdine">{c.borrower.user.firstName} {c.borrower.user.lastName}, {CATEGORIES_MESSAGE[c.category]}{c.waitingSince && `, attend depuis le ${enDateHeure(c.waitingSince)}`}</span></span><Statut code={c.status} /></Link></li>)}</ul>}
    </>
  );
}
