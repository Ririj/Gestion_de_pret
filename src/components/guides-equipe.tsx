import { Download } from "lucide-react";
import { GUIDES } from "@/modules/contenus/guides-equipe";

export function GuidesEquipe({ permissions }: { permissions: Set<string> }) {
  return <section><h2 className="mb-3 text-xl">Guides illustrés</h2><ul className="flex flex-wrap gap-3">{GUIDES.filter((g) => permissions.has(g.permission)).map((g) => <li key={g.nom}><a href={`/guides/${g.nom}`} download className="btn-secondaire"><Download className="size-5 shrink-0" aria-hidden />{g.titre} (PDF)</a></li>)}</ul></section>;
}
