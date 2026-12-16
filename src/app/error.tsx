"use client";
export default function Erreur({ reset }: { reset: () => void }) {
  return (
    <main className="conteneur flex min-h-[60dvh] flex-col items-start justify-center gap-5 py-12">
      <h1 className="text-3xl">La page n'a pas pu s'afficher</h1>
      <p className="max-w-prose">Vérifiez votre connexion internet, puis réessayez. Vos informations enregistrées ne sont pas perdues.</p>
      <button type="button" onClick={reset} className="btn-principal">Réessayer</button>
    </main>
  );
}
