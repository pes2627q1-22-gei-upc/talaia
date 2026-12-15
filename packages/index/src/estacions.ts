import { Seasons } from 'astronomy-engine';

/** Instants dels canvis d'estació a l'hemisferi nord. */
export function estacionsAny(any: number) {
  const s = Seasons(any);
  return [
    s.mar_equinox.date,
    s.jun_solstice.date,
    s.sep_equinox.date,
    s.dec_solstice.date,
  ] as const;
}
