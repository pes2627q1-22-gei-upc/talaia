import {
  MAX_MIRADORS_PERSONALS,
  type MiradorPersonal,
  type MiradorPersonalCanvis,
  type MiradorPersonalNou,
} from '@talaia/shared';

import { ApiError } from '../middleware/errors';
import { MATEIX_LLOC_M } from '../punts/puntsAdminRepository';
import { isInCatalonia } from '../visibilitat/catalunya';
import type { MiradorsRepository } from './miradorsRepository';

/**
 * Els miradors personals del perfil `perfilId` (HU51, TG-309). El perfil surt sempre del JWT: la
 * ruta el pren de `requireUser`, mai de la petició.
 */
export type MiradorsService = {
  /** Els miradors del perfil, els més nous primer. */
  list(perfilId: string): Promise<MiradorPersonal[]>;
  /**
   * Desa el mirador. 422 `fora_de_catalunya` si és fora del contorn de l'ICGC; 409
   * `viewpoint_limit_reached`, `viewpoint_name_taken` o `viewpoint_already_exists`.
   */
  create(perfilId: string, nou: MiradorPersonalNou): Promise<MiradorPersonal>;
  /** Canvia el nom. 404 `viewpoint_not_found` si no és del perfil; 409 `viewpoint_name_taken`. */
  rename(perfilId: string, id: string, canvis: MiradorPersonalCanvis): Promise<MiradorPersonal>;
  /** Esborra el mirador. 404 `viewpoint_not_found` si no és del perfil (o ja s'ha esborrat). */
  remove(perfilId: string, id: string): Promise<void>;
};

/** Un error de la base de dades arriba al client com a 503, i el detall queda al log. */
async function fromDatabase<T>(context: string, query: () => Promise<T>): Promise<T> {
  try {
    return await query();
  } catch (err) {
    console.error(`[miradors] ${context}`, err);
    throw new ApiError(503, 'database_unavailable', 'Ara mateix no es poden llegir els miradors');
  }
}

const viewpointNotFound = () =>
  new ApiError(404, 'viewpoint_not_found', 'No tens cap mirador amb aquest id');

const viewpointNameTaken = () =>
  new ApiError(409, 'viewpoint_name_taken', 'Ja tens un mirador amb aquest nom');

export function createMiradorsService(repository: MiradorsRepository): MiradorsService {
  return {
    list(perfilId) {
      return fromDatabase("no s'han pogut llegir els miradors", () => repository.list(perfilId));
    },

    async create(perfilId, nou) {
      // El rang de `lat` i `lon` ja l'ha mirat zod (400): aquí queda el contorn, el mateix de
      // `GET /visibilitat`, que és on l'app calcula l'índex del mirador.
      if (!isInCatalonia(nou.lat, nou.lon)) {
        throw new ApiError(
          422,
          'fora_de_catalunya',
          'Aquesta ubicació és fora de Catalunya: només es poden desar miradors dins de Catalunya',
        );
      }
      const result = await fromDatabase("no s'ha pogut desar el mirador", () =>
        repository.create(perfilId, nou),
      );
      if (result.ok) return result.mirador;
      if (result.reason === 'limit') {
        throw new ApiError(
          409,
          'viewpoint_limit_reached',
          `Ja tens ${MAX_MIRADORS_PERSONALS} miradors: n'has d'esborrar algun per desar-ne un de nou`,
        );
      }
      if (result.reason === 'name_taken') throw viewpointNameTaken();
      throw new ApiError(
        409,
        'viewpoint_already_exists',
        `Ja tens un mirador desat a ${MATEIX_LLOC_M} m o menys d'aquí`,
      );
    },

    async rename(perfilId, id, { nom }) {
      const result = await fromDatabase(`no s'ha pogut reanomenar el mirador ${id}`, () =>
        repository.rename(perfilId, id, nom),
      );
      if (result.ok) return result.mirador;
      throw result.reason === 'not_found' ? viewpointNotFound() : viewpointNameTaken();
    },

    async remove(perfilId, id) {
      const esborrat = await fromDatabase(`no s'ha pogut esborrar el mirador ${id}`, () =>
        repository.remove(perfilId, id),
      );
      if (!esborrat) throw viewpointNotFound();
    },
  };
}
