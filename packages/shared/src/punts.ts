import type { IndexHora, IndexVisibilitat } from './indexVisibilitat';

/** L'índex de l'hora en curs al mapa. */
export type IndexMapa = IndexVisibilitat & {
  /**
   * És de dia: el factor `sol` de la fila del **cel estrellat** d'aquella hora és 0 (Sol sobre
   * l'horitzó o en el crepuscle civil), sigui quin sigui l'objectiu (ADR-0041). És un fet, no diu
   * si s'ha de pintar en gris: amb `posta_sol`, a l'hora de la posta, `deDia` és `true` i `actiu`
   * també.
   */
  deDia: boolean;
  /**
   * El fenomen passa a aquella hora: la condició (C) de l'objectiu és més gran que 0 (ADR-0041).
   * `false`: no hi ha res a veure, faci el temps que faci (la posta de nit, la pluja d'estels quan
   * no n'hi ha cap, el cel estrellat de dia). El mapa ho pinta com a «res a veure», no com a cel
   * tapat.
   */
  actiu: boolean;
};

/**
 * Les condicions d'un punt a l'hora en curs (`GET /punts` sense `objectiu`, TG-273, ADR-0041): els
 * factors de 0 a 1 de la fila `cel_estrellat`, sense la puntuació, que de dia confon. 1 és el
 * millor en tots: `nuvols` 1 = cel ras, `lluna` 1 = sense Lluna, `foscor` 1 = cel fosc.
 */
export type CondicionsPunt = {
  nuvols: number;
  lluna: number;
  foscor: number;
  /** 1 fins al 85 % d'humitat relativa i 0,7 al 100 % (v2, ADR-0038). `null` a les files de la v1. */
  humitat: number | null;
  /** És de dia: factor `sol` 0 (Sol sobre l'horitzó o en el crepuscle civil). */
  deDia: boolean;
  /**
   * El punt no té SQM del mapa de contaminació lumínica i `foscor` és l'estimada (ADR-0020,
   * ADR-0031): no s'ha de presentar com si fos mesurada.
   */
  foscorEstimada: boolean;
  /**
   * La humitat s'ha corregit amb el biaix de l'estació de la XEMA més propera (ADR-0025,
   * ADR-0038): cal citar el Servei Meteorològic de Catalunya.
   */
  humitatCorregida: boolean;
};

/**
 * Punt d'observació del catàleg.
 * Mínim provisional: la resta de metadades (accés, foscor, horitzó…) depenen de P13 (TG-87)
 * i del model de dades de TG-86.
 */
export type PuntObservacio = {
  id: string;
  nom: string;
  municipi: string;
  /** Graus WGS84. */
  lat: number;
  lon: number;
};

/** Propietats de cada punt al GeoJSON del mapa: només el que cal per dibuixar-lo i cercar-lo. */
export type PuntMapaPropietats = Pick<PuntObservacio, 'id' | 'nom' | 'municipi'> & {
  /**
   * Índex de l'hora en curs, de l'última execució del worker (TG-99): el de l'`objectiu` de la
   * petició o, sense, el del cel estrellat (transició fins a la TG-274: aleshores, sense objectiu,
   * desapareix). `null` = encara no s'ha calculat. L'app pinta el marcador en gris.
   */
  index: IndexMapa | null;
  /**
   * Només sense `objectiu` (TG-273): les condicions de l'hora en curs, o `null` si encara no s'han
   * calculat.
   */
  condicions?: CondicionsPunt | null;
};

export type PuntMapaFeature = {
  type: 'Feature';
  /** GeoJSON posa la longitud primer: `[lon, lat]`. */
  geometry: { type: 'Point'; coordinates: [lon: number, lat: number] };
  properties: PuntMapaPropietats;
};

/** `GET /api/v1/punts`: tots els punts del catàleg en un sol document (ADR-0012). */
export type PuntsMapaGeoJson = {
  type: 'FeatureCollection';
  features: PuntMapaFeature[];
};

/** Direccions de l'horitzó (`punts_observacio.horitzo_obert`). */
export type DireccioHoritzo = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';

/** `GET /api/v1/punts/{id}`: la fitxa d'un punt publicat (HU07). */
export type PuntFitxa = PuntObservacio & {
  descripcio: string;
  /** Metres sobre el nivell del mar. */
  altitud: number | null;
  /** Direccions amb l'horitzó obert (aproximat, ADR-0017). `null` si no és clar. */
  horitzoObert: DireccioHoritzo[] | null;
  accessibilitat: string | null;
  /**
   * Foscor del cel: brillantor en mag/arcsec² (SQM, ADR-0020). Com més alta, més fosc.
   * `null` si encara no s'ha calculat per a aquest punt.
   */
  sqm: number | null;
  index: {
    /** L'índex de l'hora en curs (UTC). `null` si el worker encara no l'ha calculat. */
    actual: IndexHora | null;
    /** Les hores següents, en ordre. Buida si no n'hi ha cap de calculada. */
    properesHores: IndexHora[];
  };
  /**
   * Puntuació del lloc (HU53): mitjana (1–5) i nombre de les `valoracioLloc` de les observacions.
   * `null` si encara no n'hi ha cap.
   */
  valoracio: { mitjana: number; total: number } | null;
};

