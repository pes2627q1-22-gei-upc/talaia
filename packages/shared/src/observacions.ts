/**
 * Tipus de fitxer que accepta el bucket privat `observacions` (ADR-0039): l'API valida la mateixa
 * llista i en treu l'extensió del fitxer.
 */
export const TIPUS_FOTO = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'] as const;
export type TipusFoto = (typeof TIPUS_FOTO)[number];

/** Com a molt 5 fotos per registre (HU21): `ordre` 0–4. */
export const MAX_FOTOS_REGISTRE = 5;

/**
 * Una foto d'un registre d'observació. El fitxer és en un bucket privat: `url` és una URL signada
 * que caduca al cap d'1 h, i `null` mentre l'app encara no l'ha pujat.
 */
export type FotoRegistre = {
  id: string;
  /** Posició dins del registre (0–4); la 0 és la miniatura de l'historial. */
  ordre: number;
  url: string | null;
  dataCreacio: string;
};

/**
 * Un registre d'observació de l'usuari autenticat (HU21, taula `registres_observacio`, TG-200):
 * un lloc (un punt del catàleg o un mirador personal, TG-321), una data i hora, una valoració
 * (1–5), notes i fins a 5 fotos privades. Només el veu qui l'ha creat. Dates en ISO 8601 (UTC).
 * Exactament un de `punt` i `mirador` no és `null`.
 */
export type RegistreObservacio = {
  id: string;
  /** El punt, amb el nom en l'idioma de l'usuari (`Accept-Language`); `null` si és d'un mirador. */
  punt: {
    id: string;
    nom: string;
    municipi: string;
    /** `false` si el punt s'ha retirat després de registrar l'observació. */
    publicat: boolean;
  } | null;
  /** El mirador personal (`GET /perfil/miradors`); `null` si és d'un punt. */
  mirador: {
    id: string;
    nom: string;
    /** `true` si l'usuari l'ha esborrat després: ja no és a la llista ni al mapa. */
    esborrat: boolean;
  } | null;
  /** L'`id` de `GET /api/v1/esdeveniments/{id}`; `null` si no va lligat a cap fenomen. */
  esdevenimentId: string | null;
  dataHora: string;
  /** La nit de `dataHora` (`YYYY-MM-DD`, de les 12:00 locals al migdia de l'endemà). */
  nit: string;
  /** De 1 a 5. */
  valoracio: number;
  notes: string | null;
  /** Les fotos pujades i les pendents de pujar, per `ordre`. */
  fotos: FotoRegistre[];
  dataCreacio: string;
  dataActualitzacio: string;
};

/**
 * Una fila de `GET /api/v1/observacions` (l'historial, TG-203): el registre sense les fotos, amb
 * la miniatura (URL signada d'1 h de la primera foto pujada) i quantes n'hi ha de pujades.
 */
export type ResumRegistreObservacio = Omit<RegistreObservacio, 'fotos'> & {
  miniatura: string | null;
  nombreFotos: number;
};

/** Una foto que l'app vol pujar: el tipus del fitxer, que en fixa l'extensió. */
export type FotoNova = { tipus: TipusFoto };

/**
 * Cos de `POST /api/v1/observacions`. No porta cap usuari: l'API el treu del JWT. Porta exactament
 * un de `puntId` i `miradorId`.
 */
export type RegistreObservacioNou = {
  /** Un punt publicat (`PuntObservacio.id`). */
  puntId?: string;
  /** Un mirador personal de l'usuari que no s'ha esborrat (`MiradorPersonal.id`, TG-321). */
  miradorId?: string;
  /** ISO 8601 amb zona; com a molt 1 h en el futur. */
  dataHora: string;
  /** De 1 a 5. */
  valoracio: number;
  /** Valoració del lloc, de 1 a 5 (HU53). Opcional i només amb `puntId`. */
  valoracioLloc?: number;
  notes?: string | null;
  esdevenimentId?: string | null;
  /** Les fotos que l'app pujarà, de 0 a 5. */
  fotos?: FotoNova[];
};

/**
 * Una pujada pendent: l'app hi puja el fitxer amb
 * `supabase.storage.from('observacions').uploadToSignedUrl(path, token, fitxer)`. El `token` val
 * 2 h; passat aquest temps, una foto que no s'ha pujat s'esborra i deixa la posició lliure.
 */
export type PujadaFoto = {
  fotoId: string;
  ordre: number;
  /** `<perfil>/<registre>/<foto>.<ext>` dins del bucket `observacions`. */
  path: string;
  token: string;
};

/** Resposta de `POST /api/v1/observacions`: el registre i una pujada per foto demanada. */
export type RegistreObservacioCreat = RegistreObservacio & {
  pujades: PujadaFoto[];
  trofeusNous: import('./trofeus').TrofeuNou[];
  insigniesNoves: import('./trofeus').InsigniaNova[];
};

/**
 * Cos de `PATCH /api/v1/observacions/{id}` (HU23, TG-204): només els camps que canvien, almenys un.
 * El lloc no es pot canviar (ni `puntId` ni `miradorId`). `notes: null` i `esdevenimentId: null`
 * els treuen. Les fotos s'afegeixen amb `POST …/fotos` i es treuen amb `DELETE …/fotos/{fotoId}`.
 */
export type RegistreObservacioCanvis = {
  /** ISO 8601 amb zona; com a molt 1 h en el futur. */
  dataHora?: string;
  /** De 1 a 5. */
  valoracio?: number;
  notes?: string | null;
  esdevenimentId?: string | null;
};
