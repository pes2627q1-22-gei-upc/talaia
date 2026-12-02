import type { DecisioModeracioPunt, PuntAdmin, PuntPendent } from '@talaia/shared';

import { ApiError } from '../middleware/errors';
import type { PuntsService } from '../punts/puntsService';
import type { ModeracioRepository } from './moderacioRepository';

/** Moderació del contingut aportat pels usuaris des de la web d'administració (HU40, TG-220). */
export type ModeracioService = {
  /** La cua: els punts proposats pendents, del més antic al més nou. */
  listPuntsPendents(): Promise<PuntPendent[]>;
  /**
   * Aprova (`PUBLICAT`) o rebutja (`REBUTJAT`) un punt proposat. 404 `punt_not_found`; 409
   * `already_moderated` si el punt no és una proposta pendent (ja moderada, o `OFICIAL`).
   */
  moderaPunt(id: string, decisio: DecisioModeracioPunt): Promise<PuntAdmin>;
};

export type ModeracioServiceDeps = {
  /**
   * El document del mapa en memòria (ADR-0012): es descarta quan s'aprova un punt, perquè surti a
   * `/punts` a la petició següent.
   */
  mapa: Pick<PuntsService, 'invalidateMapDocument'>;
};

/** Un error de la base de dades arriba al client com a 503, i el detall queda al log. */
async function fromDatabase<T>(context: string, query: () => Promise<T>): Promise<T> {
  try {
    return await query();
  } catch (err) {
    console.error(`[admin/moderacio] ${context}`, err);
    throw new ApiError(503, 'database_unavailable', 'Ara mateix no es pot accedir a la moderació');
  }
}

export function createModeracioService(
  repository: ModeracioRepository,
  { mapa }: ModeracioServiceDeps,
): ModeracioService {
  return {
    listPuntsPendents() {
      return fromDatabase("no s'ha pogut llegir la cua de punts", () =>
        repository.listPuntsPendents(),
      );
    },

    async moderaPunt(id, { estat }) {
      const punt = await fromDatabase(`no s'ha pogut moderar el punt ${id}`, () =>
        repository.moderaPunt(id, estat),
      );
      if (punt) {
        // Un punt rebutjat no ha sortit mai a l'app: no cal descartar res.
        if (estat === 'PUBLICAT') mapa.invalidateMapDocument();
        return punt;
      }
      // L'`update` no ha canviat res: o no existeix, o ja no és una proposta pendent.
      const actual = await fromDatabase(`no s'ha pogut llegir el punt ${id}`, () =>
        repository.estatPunt(id),
      );
      if (!actual) throw new ApiError(404, 'punt_not_found', `No hi ha cap punt amb id ${id}`);
      throw new ApiError(
        409,
        'already_moderated',
        actual.origen === 'OFICIAL'
          ? 'El punt és oficial: no és una proposta per moderar'
          : `El punt ja està moderat (${actual.estat})`,
      );
    },
  };
}
