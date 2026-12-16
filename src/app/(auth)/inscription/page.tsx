import Link from "next/link";
import { FormulaireInscription } from "./formulaire";

export const metadata = { title: "Créer mon compte" };

export default function Page() {
  return (
    <>
      <h1 className="text-3xl sm:text-4xl">Créer mon compte</h1>
      <p className="mt-3 text-lg">Déjà inscrit ? <Link href="/connexion" className="lien inline-block py-2">Me connecter</Link></p>
      <p><Link href="/aide/creer-son-compte" className="lien inline-block py-2">Comment faire, en images</Link></p>
      <FormulaireInscription />
    </>
  );
}
