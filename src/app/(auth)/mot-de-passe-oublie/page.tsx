import Link from "next/link";
import { FormulaireOubli } from "./formulaire";

export const metadata = { title: "Mot de passe oublié" };

export default function Page() {
  return <><h1 className="text-3xl sm:text-4xl">Mot de passe oublié</h1><p className="mt-3 text-lg">Nous envoyons un code à l'adresse e-mail de votre compte. Il permet de choisir un nouveau mot de passe.</p><FormulaireOubli /><p className="mt-6"><Link href="/connexion" className="lien inline-block py-2">Revenir à la connexion</Link></p></>;
}
