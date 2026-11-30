import type { PujadaFoto } from './observacions';

/** Com a molt 5 fotos de cada usuari a cada punt (TG-216): `ordre` 0–4. */
export const MAX_FOTOS_PUNT = 5;

/**
 * Estat de moderació d'una foto d'un punt (taula `fotos_punt`): totes entren `PENDENT`, i només les
 * `APROVADA` surten a la galeria de la fitxa (TG-218). Les aprova o les rebutja un moderador (TG-220).
 */
export type EstatFotoPunt = 'PENDENT' | 'APROVADA' | 'REBUTJADA';

/**
 * Resposta de `POST /api/v1/punts/{id}/fotos` (HU30, TG-216): l'app hi puja el fitxer amb
 * `supabase.storage.from('fotos-punts').uploadToSignedUrl(path, token, fitxer)`. El `token` val
 * 2 h; passat aquest temps, una foto que no s'ha pujat s'esborra i deixa la posició lliure. El
 * `path` és `<perfil>/<punt>/<foto>.<ext>`. La foto queda pendent de moderació.
 */
export type PujadaFotoPunt = PujadaFoto & { estat: EstatFotoPunt };
