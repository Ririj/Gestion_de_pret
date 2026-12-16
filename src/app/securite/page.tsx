import { GardeSession } from "@/components/garde-session";
import { EnTete } from "@/components/ui/page";
import { db } from "@/lib/db";
import { enDateHeure } from "@/lib/format";
import { deconnecterAppareil, deconnecterPartout } from "@/modules/auth/actions-compte";
import { accueilPour, exigerCompte } from "@/modules/auth/session";
import { lireParametres } from "@/modules/parametres/parametres";
import { FormulaireCodesSecours, FormulaireMotDePasse } from "./formulaires";

export const metadata = { title: "Ma sécurité", robots: { index: false } };

function appareil(ua: string | null) {
  if (!ua) return "Appareil inconnu";
  const systeme = /iPhone|iPad/.test(ua) ? "iPhone ou iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac" : "Autre appareil";
  const navigateur = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "navigateur inconnu";
  return `${systeme}, ${navigateur}`;
}

export default async function Page() {
  const s = await exigerCompte();
  const p = await lireParametres();
  const limite = new Date(Date.now() - p["session.inactivite_minutes"] * 60_000);
  const [sessions, connexions, secours] = await Promise.all([
    db.session.findMany({ where: { userId: s.user.id, revokedAt: null, lastActivityAt: { gt: limite } }, orderBy: { lastActivityAt: "desc" } }),
    db.loginHistory.findMany({ where: { userId: s.user.id }, orderBy: { createdAt: "desc" }, take: 10 }),
    db.recoveryCode.count({ where: { userId: s.user.id, usedAt: null } }),
  ]);
  return (
    <main className="conteneur py-8 lg:py-12">
      <EnTete titre="Ma sécurité" retour={[accueilPour(s), "Mon espace"]} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="carte"><h2 className="text-xl">Mot de passe</h2><FormulaireMotDePasse /></section>
        <div className="space-y-6">
          <section className="carte"><h2 className="text-xl">Appareils connectés</h2>
            <ul className="mt-2 divide-y divide-trait">{sessions.map((x) => <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-bold">{appareil(x.userAgent)}</p><p className="text-sm text-sourdine">Dernière activité : {enDateHeure(x.lastActivityAt)}</p></div>{x.id === s.id ? <span className="font-bold text-emeraude-fonce">Cet appareil</span> : <form action={deconnecterAppareil}><input type="hidden" name="id" value={x.id} /><button type="submit" className="btn-secondaire">Déconnecter</button></form>}</li>)}</ul>
            <form action={deconnecterPartout} className="mt-4"><button type="submit" className="btn-secondaire w-full">Déconnecter tous les appareils</button></form>
          </section>
          {s.equipe && <section className="carte"><h2 className="text-xl">Codes de secours</h2><FormulaireCodesSecours restants={secours} /></section>}
          <section className="carte"><h2 className="text-xl">Dernières connexions</h2>{connexions.length === 0 ? <p className="mt-2 text-sourdine">Aucune connexion enregistrée.</p> : <ul className="mt-2 divide-y divide-trait">{connexions.map((c) => <li key={c.id} className="flex justify-between gap-4 py-2.5"><span><span className="montant block">{enDateHeure(c.createdAt)}</span><span className="text-sm text-sourdine">{appareil(c.userAgent)}</span></span><span className={c.success ? "" : "font-bold text-alerte"}>{c.success ? "Réussie" : "Échouée"}</span></li>)}</ul>}</section>
        </div>
      </div>
      <GardeSession resteMs={s.resteMs} avertissementMs={p["session.avertissement_minutes"] * 60_000} />
    </main>
  );
}
