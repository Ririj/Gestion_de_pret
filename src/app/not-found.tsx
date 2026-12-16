import Link from "next/link";
import { Logo } from "@/components/marque/logo";

export default function Introuvable() {
  return (
    <main className="conteneur flex min-h-dvh flex-col items-start justify-center gap-6 py-12">
      <Logo />
      <h1 className="text-3xl">Cette page n'existe pas</h1>
      <p className="max-w-prose">L'adresse est peut-être incomplète, ou la page a été déplacée.</p>
      <Link href="/" className="btn-principal">Revenir à l'accueil</Link>
    </main>
  );
}
