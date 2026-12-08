import type { createDb } from '@talaia/db';
import type {
  DecisioModeracioPunt,
  EstatFotoPunt,
  FotoModerada,
  PuntAdmin,
  PuntPendent,
} from '@talaia/shared';

import { pujada } from '../fotosPunt/fotosPuntRepository';
import { columnes, toPuntAdmin } from '../punts/puntsAdminRepository';

type Db = ReturnType<typeof createDb>;

/** Una foto de la cua, abans de signar-ne la URL. */
export type FilaFotoPendent = {
  id: string;
  puntId: string;
  puntNom: string;
  path: string;
  creadorId: string;
  creadorNom: string | null;
  dataCreacio: Date;
};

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
  /**
   * Les fotos `PENDENT` que ja s'han pujat (el fitxer és al bucket), de la més antiga a la més nova,
   * amb el nom del punt i qui l'ha pujada. Les que no s'han pujat no surten: no hi ha res a mirar.
   */
  listFotosPendents(): Promise<FilaFotoPendent[]>;
  /**
   * Aprova la foto si encara és `PENDENT` i ja s'ha pujat (`pujada`, la condició de la cua), en un
   * sol `update` atòmic. Sense la condició, es podria aprovar una foto reservada sense fitxer, i qui
   * l'havia reservada hi podria pujar qualsevol cosa amb el token sense que ningú la revisés.
   * `undefined` si no ha canviat cap fila (no existeix, encara no s'ha pujat o ja s'ha moderat).
   */
  aprovaFoto(id: string): Promise<FotoModerada | undefined>;
  /**
   * Esborra la foto si encara és `PENDENT` i ja s'ha pujat (una reservada sense fitxer no es modera:
   * `addFoto` la neteja quan ha passat el termini de 2 h) i, dins de la mateixa transacció, crida `removeFile` amb el
   * seu camí. Primer s'esborra el fitxer i després la fila (`commit`), com `DELETE /perfil`. Si
   * Storage falla abans d'esborrar-lo, no es toca res. Si el fitxer s'ha esborrat però falla la base
   * de dades (o la resposta de Storage), la fila queda `PENDENT` sense fitxer: no surt a la cua ni a
   * la galeria, no compta per al límit de pendents, i `addFoto` l'esborra la propera vegada que aquell usuari pugi una foto al punt. `false` si no ha esborrat cap fila.
   */
  rebutjaFoto(id: string, removeFile: (path: string) => Promise<void>): Promise<boolean>;
  /**
   * L'estat d'una foto, per distingir el 404 dels 409 quan no es modera res: si encara és `PENDENT`,
   * és que no s'ha pujat.
   */
  estatFoto(id: string): Promise<EstatFotoPunt | undefined>;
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

    listFotosPendents() {
      return (
        db
          .selectFrom('fotosPunt as f')
          .innerJoin('puntsObservacio as p', 'p.id', 'f.puntId')
          .innerJoin('perfils as pf', 'pf.id', 'f.perfilId')
          .select([
            'f.id',
            'f.puntId',
            'p.nom as puntNom',
            'f.path',
            'f.perfilId as creadorId',
            'pf.nom as creadorNom',
            'f.dataCreacio',
          ])
          .where('f.estat', '=', 'PENDENT')
          // La mateixa condició que la galeria i `addFoto`: només les que tenen el fitxer al bucket.
          .where(pujada)
          // L'índex `fotos_punt_estat_idx (estat, data_creacio)`.
          .orderBy('f.dataCreacio')
          .orderBy('f.id')
          .execute()
      );
    },

    async aprovaFoto(id) {
      const fila = await db
        .updateTable('fotosPunt as f')
        .set({ estat: 'APROVADA' })
        .where('f.id', '=', id)
        .where('f.estat', '=', 'PENDENT')
        // La mateixa condició que la cua: només una foto que ja té el fitxer al bucket.
        .where(pujada)
        .returning(['f.id', 'f.puntId', 'f.dataCreacio'])
        .executeTakeFirst();
      return (
        fila && {
          id: fila.id,
          puntId: fila.puntId,
          estat: 'APROVADA',
          dataCreacio: new Date(fila.dataCreacio).toISOString(),
        }
      );
    },

    rebutjaFoto(id, removeFile) {
      return db.transaction().execute(async (trx) => {
        const fila = await trx
          .deleteFrom('fotosPunt as f')
          .where('f.id', '=', id)
          .where('f.estat', '=', 'PENDENT')
          .where(pujada)
          .returning('f.path')
          .executeTakeFirst();
        if (!fila) return false;
        await removeFile(fila.path);
        return true;
      });
    },

    async estatFoto(id) {
      const fila = await db
        .selectFrom('fotosPunt')
        .select('estat')
        .where('id', '=', id)
        .executeTakeFirst();
      // La restricció de la taula només admet aquests tres estats.
      return fila?.estat as EstatFotoPunt | undefined;
    },
  };
}
