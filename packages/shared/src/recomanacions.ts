import type { IndexHora } from './indexVisibilitat';
import type { PuntObservacio } from './punts';

/**
 * El que l'usuari vol veure (pantalla «Què vols veure?», mockup 02, HU01). No és el `tipus` dels
 * esdeveniments del calendari (P14): aquí es tria un objectiu d'observació, i n'hi ha que no
 * són esdeveniments (la Via Làctia o el cel estrellat es poden veure qualsevol nit fosca).
 */
export type ObjectiuObservacio =
  | 'pluja_estels'
  | 'eclipsi'
  | 'via_lactia'
  | 'posta_sol'
  | 'sortida_sol'
  | 'cel_estrellat'
  | 'constellacions';

/** Consulta de recomanacions que surt de «Què vols veure?» (`GET /api/v1/recomanacions`, TG-100). */
export type ConsultaRecomanacions = {
  objectiu: ObjectiuObservacio;
  /** D'on surt l'usuari, en graus WGS84. */
  origen: { lat: number; lon: number };
  /**
   * Nit de l'observació (`YYYY-MM-DD`): el dia del vespre. La nit va de les 12:00 d'aquest dia a
   * les 12:00 de l'endemà, com a `GET /punts/{id}/index`.
   */
  data: string;
  /**
   * Franja horària en hores locals de Catalunya (0–23), diferents. Una hora d'abans de les 12 és
   * la de l'endemà de `data` (de 01 a 05 és la matinada després del vespre). Si `finsA` < `desDe`,
   * acaba l'endemà de `desDe`. L'app la calcula amb l'hora del mòbil: es dona per fet que és a
   * `Europe/Madrid`.
   */
  desDe: number;
  finsA: number;
  /**
   * Temps màxim de desplaçament en cotxe, en minuts. Fins que hi hagi el servei de rutes de
   * Mobilicat, l'API el converteix en un radi aproximat.
   */
  tempsMaxim: number;
  /** Quants punts del rànquing es retornen com a màxim (l'API en dona 20 per defecte, fins a 100). */
  limit?: number;
};

/**
 * El que accepta `GET /api/v1/recomanacions`: una `ConsultaRecomanacions` on només l'origen és
 * obligatori («A prop meu», HU02, TG-133). L'API omple la resta: `objectiu` `cel_estrellat`
 * (l'índex v1 és el mateix per a tots), `tempsMaxim` 60 minuts, `data` la nit que toca (fins a
 * les 06:00, la que s'acaba; després, la que ve) i, sense `desDe` ni `finsA`, la nit sencera (de les
 * 12:00 a les 12:00 de l'endemà) des de l'hora en curs. `desDe` i `finsA` van junts.
 */
export type ParametresRecomanacions = Pick<ConsultaRecomanacions, 'origen'> &
  Partial<Omit<ConsultaRecomanacions, 'origen'>> & {
    /**
     * «On veure-ho» des de la fitxa d'un fenomen (HU11, TG-140): el `codi` de
     * `GET /api/v1/esdeveniments/{id}` (el mateix que `PlaNou.esdevenimentId`). La franja i la nit
     * surten de l'esdeveniment (`RecomanacionsResposta.esdeveniment`), així que no va amb `data`,
     * `desDe` ni `finsA`. Sense `tempsMaxim`, considera tots els punts publicats;
     * amb índex, combina qualitat i proximitat: dins del mateix nivell ras/jus/tap,
     * resta 1 punt per cada 30 km, fins a 10, només per ordenar.
     */
    esdevenimentId?: string;
    /**
     * «On veure-la» des de la fitxa d'una constel·lació (HU34, TG-212): el codi de la IAU (`Ori`,
     * `UMa`…). L'objectiu és `constellacions` i l'índex de cada hora es multiplica pel factor de
     * l'alçada de la constel·lació en aquell punt. No va amb `esdevenimentId`.
     */
    constellacio?: string;
  };

