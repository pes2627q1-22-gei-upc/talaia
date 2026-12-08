import { randomUUID } from 'node:crypto';

import {
  MAX_FOTOS_GALERIA,
  MAX_FOTOS_PENDENTS,
  MAX_FOTOS_PUNT,
  type FotoPunt,
  type FotoPuntNova,
  type PujadaFotoPunt,
} from '@talaia/shared';

import { ApiError } from '../middleware/errors';
import { EXTENSIO } from '../observacions/observacionsService';
import { UPLOAD_URL_MS, type StorageGateway } from '../observacions/storageGateway';
import type { FotosPuntRepository } from './fotosPuntRepository';

/**
 * Les fotos que l'usuari puja a un punt (HU30, TG-216). El perfil surt sempre del JWT. Els errors
 * de Storage són 503 `storage_unavailable`.
 */
export type FotosPuntService = {
  /**
   * 404 `punt_not_found` si el punt no és publicat; 409 `photo_limit_reached` o
   * `pending_photo_limit_reached`.
   */
  addFoto(perfilId: string, puntId: string, foto: FotoPuntNova): Promise<PujadaFotoPunt>;
  /**
   * La galeria (HU31, TG-218): les `MAX_FOTOS_GALERIA` fotos aprovades més noves amb una URL
   * signada d'1 h. 404 `punt_not_found` si el punt no és publicat. Si Storage falla, 503: sense
   * URL, la galeria no té res a ensenyar.
   */
  listAprovades(puntId: string): Promise<FotoPunt[]>;
};

export function createFotosPuntService(
  repository: FotosPuntRepository,
  storage: StorageGateway,
  { now = () => new Date(), newId = randomUUID }: { now?: () => Date; newId?: () => string } = {},
): FotosPuntService {
  return {
    async addFoto(perfilId, puntId, foto) {
      const fotoId = newId();
      // `<punt>/<foto>.<ext>`, sense el perfil: el camí surt a les URL de la galeria (TG-218).
      const path = `${puntId}/${fotoId}.${EXTENSIO[foto.tipus]}`;
      // Primer la pujada, com a les observacions: si Storage falla, cap posició no queda ocupada.
      const [pujada] = await storage.signedUploadUrls([path]);
      const result = await repository.addFoto(
        perfilId,
        puntId,
        { id: fotoId, path },
        new Date(+now() - UPLOAD_URL_MS),
      );
      if (!result.ok) {
        if (result.reason === 'punt_not_found') {
          throw new ApiError(404, 'punt_not_found', `No hi ha cap punt publicat amb id ${puntId}`);
        }
        if (result.reason === 'pending_limit') {
          throw new ApiError(
            409,
            'pending_photo_limit_reached',
            `Ja tens ${MAX_FOTOS_PENDENTS} fotos pendents de moderació`,
          );
        }
        throw new ApiError(
          409,
          'photo_limit_reached',
          `Ja tens ${MAX_FOTOS_PUNT} fotos en aquest punt`,
        );
      }
      return { fotoId, ordre: result.foto.ordre, path, token: pujada!.token, estat: 'PENDENT' };
    },

    async listAprovades(puntId) {
      const fotos = await repository.listAprovades(puntId, MAX_FOTOS_GALERIA);
      if (!fotos) {
        throw new ApiError(404, 'punt_not_found', `No hi ha cap punt publicat amb id ${puntId}`);
      }
      const urls = await storage.signedUrls(fotos.map((f) => f.path));
      // Una foto que Storage no troba (esborrada a mà) no surt.
      return fotos.flatMap((f) => {
        const url = urls.get(f.path);
        return url ? [{ id: f.id, url, dataCreacio: f.dataCreacio.toISOString() }] : [];
      });
    },
  };
}
