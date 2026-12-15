import type { PuntProposat, PuntProposatNou } from '@talaia/shared';

import { ApiError } from '../middleware/errors';
import { isInCatalonia } from '../visibilitat/catalunya';
import { MAX_PROPOSTES_PENDENTS, type PropostesRepository } from './propostesRepository';
import { MATEIX_LLOC_M } from './puntsAdminRepository';

/** Propostes de punts de la comunitat (HU28, TG-214). El perfil surt sempre del JWT. */
export type PropostesService = {
  /**
   * Crea la proposta `PENDENT`. 422 `fora_de_catalunya` si és fora del contorn de l'ICGC; 409
   * `proposal_limit_reached` o `proposal_already_exists`. No toca el document del mapa: un punt
   * pendent no hi surt.
   */
  create(perfilId: string, nou: PuntProposatNou): Promise<PuntProposat>;
};

export function createPropostesService(repository: PropostesRepository): PropostesService {
  return {
    async create(perfilId, nou) {
      // La caixa ja l'ha mirat zod (400): aquí queda el que hi cap sense ser Catalunya.
      if (!isInCatalonia(nou.lat, nou.lon)) {
        throw new ApiError(
          422,
          'fora_de_catalunya',
          'Aquesta ubicació és fora de Catalunya: només es poden proposar punts dins de Catalunya',
        );
      }
      // Un error inesperat de la base de dades arriba al middleware d'errors (500).
      const result = await repository.create(perfilId, nou);
      if (result.ok) return result.punt;
      if (result.reason === 'limit') {
        throw new ApiError(
          409,
          'proposal_limit_reached',
          `Com a molt pots tenir ${MAX_PROPOSTES_PENDENTS} propostes pendents de revisió`,
        );
      }
      throw new ApiError(
        409,
        'proposal_already_exists',
        `Ja tens una proposta pendent amb aquest nom o a ${MATEIX_LLOC_M} m o menys`,
      );
    },
  };
}
