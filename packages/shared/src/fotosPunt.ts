import type { PujadaFoto } from './observacions';

/** Com a molt 5 fotos de cada usuari a cada punt (TG-216): `ordre` 0–4. */
export const MAX_FOTOS_PUNT = 5;

/** La galeria de la fitxa (TG-218) ensenya com a molt les 50 fotos aprovades més recents. */
export const MAX_FOTOS_GALERIA = 50;

/** Com a molt 20 fotos pendents de moderació per usuari, entre tots els punts. */
export const MAX_FOTOS_PENDENTS = 20;

/**
 * Tipus que accepta el bucket `fotos-punts`: els de les observacions sense HEIC, que la web de
 * moderació (Chrome, Firefox) no pot mostrar. L'app hi puja JPEG.
 */
export const TIPUS_FOTO_PUNT = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type TipusFotoPunt = (typeof TIPUS_FOTO_PUNT)[number];

/** Cos de `POST /api/v1/punts/{id}/fotos`: el tipus del fitxer, que en fixa l'extensió. */
export type FotoPuntNova = { tipus: TipusFotoPunt };

/**
 * Estat de moderació d'una foto d'un punt (taula `fotos_punt`): totes entren `PENDENT`, i només les
 * `APROVADA` surten a la galeria de la fitxa (TG-218). Les aprova o les rebutja un moderador (TG-220).
 */
export type EstatFotoPunt = 'PENDENT' | 'APROVADA' | 'REBUTJADA';

/**
 * Resposta de `POST /api/v1/punts/{id}/fotos` (HU30, TG-216): l'app hi puja el fitxer amb
 * `supabase.storage.from('fotos-punts').uploadToSignedUrl(path, token, fitxer)`. El `token` val
 * 2 h; passat aquest temps, una foto que no s'ha pujat s'esborra i deixa la posició lliure. El
 * `path` és `<punt>/<foto>.<ext>`, sense el perfil. La foto queda pendent de moderació.
 */
export type PujadaFotoPunt = PujadaFoto & { estat: EstatFotoPunt };

/**
 * Una foto aprovada de la galeria d'un punt (`GET /api/v1/punts/{id}/fotos`, HU31, TG-218). La `url`
 * és una URL signada del bucket privat `fotos-punts` que val 1 h. No porta qui l'ha pujada.
 */
export type FotoPunt = {
  id: string;
  url: string;
  /** ISO 8601: quan es va demanar la pujada. */
  dataCreacio: string;
};

/**
 * Una foto a la cua de moderació (`GET /api/v1/admin/moderacio/fotos`, HU40, TG-220): una foto
 * `PENDENT` que ja s'ha pujat. `url` és una URL signada d'1 h del bucket privat `fotos-punts`, o
 * `null` si Storage no l'ha pogut signar (la foto continua a la cua). `creador` és `null` si el perfil
 * ja no hi és, com a `PuntPendent`; avui no passa, perquè les fotos cauen amb el compte (TG-167).
 */
export type FotoPendent = {
  id: string;
  puntId: string;
  puntNom: string;
  url: string | null;
  creador: { id: string; nom: string | null } | null;
  /** ISO 8601: quan es va demanar la pujada. */
  dataCreacio: string;
};

/**
 * Cos de `PATCH /api/v1/admin/moderacio/fotos/{id}` (HU40, TG-220). `APROVADA` la publica a la
 * galeria del punt (200 amb `FotoModerada`). `REBUTJADA` esborra la fila i el fitxer (204): així no
 * ocupa cap de les 5 posicions de l'usuari al punt. L'API no escriu mai l'estat `REBUTJADA`.
 */
export type DecisioModeracioFoto = {
  estat: Extract<EstatFotoPunt, 'APROVADA' | 'REBUTJADA'>;
};

/** Resposta de `PATCH /api/v1/admin/moderacio/fotos/{id}` amb `APROVADA`. */
export type FotoModerada = {
  id: string;
  puntId: string;
  estat: Extract<EstatFotoPunt, 'APROVADA'>;
  dataCreacio: string;
};
