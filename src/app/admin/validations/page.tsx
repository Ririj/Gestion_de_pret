import { FormulaireDecision } from "@/components/formulaire-sensible";
import { EnTete, Vide } from "@/components/ui/page";
import { Statut } from "@/components/ui/statut";
import { db } from "@/lib/db";
import { enDateHeure } from "@/lib/format";
import { exiger } from "@/modules/auth/session";
import { estOperation, OPERATIONS, resumer } from "@/modules/operations/registre";

export const metadata = { title: "Validations" };
const titre = (a: string) => (estOperation(a) ? OPERATIONS[a].titre : a);

export default async function Page() {
  const s = await exiger("configuration.gerer");
  const inclure = { requestedBy: true, decidedBy: true } as const;
  const [attente, passees] = await Promise.all([
    db.approvalRequest.findMany({ where: { status: "EN_ATTENTE" }, orderBy: { createdAt: "asc" }, include: inclure }),
    db.approvalRequest.findMany({ where: { status: { not: "EN_ATTENTE" } }, orderBy: { createdAt: "desc" }, take: 30, include: inclure }),
  ]);
  const resumes = new Map(await Promise.all([...attente, ...passees].map(async (d) => [d.id, await resumer(d.action, d.payload)] as const)));
  const detail = (id: string) => <ul className="mt-3 list-disc space-y-1 pl-5">{resumes.get(id)!.map((x) => <li key={x} className={x.includes("ATTENTION") ? "font-bold text-alerte" : ""}>{x}</li>)}</ul>;
  return (
    <>
      <EnTete titre="Validations" intro="Les changements sensibles demandent l'accord d'un deuxième super administrateur. Si vous êtes seul, votre second facteur et un motif suffisent." />
      <h2 className="mb-3 text-xl">En attente</h2>
      {attente.length === 0 ? <Vide titre="Aucune demande en attente" /> : <div className="space-y-5">{attente.map((d) => <article key={d.id} className="carte grid gap-6 lg:grid-cols-2"><div><h3 className="text-lg">{titre(d.action)}</h3><p className="text-sm text-sourdine">{d.requestedBy.firstName} {d.requestedBy.lastName}, {enDateHeure(d.createdAt)}</p>{detail(d.id)}<p className="mt-3"><strong>Raison :</strong> {d.reason}</p></div><FormulaireDecision id={d.id} peutApprouver={d.requestedById !== s.user.id} /></article>)}</div>}
      <h2 className="mt-9 mb-3 text-xl">Décisions récentes</h2>
      {passees.length === 0 ? <p className="text-sourdine">Aucune décision pour l'instant.</p> : <ul className="carte divide-y divide-trait py-1! sm:py-2!">{passees.map((d) => <li key={d.id} className="py-3"><details><summary className="flex min-h-12 flex-wrap items-center justify-between gap-3"><span><strong className="block">{titre(d.action)}</strong><span className="text-sm text-sourdine">{enDateHeure(d.decidedAt)}, par {d.decidedBy?.firstName ?? "—"}</span></span><Statut code={d.status} /></summary>{detail(d.id)}<p className="mt-2 pb-2"><strong>Raison :</strong> {d.reason}{d.decisionNote && `. ${d.decisionNote}`}</p></details></li>)}</ul>}
    </>
  );
}
