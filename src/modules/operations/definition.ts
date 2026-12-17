import type { z } from "zod";
import { Refus } from "@/lib/action";
import type { Tx } from "@/lib/db";
import type { Permission } from "@/modules/auth/permissions";

export { Refus as OperationRefusee };

export type Definition<T extends z.ZodType = z.ZodType> = {
  titre: string;
  schema: T;
  /** Qui peut la demander. Par défaut : le super administrateur. La validation lui revient toujours. */
  permission?: Permission;
  /** Droit qui, confié à un administrateur, lui permet d'appliquer l'opération lui-même. */
  delegation?: Permission;
  /** Ce que la personne qui valide doit lire. */
  resume: (v: z.infer<T>) => Promise<string[]> | string[];
  executer: (tx: Tx, v: z.infer<T>, auteurId: string, motif: string) => Promise<void>;
  /** Mesure de protection appliquée sans attendre un deuxième accord. */
  urgente?: (v: z.infer<T>) => boolean;
  cible?: (v: z.infer<T>) => string;
  /** Compte du client concerné : il ne peut ni demander ni valider l'opération. */
  beneficiaire?: (tx: Tx, v: z.infer<T>) => Promise<string | undefined>;
};
export const definir = <T extends z.ZodType>(d: Definition<T>) => d as unknown as Definition;
