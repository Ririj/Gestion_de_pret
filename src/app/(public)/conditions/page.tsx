export const metadata = { title: "Conditions d'utilisation" };

const ARTICLES = [
  ["Le service", "La plateforme permet de demander un prêt, de suivre son dossier et d'enregistrer ses remboursements. Une demande ou une simulation ne vaut pas accord."],
  ["Votre compte", "Vous fournissez des informations exactes et gardez votre mot de passe secret. La session se ferme après une période d'inactivité."],
  ["Votre prêt", "Le contrat signé fixe le montant, les intérêts, les échéances et les pénalités. Un changement de nos conditions générales ne modifie pas un contrat déjà signé."],
  ["Vos paiements", "Un paiement déclaré est vérifié avant d'être déduit de votre solde. Une capture d'écran seule ne suffit pas."],
  ["Vos réclamations", "Vous pouvez contester un montant, une pénalité ou une décision depuis votre espace."],
] as const;

export default function Page() {
  return (
    <div className="conteneur py-10 lg:py-16">
      <h1 className="text-3xl sm:text-4xl">Conditions d'utilisation</h1>
      <p className="mt-5 max-w-3xl rounded-lg bg-or-pale p-4"><strong>Version de travail.</strong> Ce texte doit être relu par un juriste avant l'ouverture au public.</p>
      <ol className="mt-8 max-w-3xl space-y-7">{ARTICLES.map(([t, d], i) => <li key={t}><h2 className="text-xl">{i + 1}. {t}</h2><p className="mt-2">{d}</p></li>)}</ol>
    </div>
  );
}
