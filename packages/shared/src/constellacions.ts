/**
 * Constel·lacions visibles una nit des d'un lloc (HU32, TG-209). Les calcula `@talaia/index` amb
 * Astronomy Engine a partir del centre de cada constel·lació (límits oficials de la IAU). El mite,
 * les curiositats i el nom en ca/es/en són del catàleg (TG-208), que s'hi uneix pel `codi`.
 * Tots els instants són ISO 8601 en UTC; angles en graus.
 */

/** Una constel·lació que s'aixeca prou durant la part fosca de la nit. */
export type ConstellacioVisible = {
  /** Abreviatura oficial de la IAU, de tres lletres (`Ori`, `UMa`, `Cas`…): la clau del catàleg. */
  codi: string;
  /** Nom oficial en llatí (`Orion`, `Ursa Major`…), mentre el catàleg no en doni el traduït. */
  nomLlati: string;
  /** Alçada més gran del centre de la constel·lació durant la foscor, en graus (0–90). */
  alcadaMaxima: number;
  /** Azimut del centre en aquell moment (0 = nord, 90 = est): cap on cal mirar. */
  azimut: number;
  /** Quan és més alta, dins de la foscor (al minut). */
  horaMaxima: string;
  /**
   * La franja contínua que conté `horaMaxima`: entre aquests dos instants el centre no baixa
   * d'`alcadaMinima`. És la que s'ha d'ensenyar com a «visible de… a…».
   */
  visibleDes: string;
  visibleFins: string;
  /**
   * Totes les franges contínues de la foscor en què el centre és prou alt, en ordre. N'hi ha més
   * d'una quan la constel·lació es pon i torna a sortir dins de la mateixa nit (la Lira o
   * l'Hèrcules a l'hivern: altes al vespre i a la matinada, sota l'horitzó a mitja nit).
   */
  franges: FranjaVisible[];
};

/** Un tram continu de la foscor en què el centre d'una constel·lació és prou alt. */
export type FranjaVisible = { des: string; fins: string };

/** Resposta de `GET /api/v1/constellacions/visibles`. */
export type ConstellacionsVisibles = {
  /** La nit (`YYYY-MM-DD`, el dia del vespre). */
  nit: string;
  /** On s'ha calculat: la ubicació consultada, arrodonida a 0,01° (~1 km). */
  lat: number;
  lon: number;
  /**
   * La part fosca de la nit en què es miren les constel·lacions: del final del crepuscle nàutic
   * (Sol a −12°, ja es veuen les estrelles principals) al començament del de l'endemà.
   */
  foscor: { inici: string; fi: string };
  /** Alçada mínima del centre, en graus, perquè una constel·lació compti com a visible. */
  alcadaMinima: number;
  /** Les visibles, de la més alta a la més baixa. */
  constellacions: ConstellacioVisible[];
};

export type ConstellacioResum = { codi: string; nom: string };

export type FontConstellacio = {
  titol: string;
  autoria: string;
  url: string;
  llicencia: string;
  urlLlicencia: string;
  canvis: string;
};

export type ConstellacioFitxa = ConstellacioResum & {
  descripcio: string | null;
  font: FontConstellacio | null;
};
