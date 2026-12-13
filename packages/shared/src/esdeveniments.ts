/** Categories del calendari publicades al servei acordat amb Aprop (P14, TG-109). */
export type TipusFenomen =
  'fase_llunar' | 'pluja_estels' | 'eclipsi_solar' | 'eclipsi_llunar' | 'conjuncio' | 'superlluna';

/** Punt recomanat amb els índexs disponibles, o punt general de reserva. */
export type UbicacioEsdeveniment = {
  nom: string;
  latitud: number;
  longitud: number;
};

/**
 * Ocurrència concreta d'un fenomen astronòmic (`GET /api/v1/esdeveniments`).
 * Contracte acordat amb Aprop a TG-109. Les dates són ISO 8601 en UTC.
 */
export type Esdeveniment = {
  id: string;
  tipus: TipusFenomen;
  nom: string;
  inici: string;
  fi: string;
  /** Moment de màxima visibilitat, si la font en publica un. */
  maxim: string | null;
  descripcio: string;
  ubicacio: UbicacioEsdeveniment;
  /** Origen de la dada (`IMO`, `NASA`, càlcul propi). */
  font: string;
};

export type EsdevenimentsResponse = {
  data: Esdeveniment[];
};

/** Els planetes que es veuen a ull nu (els de les conjuncions). */
export type PlanetaVisible = 'mercuri' | 'venus' | 'mart' | 'jupiter' | 'saturn';

/**
 * Què cal buscar al cel per veure l'esdeveniment (TG-247, «Apunta al cel»): la Lluna, un planeta
 * de la conjunció o el radiant d'una pluja d'estels (J2000, en graus).
 */
export type ObjectiuCel =
  | { tipus: 'lluna' }
  | { tipus: 'planeta'; planeta: PlanetaVisible }
  | { tipus: 'radiant'; ascensioRecta: number; declinacio: number };

export type PrecisioTemporal = 'dia' | 'hora' | 'minut' | 'segon';

/** Fitxa de l'ocurrència; els instants són UTC i la precisió evita mostrar hores fictícies. */
export type EsdevenimentDetall = Esdeveniment & {
  horari: {
    inici: string;
    maxim: string | null;
    fi: string;
    precisio: {
      inici: PrecisioTemporal;
      maxim: PrecisioTemporal | null;
      fi: PrecisioTemporal;
    };
  };
  explicacio: {
    fenomen: string;
    particularitat: string;
    observacioGeneral: string;
    observacioEsdeveniment: string;
  };
  /** `null` si no hi ha res a buscar al cel de nit (un eclipsi solar, una pluja sense radiant). */
  objectiuCel: ObjectiuCel | null;
};
