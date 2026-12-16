import { hash, verify } from "@node-rs/argon2";

const OPTIONS = { algorithm: 2 /* Argon2id */, memoryCost: 19456, timeCost: 2, parallelism: 1 };

export const hacher = (motDePasse: string) => hash(motDePasse, OPTIONS);

let leurre: Promise<string> | undefined;
/** Même durée de calcul que le compte existe ou non, pour ne pas révéler les numéros inscrits. */
export async function verifier(empreinte: string | undefined, motDePasse: string): Promise<boolean> {
  const cible = empreinte ?? (await (leurre ??= hacher("compte-inexistant")));
  return (await verify(cible, motDePasse)) && empreinte !== undefined;
}
