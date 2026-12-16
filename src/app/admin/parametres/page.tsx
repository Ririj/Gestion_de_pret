import { Bandeau } from "@/components/ui/bandeau";
import { Donnees, EnTete } from "@/components/ui/page";
import Link from "next/link";
import { db } from "@/lib/db";
import { fcfa, pourcent } from "@/lib/format";
import { exiger } from "@/modules/auth/session";
import { lireParametres, PARAMETRES } from "@/modules/parametres/parametres";
import { tauxAnnuelMaximal } from "@/finance";
import { reglesActives } from "@/modules/prets/regles";

export const metadata = { title: "Paramètres" };
const MODES = { FORFAITAIRE: "Forfait pour toute la durée", PERIODIQUE: "Par mois, sur le capital initial", CAPITAL_RESTANT: "Par mois, sur le capital restant" };

export default async function Page() {
  await exiger("configuration.gerer");
  const [r, p, roles] = await Promise.all([reglesActives(), lireParametres(), db.role.findMany({ include: { permissions: { include: { permission: true } }, _count: { select: { users: true } } } })]);
  const { interet: i, penalite: n, remise: d } = r;
  const max = i && tauxAnnuelMaximal({ taux: i.rate.toString(), mode: i.mode, dureeMin: i.minMonths, dureeMax: i.maxMonths, montant: Math.max(100000, Number(i.minAmount)), remboursements: i.repaymentModes });
  const modifier = (section: string) => <Link href={`/admin/parametres/${section}`} className="btn-secondaire mt-4 w-full">Modifier</Link>;
  return (
    <>
      <EnTete titre="Paramètres" intro="Chaque contrat garde les règles en vigueur le jour de sa création. Une nouvelle règle ne change jamais un prêt existant." />
      {i?.annualRateCap && max?.gt(i.annualRateCap.toString()) && <Bandeau ton="erreur">Vos conditions atteignent {pourcent(max)} par an, au-dessus du plafond légal renseigné ({pourcent(i.annualRateCap)}).</Bandeau>}
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
        <section className="carte"><h2 className="text-xl">Intérêts</h2>{i && <div className="mt-2"><Donnees lignes={[["Version", i.version], ["Taux", pourcent(i.rate)], ["Calcul", MODES[i.mode]], ["Durée", `${i.minMonths} à ${i.maxMonths} mois`], ["Montant", `${fcfa(i.minAmount)} à ${fcfa(i.maxAmount)}`], ["Taux annuel le plus élevé", max ? pourcent(max) : "—"], ["Plafond légal annuel", i.annualRateCap ? pourcent(i.annualRateCap) : <span key="c" className="text-alerte">À définir selon le pays</span>]]} /></div>}{modifier("interet")}</section>
        <section className="carte"><h2 className="text-xl">Pénalités et fidélité</h2><div className="mt-2"><Donnees lignes={[...(n ? ([["Pénalité", `${pourcent(n.rate)} par ${n.periodDays} jours complets`], ["Délai de grâce", `${n.graceDays} jours`], ["Maximum", `${pourcent(n.capRate)} de l'échéance`]] as const) : []), ...(d ? ([["Réduction fidélité", `${pourcent(d.rate)} des intérêts`], ["Condition", `Score ${d.minScore} et ${d.minSettledLoans} prêts soldés`]] as const) : [])]} /></div><div className="grid gap-3 sm:grid-cols-2">{modifier("penalite")}<Link href="/admin/parametres/fidelite" className="btn-secondaire w-full sm:mt-4">Modifier la fidélité</Link></div></section>
        <section className="carte"><h2 className="text-xl">Tranches de prêt</h2><ul className="mt-2 divide-y divide-trait">{r.tranches.map((t) => <li key={t.id} className="py-3"><p className="font-bold">{t.label} : {fcfa(t.minAmount)} {t.maxAmount ? `à ${fcfa(t.maxAmount)}` : "et plus"}</p><p className="text-sourdine">{["Identité", t.requiresReferral && "recommandation", t.requiresGuarantee && "garantie", t.requiresDebtAcknowledgment && "reconnaissance de dette", t.requiresSuperAdmin && "accord du super administrateur"].filter(Boolean).join(", ")}</p></li>)}</ul>{modifier("tranches")}</section>
        <section className="carte"><h2 className="text-xl">Pays, sécurité et contact</h2><div className="mt-2"><Donnees lignes={(Object.keys(PARAMETRES) as (keyof typeof PARAMETRES)[]).map((k) => [PARAMETRES[k].label, p[k] === "" ? "Non renseigné" : String(p[k])] as const)} /></div>{modifier("general")}</section>
        <section className="carte lg:col-span-2"><h2 className="text-xl">Rôles et permissions</h2><ul className="mt-2 divide-y divide-trait">{roles.map((x) => <li key={x.code} className="py-3"><p className="font-bold">{x.label} <span className="font-normal text-sourdine">({x._count.users} compte{x._count.users > 1 ? "s" : ""})</span></p><p>{x.permissions.map((y) => y.permission.label).join(", ")}</p></li>)}</ul></section>
      </div>
    </>
  );
}