/**
 * Avisos de `RecomanacionsResposta`. Una unió de literals perquè l'app en pugui fer un `switch`
 * exhaustiu; se n'hi poden afegir de nous.
 *
 * - `sense_previsio`: cap punt del radi té índex a la finestra de l'esdeveniment (és més enllà de
 *   la previsió o el worker encara no l'ha calculat): els punts surten per distància.
 * - `constellacio_no_visible`: la constel·lació no arriba a 12° **de nit** en cap hora de la franja
 *   des de cap punt del radi (només és amunt de dia, o no surt prou a Catalunya): tots els índexs
 *   són 0.
 */
export type AvisRecomanacions = 'sense_previsio' | 'constellacio_no_visible';

/** L'esdeveniment d'una consulta amb `esdevenimentId`: el seu horari, en ISO 8601 UTC. */
export type EsdevenimentRecomanacions = {
  /** El `codi` de `GET /api/v1/esdeveniments/{id}`. */
  id: string;
  inici: string;
  /** `null` si el fenomen no té un màxim definit. */
  maxim: string | null;
  fi: string;
};

/** Un punt del rànquing de `GET /api/v1/recomanacions`. */
export type Recomanacio = PuntObservacio & {
  /** Distància en línia recta des de l'origen, en km (1 decimal). */
  distanciaKm: number;
  /** Temps aproximat en cotxe, en minuts, fins que hi hagi el servei de rutes de Mobilicat. */
  tempsEstimat: number;
  /** L'hora de la franja amb l'índex més alt (la primera si n'hi ha d'empatades). `null` sense índex. */
  millorHora: IndexHora | null;
  /** Mitjana de l'índex de les hores de la franja que tenen índex, arrodonida. `null` sense índex. */
  mitjana: number | null;
  /** Quantes hores de la franja tenen índex (la mitjana surt d'aquestes). 0 si no n'hi ha cap. */
  horesAmbIndex: number;
};

/** `GET /api/v1/recomanacions`: el rànquing de punts per a una consulta (HU01). */
export type RecomanacionsResposta = {
  /**
   * L'objectiu de l'índex amb què s'ha fet el rànquing (ADR-0041): el de la consulta, el de
   * l'esdeveniment (un eclipsi) o, si l'objectiu encara no en té de propi, `cel_estrellat`. És el
   * que la fitxa del punt ha de demanar (`GET /punts/{id}?objectiu=`) per ensenyar el mateix índex.
   */
  objectiu: ObjectiuObservacio;
  /** La nit que s'ha fet servir (`YYYY-MM-DD`): la de la consulta o, si no n'hi havia, la que toca. */
  data: string;
  /** Minuts màxims en cotxe; `null` si la cerca per esdeveniment no limita la distància. */
  tempsMaxim: number | null;
  /** Radi en línia recta, en km (1 decimal); `null` sense límit de distància. */
  radiKm: number | null;
  /**
   * Hores de la franja que entren al rànquing, `[desDe, finsA)` en ISO 8601 UTC. Si la franja ja
   * ha començat, `desDe` és l'hora en curs.
   */
  franja: { desDe: string; finsA: string };
  /** Punts candidats abans de `limit`: dins del radi o tot el catàleg si no hi ha límit. */
  total: number;
  /**
   * Els `limit` primers punts publicats dins del radi, de millor a pitjor: per `millorHora`,
   * després per `mitjana` i després per distància. Amb esdeveniment, primer el nivell
   * ras/jus/tap i la puntuació índex − min(10, km/30); després, distància, índex exacte
   * i mitjana. No es modifica l’índex real. Els que no tenen índex van al final per distància.
   */
  punts: Recomanacio[];
  /**
   * Només amb `esdevenimentId`: l'esdeveniment, el seu horari complet. `franja` (i `data`) són la
   * finestra que se n'ha tret: amb hores conegudes (eclipsis, conjuncions), `[inici, fi]`; amb
   * precisió de dia (pluges d'estels, fases), la nit del màxim o, si ja ha passat i encara dura, la
   * nit que toca.
   */
  esdeveniment?: EsdevenimentRecomanacions;
  /** Només amb `constellacio`: la constel·lació triada (codi i nom oficial de la IAU). */
  constellacio?: { codi: string; nomLlati: string };
  /** Només amb `esdevenimentId` o `constellacio`, i només si cal: vegeu `AvisRecomanacions`. */
  avis?: AvisRecomanacions;
};
