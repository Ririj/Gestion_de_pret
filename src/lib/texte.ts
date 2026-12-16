/** Retire ce que PostgreSQL refuse d'enregistrer : caractère nul et moitié d'émoji laissée par une coupe. */
export const propre = (v: string) => v.replaceAll("\0", "").toWellFormed();
