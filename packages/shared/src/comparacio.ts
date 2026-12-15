import type { IndexHora } from './indexVisibilitat';
import type { PuntFitxa } from './punts';

/**
 * Un punt de la comparació: les dades de la fitxa que calen per identificar-lo i l'índex de cada
 * hora de l'eix comú (`ComparacioPunts.hores`), en el mateix ordre i amb la mateixa llargada.
 */
export type PuntComparat = Pick<PuntFitxa, 'id' | 'nom' | 'municipi' | 'lat' | 'lon' | 'sqm'> & {
  /** `index[k]` és l'índex de `hores[k]`, o `null` si el worker no l'ha calculat per a aquest punt. */
  index: Array<IndexHora | null>;
};

/**
 * `GET /api/v1/punts/comparacio`: l'índex per hores de 2 a 4 punts publicats en una mateixa vista
 * (HU03, TG-196). Els punts van en l'ordre en què s'han demanat.
 */
export type ComparacioPunts = {
  /**
   * L'eix d'hores comú, ISO 8601 en UTC: l'hora en curs i les `?hores=` següents, sempre totes,
   * encara que algun punt (o cap) no en tingui l'índex.
   */
  hores: string[];
  punts: PuntComparat[];
};
