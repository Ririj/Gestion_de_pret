import { Bandeau } from "@/components/ui/bandeau";

export function CodesSecours({ codes }: { codes: string[] }) {
  return (
    <div className="space-y-5">
      <Bandeau>Notez ces codes sur papier et rangez-les en lieu sûr. Ils ne seront plus affichés.</Bandeau>
      <p>Chacun remplace une fois votre application si vous perdez votre téléphone.</p>
      <ul className="montant grid grid-cols-2 gap-x-6 gap-y-2 rounded-lg bg-menthe p-5 text-lg font-bold text-foret">{codes.map((c) => <li key={c}>{c}</li>)}</ul>
    </div>
  );
}
