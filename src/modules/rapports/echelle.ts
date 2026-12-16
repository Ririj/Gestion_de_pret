/** Graduations rondes : 1, 2 ou 5 fois une puissance de dix, quatre à cinq lignes. */
export function echelle(v: number) {
  if (!(v > 0)) return { max: 4, pas: 1 };
  const brut = v / 4, p = 10 ** Math.floor(Math.log10(brut)), pas = Math.max(1, ([1, 2, 5, 10].find((x) => x * p >= brut) ?? 10) * p);
  return { pas, max: Math.ceil(v / pas) * pas };
}
