import Link from "next/link";
import { Bandeau } from "@/components/ui/bandeau";
import { FormulaireConnexion } from "./formulaire";

export const metadata = { title: "Connexion" };

const MOTIFS: Record<string, string> = {
  expiree: "Votre session a expiré pour protéger votre compte. Reconnectez-vous pour continuer.",
  session: "Connectez-vous pour ouvrir cette page.",
  motdepasse: "Votre mot de passe est modifié. Connectez-vous avec le nouveau.",
  deconnexion: "Vous êtes déconnecté.",
};

export default async function Page({ searchParams }: { searchParams: Promise<{ motif?: string }> }) {
  const motif = MOTIFS[(await searchParams).motif ?? ""];
  return (
    <>
      <h1 className="text-3xl sm:text-4xl">Connexion à votre espace</h1>
      {motif && <div className="mt-6"><Bandeau>{motif}</Bandeau></div>}
      <FormulaireConnexion />
      <p className="mt-4"><Link href="/mot-de-passe-oublie" className="lien inline-block py-2">Mot de passe oublié ?</Link></p>
      <p><Link href="/aide/se-connecter" className="lien inline-block py-2">Comment se connecter, en images</Link></p>
      <p className="mt-6 border-t border-trait pt-6">Pas encore de compte ? <Link href="/inscription" className="lien inline-block py-2">Créer mon compte</Link></p>
    </>
  );
}
