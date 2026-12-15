/**
 * Miradors personals (HU51, taula `miradors_personals`, TG-309): una ubicació qualsevol de
 * Catalunya que l'usuari desa amb un nom des del full de «Calcula l'índex aquí» (TG-311). És privat:
 * només el veu qui l'ha creat, no passa per moderació i no és un punt del catàleg (proposar-lo a la
 * comunitat és la HU28, `PuntProposatNou`).
 */

/** Com a molt 50 miradors per usuari: `POST /api/v1/perfil/miradors` respon 409 si en té més. */
export const MAX_MIRADORS_PERSONALS = 50;

/** Llargada màxima del nom d'un mirador, sense els espais dels extrems (el `check` de la taula). */
export const MAX_NOM_MIRADOR = 60;

/**
 * Un mirador personal de l'usuari autenticat (`GET /api/v1/perfil/miradors`). Dates en ISO 8601.
 *
 * No porta índex: el mirador no és un punt del catàleg i el worker no el calcula. L'app el demana a
 * `GET /api/v1/visibilitat?lat=…&lon=…` amb les coordenades del mirador.
 */
export type MiradorPersonal = {
  /** El que es passa a `PATCH` i `DELETE /api/v1/perfil/miradors/{id}`. No obre cap fitxa. */
  id: string;
  /** D'1 a `MAX_NOM_MIRADOR` caràcters; no n'hi ha dos d'iguals (sense mirar majúscules). */
  nom: string;
  /** Graus WGS84, dins de Catalunya. */
  lat: number;
  lon: number;
  /** Quan es va desar. */
  dataCreacio: string;
  /** L'últim canvi de nom (igual que `dataCreacio` si no se n'ha fet cap). */
  dataActualitzacio: string;
};

/**
 * Cos de `POST /api/v1/perfil/miradors`. No porta cap usuari: l'API el treu del JWT. Ha de ser dins
 * de Catalunya (límit de l'ICGC amb 1,5 km de marge, el mateix de `GET /api/v1/visibilitat`).
 */
export type MiradorPersonalNou = Pick<MiradorPersonal, 'nom' | 'lat' | 'lon'>;

/** Cos de `PATCH /api/v1/perfil/miradors/{id}`: només es pot canviar el nom (un mirador no es mou). */
export type MiradorPersonalCanvis = Pick<MiradorPersonal, 'nom'>;
