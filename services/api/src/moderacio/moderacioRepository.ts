import type { createDb } from '@talaia/db';
import type { DecisioModeracioPunt, PuntAdmin, PuntPendent } from '@talaia/shared';

import { columnes, toPuntAdmin } from '../punts/puntsAdminRepository';

type Db = ReturnType<typeof createDb>;

/** Moderació del contingut de la comunitat (HU40, TG-220). Les consultes només s'escriuen aquí (ADR-0013). */
export type ModeracioRepository = {
  /** Els punts `COMUNITAT` en estat `PENDENT`, del més antic al més nou, amb el creador. */
  listPuntsPendents(): Promise<PuntPendent[]>;
  /**
   * Canvia l'estat del punt si encara és una proposta pendent (`COMUNITAT` i `PENDENT`), en un sol
   * `update` atòmic: dos moderadors alhora no poden decidir tots dos. `undefined` si no ha canviat
   * cap fila (no existeix o ja no és pendent).
   */
  moderaPunt(id: string, estat: DecisioModeracioPunt['estat']): Promise<PuntAdmin | undefined>;
  /** L'estat d'un punt, per distingir el 404 del 409 quan `moderaPunt` no canvia res. */
  estatPunt(id: string): Promise<Pick<PuntAdmin, 'estat' | 'origen'> | undefined>;
};

export function createModeracioRepository(db: Db): ModeracioRepository {
  return {
    async listPuntsPendents() {
      const files = await db
        .selectFrom('puntsObservacio')
        .select((eb) => [
          ...columnes(eb),
          // `null` si el creador ha eliminat el compte (`on delete set null`, TG-167).
          'creadorId',
          // Una subconsulta i no un `join`: `perfils` també té `id`, `nom` i les dates.
          eb
            .selectFrom('perfils')
            .select('perfils.nom')
            .whereRef('perfils.id', '=', 'puntsObservacio.creadorId')
            .as('creadorNom'),
        ])
        .where('origen', '=', 'COMUNITAT')
        .where('estat', '=', 'PENDENT')
        .orderBy('dataCreacio')
        .orderBy('id')
        .execute();
      return files.map(({ creadorId, creadorNom, ...fila }) => ({
        ...toPuntAdmin(fila),
        creador: creadorId === null ? null : { id: creadorId, nom: creadorNom },
      }));
    },

    async moderaPunt(id, estat) {
      const fila = await db
        .updateTable('puntsObservacio')
        .set({ estat })
        .where('id', '=', id)
        .where('estat', '=', 'PENDENT')
        .where('origen', '=', 'COMUNITAT')
        .returning(columnes)
        .executeTakeFirst();
      return fila && toPuntAdmin(fila);
    },

    estatPunt(id) {
      return db
        .selectFrom('puntsObservacio')
        .select(['estat', 'origen'])
        .where('id', '=', id)
        .executeTakeFirst();
    },
  };
}