/**
 * `GET /api/v1/punts/{id}/index`: l'índex d'un punt una nit, hora a hora i amb els factors que
 * l'expliquen (HU04, TG-104). És el que llegeix el component de desglossament (TG-105).
 */
export type DesglossamentIndex = {
  punt: Pick<PuntObservacio, 'id' | 'nom' | 'municipi'>;
  /** La nit (`YYYY-MM-DD`): el dia del vespre, com a `ConsultaRecomanacions.data`. */
  nit: string;
  /**
   * De les 12:00 locals de `nit` a les 12:00 de l'endemà (hora de Catalunya), en ordre. Només les
   * hores que el worker ha calculat: buit si encara no n'hi ha cap. Les de dia porten
   * `factors.sol = 0`, perquè es vegi a partir de quina hora comença a comptar la nit.
   */
  hores: IndexHora[];
};

/** Estat d'un punt al catàleg (`punts_observacio.estat`). Només els `PUBLICAT` surten a l'app. */
export type EstatPunt = 'PENDENT' | 'PUBLICAT' | 'REBUTJAT' | 'DESACTIVAT';

/**
 * Els estats que posa la web d'administració (HU39): `PUBLICAT` o `DESACTIVAT` (retirat). Un punt
 * no s'esborra mai. `PENDENT` i `REBUTJAT` són de la moderació dels punts proposats (HU28, HU40).
 */
export type EstatPuntAdmin = Extract<EstatPunt, 'PUBLICAT' | 'DESACTIVAT'>;

/** `OFICIAL`: el catàleg de l'equip i els punts creats des de l'administració. `COMUNITAT`: HU28. */
export type OrigenPunt = 'OFICIAL' | 'COMUNITAT';

/**
 * Un punt tal com el veu la web d'administració (`/api/v1/admin/punts`, HU39): les metadades de la
 * fitxa sense l'índex, en qualsevol estat. Dates en ISO 8601.
 */
export type PuntAdmin = Omit<PuntFitxa, 'index' | 'valoracio'> & {
  /** Únic i estable (`kebab-case`). No es pot canviar. */
  slug: string;
  estat: EstatPunt;
  origen: OrigenPunt;
  dataCreacio: string;
  dataActualitzacio: string;
};

/**
 * Un punt proposat per la comunitat a la cua de moderació (`GET /api/v1/admin/moderacio/punts`,
 * HU40): un `PuntAdmin` `COMUNITAT` i `PENDENT` amb qui l'ha proposat. `creador` és `null` si
 * aquella persona ha eliminat el compte (TG-167); `nom`, `null` si el perfil no en té.
 */
export type PuntPendent = PuntAdmin & {
  creador: { id: string; nom: string | null } | null;
};

/**
 * Cos de `PATCH /api/v1/admin/moderacio/punts/{id}` (HU40): `PUBLICAT` aprova el punt proposat,
 * que surt a l'app a la petició següent; `REBUTJAT` el descarta sense esborrar-lo.
 */
export type DecisioModeracioPunt = {
  estat: Extract<EstatPunt, 'PUBLICAT' | 'REBUTJAT'>;
};

/**
 * Cos de `POST /api/v1/admin/punts`: un punt `OFICIAL` nou. Els camps opcionals que falten queden a
 * `null`; sense `sqm`, el punt té la foscor estimada (ADR-0020).
 */
export type PuntAdminNou = {
  slug: string;
  nom: string;
  municipi: string;
  descripcio: string;
  /** Graus WGS84, dins de Catalunya. */
  lat: number;
  lon: number;
  /** Metres sobre el nivell del mar. */
  altitud?: number | null;
  horitzoObert?: DireccioHoritzo[] | null;
  accessibilitat?: string | null;
  /** Foscor del cel en mag/arcsec² (10–23), com al mapa de la Generalitat. */
  sqm?: number | null;
  /** Per defecte, `PUBLICAT`. */
  estat?: EstatPuntAdmin;
};

/**
 * Cos de `PATCH /api/v1/admin/punts/{id}`: els camps que canvien (com a mínim un), sense `slug`.
 * `lat` i `lon` van junts. Per retirar un punt, `{ "estat": "DESACTIVAT" }`; per tornar-lo a
 * publicar, `{ "estat": "PUBLICAT" }`. L'estat d'un punt `PENDENT` o `REBUTJAT` no es canvia des
 * d'aquí (409 `moderation_required`). Si el punt es mou més de 10 m, l'`sqm` que tenia no es
 * conserva, encara que es torni a enviar igual.
 */
export type PuntAdminCanvis = Partial<Omit<PuntAdminNou, 'slug'>>;

/**
 * Cos de `POST /api/v1/punts` (HU28, TG-214): un punt proposat per un usuari. Queda `PENDENT`
 * fins que un moderador el revisa i no surt a l'app fins aleshores. El creador surt del JWT.
 */
export type PuntProposatNou = {
  nom: string;
  municipi: string;
  descripcio: string;
  /** Graus WGS84, dins de Catalunya (límit de l'ICGC amb 1,5 km de marge). */
  lat: number;
  lon: number;
};

/** Resposta de `POST /api/v1/punts`: la proposta creada. Dates en ISO 8601. */
export type PuntProposat = PuntProposatNou & {
  id: string;
  estat: Extract<EstatPunt, 'PENDENT'>;
  dataCreacio: string;
};
