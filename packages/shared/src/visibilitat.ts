import type { ObjectiuIndex } from './indexObjectiu';
import type { IndexHora } from './indexVisibilitat';

/** Paràmetres de `GET /api/v1/visibilitat` (HU05): un lloc qualsevol de Catalunya i una hora. */
export type ConsultaVisibilitat = {
  /** Graus WGS84. */
  lat: number;
  lon: number;
  /** Instant ISO 8601 amb zona; compta l'hora que el conté. Absent: l'hora en curs. */
  hora?: string;
  /**
   * Quantes hores després de `hora` es volen també (1–48), com `?hores=` de la fitxa d'un punt
   * (HU52, TG-308). Absent: només l'hora demanada, i la resposta no porta `properesHores`.
   */
  hores?: number;
  /**
   * El fenomen de l'índex (ADR-0041, TG-341), com `?objectiu=` de la fitxa d'un punt. Absent: el
   * cel estrellat. Les hores en què el fenomen no passa porten `factors.sol = 0`.
   */
  objectiu?: ObjectiuIndex;
};

/**
 * `GET /api/v1/visibilitat`: l'índex d'una ubicació escollida al mapa, calculat al moment per a
 * una hora (HU05, ADR-0031). Els factors són els mateixos que a la fitxa d'un punt (HU04).
 */
export type VisibilitatUbicacio = {
  /** On s'ha calculat: la ubicació consultada, arrodonida a 0,01° (~1 km). Graus WGS84. */
  lat: number;
  lon: number;
  /**
   * Foscor del cel que s'ha fet servir (SQM, mag/arcsec²): la del punt publicat més proper, si
   * n'hi ha un a 1 km o menys. Només és mesurada si el punt és a la mateixa cel·la; si és d'una
   * de veïna, `index.foscorEstimada` és cert. `null`: cap punt prou a prop (foscor estimada).
   */
  sqm: number | null;
  /** L'índex de l'hora demanada (inici de l'hora, UTC), amb els factors. */
  index: IndexHora;
  /**
   * El Sol encara no s'ha post (factor `sol` 0 del cel estrellat, també amb un altre `objectiu`):
   * l'índex val 0 per l'hora, no pel cel.
   */
  deDia: boolean;
  /**
   * Només amb `hores`: l'índex de les hores següents a la demanada, en ordre i amb els factors (HU52,
   * TG-308). Totes surten de la mateixa previsió de la cel·la (una sola consulta per al límit). Les
   * que queden més enllà de la previsió o de les 72 h consultables no hi són.
   */
  properesHores?: IndexHora[];
};
