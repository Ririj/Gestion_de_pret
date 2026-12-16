import Link from "next/link";
import { Bell } from "lucide-react";
import { EnTete, Vide } from "@/components/ui/page";
import { db } from "@/lib/db";
import { enDateHeure } from "@/lib/format";
import { ouvrirNotification, toutMarquerLu } from "@/modules/notifications/actions";

export async function Cloche({ userId, href }: { userId: string; href: string }) {
  const n = await db.notification.count({ where: { userId, readAt: null } });
  return (
    <Link href={href} className="relative grid size-12 place-items-center rounded-lg text-foret hover:bg-menthe" aria-label={`Notifications, ${n} non lue${n > 1 ? "s" : ""}`}>
      <Bell className="size-6" aria-hidden />{n > 0 && <span className="absolute top-1 right-1 grid min-w-5 place-items-center rounded-full bg-alerte px-1 text-xs font-bold text-white" aria-hidden>{n > 99 ? "99+" : n}</span>}
    </Link>
  );
}

export async function MesNotifications({ userId }: { userId: string }) {
  const liste = await db.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 50 });
  return (
    <div className="max-w-3xl">
      <EnTete titre="Notifications" action={liste.some((n) => !n.readAt) && <form action={toutMarquerLu}><button type="submit" className="btn-secondaire">Tout marquer comme lu</button></form>} />
      {liste.length === 0 ? <Vide titre="Aucune notification" /> : <ul className="space-y-3">{liste.map((n) => <li key={n.id} className={`carte ${n.readAt ? "" : "border-emeraude bg-menthe/50"}`}><p className="font-bold text-foret">{n.title}{!n.readAt && <span className="ml-2 text-sm text-emeraude-fonce">Nouveau</span>}</p><p className="mt-1">{n.body}</p><div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-sm text-sourdine">{enDateHeure(n.createdAt)}{n.href?.startsWith("/") && <form action={ouvrirNotification}><input type="hidden" name="id" value={n.id} /><button type="submit" className="lien min-h-11 text-base">Ouvrir<span className="sr-only"> : {n.title}</span></button></form>}</div></li>)}</ul>}
    </div>
  );
}
