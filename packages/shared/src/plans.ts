/**
 * Un pla d'observació de l'usuari autenticat (HU12, taula `plans`, TG-156): un punt, opcionalment
 * un esdeveniment del calendari, i una data i hora. Només el veu qui l'ha creat. Dates en ISO 8601
 * (UTC).
 */
export type Pla = {
  id: string;
  /** El punt del pla, amb el nom en l'idioma de l'usuari (`Accept-Language`). */
  punt: {
    id: string;
    nom: string;
    municipi: string;
    /**
     * `false` si el punt s'ha retirat després de crear el pla: el pla es conserva, però la fitxa
     * (`GET /api/v1/punts/{id}`) ja no hi és.
     */
    publicat: boolean;
  };
  /** L'`id` de `GET /api/v1/esdeveniments/{id}`; `null` si el pla no va lligat a cap fenomen. */
  esdevenimentId: string | null;
  /** Nom localitzat i disponibilitat de l'ocurrència vinculada, també si s'ha retirat. */
  esdeveniment?: { nom: string; publicat: boolean } | null;
  dataHoraInici: string;
  /** Final de la franja (TG-240); `null` si no se n'ha triat. */
  dataHoraFi: string | null;
  /** Id de l'esdeveniment al calendari del mòbil (TG-158); `null` si no s'hi ha afegit. */
  calendariEventId: string | null;
  notes: string | null;
  dataCreacio: string;
  dataActualitzacio: string;
};

/** Cos de `POST /api/v1/plans`. No porta cap usuari: l'API el treu del JWT. */
export type PlaNou = {
  /** Un punt publicat (`PuntObservacio.id`). */
  puntId: string;
  esdevenimentId?: string | null;
  /** ISO 8601 amb zona (`Z` o `+01:00`). */
  dataHoraInici: string;
  /** Posterior a `dataHoraInici`. */
  dataHoraFi?: string | null;
  calendariEventId?: string | null;
  notes?: string | null;
};

/**
 * Cos de `PATCH /api/v1/plans/{id}` (HU14, TG-161): només els camps que canvien, i almenys un.
 * `null` treu el fenomen, el final o les notes. El vincle al calendari no hi és: va per
 * `PUT /plans/{id}/calendari`.
 */
export type PlaCanvis = {
  /** Un punt publicat. */
  puntId?: string;
  esdevenimentId?: string | null;
  /** ISO 8601 amb zona. Si canvia, no pot ser una hora que ja ha passat. */
  dataHoraInici?: string;
  /** Posterior a l'inici del pla resultant. */
  dataHoraFi?: string | null;
  notes?: string | null;
};

/** `?quan=` de `GET /api/v1/plans` (TG-160). */
export type QuanPlans = 'futurs' | 'passats';

/** Vincle amb l’esdeveniment creat al calendari del mòbil (PUT /plans/{id}/calendari, TG-158). */
export type CalendariPla = { calendariEventId: string };

/**
 * Què és el perfil del JWT per a un pla compartit (HU50, ADR-0044): qui l'ha creat o qui s'hi ha
 * unit amb el codi. Per a qualsevol altre, el pla no existeix (404).
 */
export type RolAlPla = 'creador' | 'participant';

/**
 * `GET /api/v1/plans/{id}`: el pla amb el rol de qui el demana (TG-302). Un participant només el pot
 * llegir, i hi rep `calendariEventId: null`: el del creador només val al seu mòbil.
 */
export type PlaAmbRol = Pla & { rol: RolAlPla };
