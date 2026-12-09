/**
 * Índex de visibilitat per fenomen (HU47, TG-272, ADR-0041): el mateix 0–100 i les mateixes franges
 * que l'índex v2, però calculat per a l'objectiu que l'usuari vol veure (`ObjectiuObservacio`).
 * El calcula `@talaia/index` (`calculaIndexObjectiu`).
 */
import type { IndexVisibilitat } from './indexVisibilitat';
import type { ObjectiuObservacio } from './recomanacions';

/**
 * Els objectius que tenen índex propi a `index_visibilitat` (ADR-0041): els mateixos set que
 * `ObjectiuObservacio`. És el que admet `GET /punts?objectiu=` (TG-273).
 */
export type ObjectiuIndex = ObjectiuObservacio;

/**
 * Els valors d'`ObjectiuIndex`, en l'ordre de «Què vols veure?». Els fan servir la validació de
 * l'API i el desplegable de «Mostra el mapa» (TG-274).
 */
export const OBJECTIUS_INDEX = [
  'pluja_estels',
  'eclipsi',
  'via_lactia',
  'posta_sol',
  'sortida_sol',
  'cel_estrellat',
  'constellacions',
] as const satisfies readonly ObjectiuIndex[];

/**
 * Els factors de l'índex d'un objectiu, de 0 a 1: `índex = 100 × nuvols × condicio × qualitat ×
 * humitat`. Els opcionals són les peces de la condició i de la qualitat que fa servir cada
 * objectiu, perquè la fitxa pugui explicar el resultat.
 */
export type FactorsObjectiu = {
  /** Núvols: els de l'índex v2; a la posta i la sortida, només els baixos. */
  nuvols: number;
  /** Si a aquella hora l'objectiu es pot veure (0: no hi ha res a veure, faci el cel que faci). */
  condicio: number;
  /** Com de bé es veu quan es pot veure. */
  qualitat: number;
  /** La humitat de la v2 als objectius de nit; 1 a la posta, la sortida i l'eclipsi. */
  humitat: number;
  /** Factor Sol de la v1 (cel estrellat, constel·lacions, pluja d'estels) o el de la Via Làctia. */
  sol?: number;
  /** Foscor del cel (v1) o la més exigent de la Via Làctia. */
  foscor?: number;
  /** Lluna (v2, amb el relleu) o la més exigent de la Via Làctia. */
  lluna?: number;
  /** Via Làctia: 1 si el centre galàctic és sobre l'horitzó del punt, 0,5 si no. */
  centreGalactic?: number;
  /** Pluja d'estels: sinus de l'alçada del radiant (R). La taxa visible és R × A × Z. */
  radiant?: number;
  /** Pluja d'estels: activitat respecte del màxim (1 la nit del màxim, la meitat per cada dia més). */
  activitat?: number;
  /** Pluja d'estels: la ZHR del màxim respecte de 100 (1 per a les grans). */
  zhr?: number;
  /** Posta i sortida: 1 amb l'horitzó pla, 0,5 amb una carena de 10° o més on es pon o surt el Sol. */
  horitzo?: number;
  /** Eclipsi solar: part del disc tapada; lunar, 1. */
  obscuracio?: number;
};

/** L'índex d'un objectiu en un lloc i una hora. */
export type IndexObjectiuHora = IndexVisibilitat & {
  objectiu: ObjectiuObservacio;
  /** Inici de l'hora, ISO 8601 en UTC. */
  hora: string;
  factors: FactorsObjectiu;
  /** La foscor és l'estimada (el punt no té SQM, ADR-0020). Només als objectius que en fan servir. */
  foscorEstimada: boolean;
};
