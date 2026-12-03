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

/**
 * El codi d'invitació d'un pla: 8 lletres o xifres sense les que es confonen (0/O, 1/I/L). Resposta
 * de `POST /api/v1/plans/{id}/codi` (només el creador) i cos de `POST /api/v1/plans/unir-se`, que
 * l'accepta amb espais als extrems i en minúscules.
 */
export type CodiPla = { codi: string };

/**
 * Resposta de `POST /api/v1/plans/unir-se`: el pla que s'ha d'obrir (`GET /plans/{id}`) i el rol que
 * hi té el perfil. El creador que hi entra amb el seu codi continua sent el creador.
 */
export type UnioPla = { plaId: string; rol: RolAlPla };

/** Una persona del pla (`GET /api/v1/plans/{id}/participants`): el creador primer i després qui s'hi ha unit. */
export type ParticipantPla = {
  perfilId: string;
  nom: string | null;
  avatarUrl: string | null;
  rol: RolAlPla;
  /** Quan s'hi va unir; per al creador, quan va crear el pla. */
  dataUnio: string;
};

/** Un missatge del xat d'un pla (`GET` i `POST /api/v1/plans/{id}/missatges`). */
export type MissatgePla = {
  id: string;
  /** `perfilId` és el `Perfil.id` de qui l'ha escrit: l'app hi reconeix els seus. */
  autor: { perfilId: string; nom: string | null };
  text: string;
  /** El cursor de les consultes periòdiques (ADR-0044). */
  dataCreacio: string;
};

/** Cos de `POST /api/v1/plans/{id}/missatges`: d'1 a 1.000 caràcters, no només espais. */
export type MissatgePlaNou = { text: string };
