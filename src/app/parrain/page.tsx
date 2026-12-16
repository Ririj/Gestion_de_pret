import { EnTete, Vide } from "@/components/ui/page";
import { Statut } from "@/components/ui/statut";
import { db } from "@/lib/db";
import { enDateHeure } from "@/lib/format";
import { exiger } from "@/modules/auth/session";
import { lireParametres } from "@/modules/parametres/parametres";
import { annulerCode } from "@/modules/parrainage/actions";
import { Generateur } from "./generateur";

export default async function Page() {
  const { user } = await exiger("espace.parrain");
  // Ni le nom ni le dossier du client ne sont lus ici : le recommandeur ne voit que ses codes.
  const [codes, p] = await Promise.all([
    db.referralOtp.findMany({ where: { referrer: { userId: user.id } }, orderBy: { createdAt: "desc" }, take: 100, select: { id: true, createdAt: true, usedAt: true, revokedAt: true, expiresAt: true } }),
    lireParametres(),
  ]);
  const etat = (c: (typeof codes)[number]) => (c.usedAt ? "UTILISE" : c.revokedAt ? "REVOQUE" : c.expiresAt < new Date() ? "EXPIRE" : "VALABLE");
  return (
    <>
      <EnTete titre={`Bonjour, ${user.firstName}`} intro={`Un code confirme que vous connaissez la personne. Il sert une seule fois et reste valable ${p["otp.parrainage_minutes"]} minutes.`} />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.4fr]">
        <div className="space-y-5"><section className="rounded-xl bg-foret p-6 text-white"><p>Personnes recommandées</p><p className="text-5xl font-extrabold">{codes.filter((c) => c.usedAt).length}</p></section><Generateur /><p className="text-sourdine">Vous ne voyez jamais la demande, les dettes ou les documents des personnes recommandées.</p></div>
        <section><h2 className="mb-3 text-xl">Historique des codes</h2>{codes.length === 0 ? <Vide titre="Aucun code créé" /> : <ul className="carte divide-y divide-trait py-1! sm:py-2!">{codes.map((c) => <li key={c.id} className="flex items-center justify-between gap-4 py-4"><span className="montant">{enDateHeure(c.createdAt)}</span><span className="flex flex-wrap items-center justify-end gap-3"><Statut code={etat(c)} />{etat(c) === "VALABLE" && <form action={annulerCode}><input type="hidden" name="id" value={c.id} /><button type="submit" className="btn-secondaire">Révoquer</button></form>}</span></li>)}</ul>}</section>
      </div>
    </>
  );
}
