/** Un nivell acabat d'atorgar en desar una observació. */
export type TrofeuNou = { familiaCodi: string; nivell: number };

export type InsigniaNova = { codi: string; anyEdicio: number | null };
export type InsigniaDescoberta = {
  codi: string;
  nom: string;
  descripcio: string;
  icona: string;
  assolidaEl: string;
  edicions: number[];
};
export type InsigniesResposta = {
  total: number;
  descobertes: number;
  insignies: InsigniaDescoberta[];
};

/** Progrés actual i assoliments històrics d'una família privada. */
export type FamiliaTrofeu = {
  codi: string;
  nom: string;
  descripcio: string;
  icona: string;
  /** Ordinal màxim assolit, o 0 si encara no n'hi ha cap. */
  nivellAssolit: number;
  progres: number;
  /** Objectiu següent; en completar la família, el de l'últim nivell. */
  objectiu: number;
  /** Null quan ja s'ha assolit l'últim nivell, encara que el progrés hagi baixat. */
  nivellSeguent: number | null;
  nivells: { nivell: number; objectiu: number; assolit: boolean }[];
};
