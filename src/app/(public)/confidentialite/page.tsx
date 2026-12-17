export const metadata = { title: "Confidentialité" };

const ENGAGEMENTS = [
  ["Vos données sont privées", "Seules les personnes chargées de votre dossier y accèdent, selon leur rôle."],
  ["Vos dettes ne sont jamais publiques", "Aucune liste, aucun affichage, aucun message à vos proches."],
  ["Votre recommandeur ne voit pas votre dossier", "Il sait seulement que son code a été utilisé."],
  ["Vos documents sont protégés", "Pièces d'identité, photo de votre visage et garanties ne sont accessibles par aucun lien public."],
  ["Votre photo sert à vérifier votre identité", "Une personne de l'équipe la compare à votre carte. Aucun logiciel de reconnaissance du visage n'est utilisé."],
  ["Vos conversations restent privées", "Vous les partagez uniquement avec les personnes qui vous répondent."],
  ["Nos notifications sont discrètes", "Elles vous invitent à ouvrir votre espace, sans afficher de montant."],
] as const;

export default function Page() {
  return (
    <div className="conteneur py-10 lg:py-16">
      <h1 className="text-3xl sm:text-4xl">Votre confidentialité est importante</h1>
      <p className="mt-4 max-w-2xl text-lg">Emprunter est une affaire personnelle. Voici les règles que la plateforme applique.</p>
      <dl className="mt-10 grid max-w-4xl gap-x-12 gap-y-8 sm:grid-cols-2">
        {ENGAGEMENTS.map(([t, d]) => <div key={t} className="border-t-2 border-emeraude pt-4"><dt className="text-lg font-bold text-foret">{t}</dt><dd className="mt-1">{d}</dd></div>)}
      </dl>
    </div>
  );
}
