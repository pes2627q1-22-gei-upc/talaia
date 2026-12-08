/**
 * La caixa de Catalunya amb marge (graus WGS84): la validació barata del catàleg
 * (`data/scripts/punts.ts`), dels punts de l'administració i de les propostes (TG-214), que l'app
 * també fa servir per no oferir de proposar un lloc que l'API rebutjaria (TG-215).
 *
 * Codi pur sense dependències (ADR-0028). El contorn de l'ICGC (`isInCatalonia`) es queda a l'API:
 * és pesant i és el que treu el que hi cap sense ser Catalunya (Andorra, la Catalunya Nord, el mar…),
 * amb un 422 `fora_de_catalunya`.
 */
export const CATALUNYA = { minLon: 0.15, maxLon: 3.35, minLat: 40.5, maxLat: 42.9 } as const;

/** Cert si el lloc és dins de la caixa, límits inclosos. Atura `lat` i `lon` intercanviades. */
export function isInCataloniaBox(lat: number, lon: number): boolean {
  return (
    lat >= CATALUNYA.minLat &&
    lat <= CATALUNYA.maxLat &&
    lon >= CATALUNYA.minLon &&
    lon <= CATALUNYA.maxLon
  );
}
