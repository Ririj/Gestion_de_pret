import Link from "next/link";
import { ICONES, MENU_CLIENT } from "@/components/navigation/liens";
import { EnTete } from "@/components/ui/page";
import { clientCourant } from "@/modules/auth/client";

export const metadata = { title: "Toutes les rubriques" };

export default async function Page() {
  await clientCourant();
  return <><EnTete titre="Toutes les rubriques" /><div className="space-y-7">{MENU_CLIENT.map((g, i) => <section key={i}>{g.titre && <h2 className="mb-2 text-lg">{g.titre}</h2>}<ul className="carte divide-y divide-trait py-1!">{g.liens.map((l) => { const Icone = ICONES[l.icone]; return <li key={l.href}><Link href={l.href} className="flex min-h-14 items-center gap-4 font-bold"><Icone className="size-6 text-emeraude" aria-hidden />{l.texte}</Link></li>; })}</ul></section>)}</div></>;
}
