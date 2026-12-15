import { dinsRadi, lat, lon, puntDesDeLonLat, type createDb } from '@talaia/db';
import {
  MAX_MIRADORS_PERSONALS,
  type MiradorPersonal,
  type MiradorPersonalNou,
} from '@talaia/shared';

import { MATEIX_LLOC_M } from '../punts/puntsAdminRepository';

type Db = ReturnType<typeof createDb>;

/** L'índex únic de la migració `crea_miradors_personals`: el mateix nom (sense majúscules) dos cops. */
export const INDEX_NOM_MIRADOR = 'miradors_personals_perfil_nom_key';

/**
 * `limit`: el perfil ja té `MAX_MIRADORS_PERSONALS` miradors. `name_taken`: ja en té un amb el
 * mateix nom (`INDEX_NOM_MIRADOR`). `nearby`: ja en té un a `MATEIX_LLOC_M` o menys.
 */
export type CreateMiradorResult =
  { ok: true; mirador: MiradorPersonal } | { ok: false; reason: 'limit' | 'name_taken' | 'nearby' };

/**
 * `not_found`: el perfil no té cap mirador amb aquest `id` (tampoc si és d'un altre usuari).
 * `name_taken`: ja en té un altre amb el nom nou.
 */
export type RenameMiradorResult =
  { ok: true; mirador: MiradorPersonal } | { ok: false; reason: 'not_found' | 'name_taken' };

/**
 * Miradors personals d'un perfil (HU51, TG-309). Totes les operacions reben el perfil de l'usuari
 * del JWT (`perfils.id`, el que deixa `requireUser`) i hi filtren a l'SQL: els miradors d'un altre
 * usuari no es poden ni llegir ni tocar (RNF06). Les consultes només s'escriuen aquí (ADR-0013). Un
 * error inesperat de la base de dades es llança tal qual. Un mirador esborrat que té observacions
 * es queda a la taula amb `data_esborrat` (TG-321): cap operació d'aquí no el veu.
 */
export type MiradorsRepository = {
  /** Els miradors del perfil, els més nous primer. */
  list(perfilId: string): Promise<MiradorPersonal[]>;
  /** Desa el mirador si el perfil no supera el límit ni en té cap amb el mateix nom o al mateix lloc. */
  create(perfilId: string, nou: MiradorPersonalNou): Promise<CreateMiradorResult>;
  /** Canvia el nom d'un mirador del perfil. */
  rename(perfilId: string, id: string, nom: string): Promise<RenameMiradorResult>;
  /**
   * Esborra un mirador del perfil: de debò si no té observacions, i si en té, el marca amb
   * `data_esborrat` perquè les observacions el continuïn mostrant (TG-321). `false` si el perfil no
   * en té cap amb aquest `id`.
   */
  remove(perfilId: string, id: string): Promise<boolean>;
};

/** La violació de l'índex únic `index` de Postgres (`23505`; `pg` hi posa el nom a `constraint`). */
const isUniqueViolation = (err: unknown, index: string) =>
  typeof err === 'object' &&
  err !== null &&
  'code' in err &&
  err.code === '23505' &&
  'constraint' in err &&
  err.constraint === index;

export function createMiradorsRepository(db: Db): MiradorsRepository {
  return {
    async list(perfilId) {
      const files = await db
        .selectFrom('miradorsPersonals')
        .select((eb) => [
          'id',
          'nom',
          lat(eb.ref('ubicacio')).as('lat'),
          lon(eb.ref('ubicacio')).as('lon'),
          'dataCreacio',
          'dataActualitzacio',
        ])
        .where('perfilId', '=', perfilId)
        .where('dataEsborrat', 'is', null)
        // Amb `id` per desempatar: dos miradors desats en la mateixa transacció tenen la mateixa data.
        .orderBy('dataCreacio', 'desc')
        .orderBy('id')
        .execute();
      return files.map(toMirador);
    },

    async create(perfilId, { nom, lat: novaLat, lon: novaLon }) {
      const ubicacio = puntDesDeLonLat(novaLon, novaLat);
      try {
        return await db.transaction().execute(async (trx) => {
          // Bloqueja el perfil fins al final de la transacció: dues peticions alhora del mateix
          // usuari (un doble toc a «Desa») es fan una darrere l'altra i no poden passar totes dues
          // el límit ni el control del mateix lloc.
          await trx
            .selectFrom('perfils')
            .select('id')
            .where('id', '=', perfilId)
            .forUpdate()
            .executeTakeFirst();

          const { total } = await trx
            .selectFrom('miradorsPersonals')
            .select((eb) => eb.fn.countAll<string>().as('total'))
            .where('perfilId', '=', perfilId)
            .where('dataEsborrat', 'is', null)
            .executeTakeFirstOrThrow();
          if (Number(total) >= MAX_MIRADORS_PERSONALS)
            return { ok: false, reason: 'limit' } as const;

          const aProp = await trx
            .selectFrom('miradorsPersonals')
            .select('id')
            .where('perfilId', '=', perfilId)
            .where('dataEsborrat', 'is', null)
            .where((eb) => dinsRadi(eb.ref('ubicacio'), ubicacio, MATEIX_LLOC_M))
            .limit(1)
            .executeTakeFirst();
          if (aProp) return { ok: false, reason: 'nearby' } as const;

          // El nom repetit el rebutja l'índex únic (`INDEX_NOM_MIRADOR`), que es captura a fora.
          const fila = await trx
            .insertInto('miradorsPersonals')
            .values({ perfilId, nom, ubicacio })
            .returning((eb) => [
              'id',
              'nom',
              lat(eb.ref('ubicacio')).as('lat'),
              lon(eb.ref('ubicacio')).as('lon'),
              'dataCreacio',
              'dataActualitzacio',
            ])
            .executeTakeFirstOrThrow();
          return { ok: true, mirador: toMirador(fila) } as const;
        });
      } catch (err) {
        if (isUniqueViolation(err, INDEX_NOM_MIRADOR)) return { ok: false, reason: 'name_taken' };
        throw err;
      }
    },

    async rename(perfilId, id, nom) {
      try {
        const fila = await db
          .updateTable('miradorsPersonals')
          .set({ nom })
          .where('id', '=', id)
          .where('perfilId', '=', perfilId)
          .where('dataEsborrat', 'is', null)
          .returning((eb) => [
            'id',
            'nom',
            lat(eb.ref('ubicacio')).as('lat'),
            lon(eb.ref('ubicacio')).as('lon'),
            'dataCreacio',
            'dataActualitzacio',
          ])
          .executeTakeFirst();
        return fila ? { ok: true, mirador: toMirador(fila) } : { ok: false, reason: 'not_found' };
      } catch (err) {
        if (isUniqueViolation(err, INDEX_NOM_MIRADOR)) return { ok: false, reason: 'name_taken' };
        throw err;
      }
    },

    async remove(perfilId, id) {
      return db.transaction().execute(async (trx) => {
        // Bloqueja el mirador: una observació que s'hi desa alhora (`observacionsRepository.create`,
        // que el bloqueja `for share`) acaba abans o espera, i el recompte de sota és el bo.
        const mirador = await trx
          .selectFrom('miradorsPersonals')
          .select('id')
          .where('id', '=', id)
          .where('perfilId', '=', perfilId)
          .where('dataEsborrat', 'is', null)
          .forUpdate()
          .executeTakeFirst();
        if (!mirador) return false;

        const observacio = await trx
          .selectFrom('registresObservacio')
          .select('id')
          .where('miradorId', '=', id)
          .limit(1)
          .executeTakeFirst();
        if (observacio) {
          await trx
            .updateTable('miradorsPersonals')
            .set({ dataEsborrat: new Date() })
            .where('id', '=', id)
            .execute();
        } else {
          await trx.deleteFrom('miradorsPersonals').where('id', '=', id).execute();
        }
        return true;
      });
    },
  };
}

type FilaMirador = {
  id: string;
  nom: string;
  lat: number | string;
  lon: number | string;
  dataCreacio: Date | string;
  dataActualitzacio: Date | string;
};

function toMirador(fila: FilaMirador): MiradorPersonal {
  return {
    id: fila.id,
    nom: fila.nom,
    // `st_y`/`st_x` són `double precision`, que `pg` ja torna com a número; `Number` per si de cas.
    lat: Number(fila.lat),
    lon: Number(fila.lon),
    dataCreacio: new Date(fila.dataCreacio).toISOString(),
    dataActualitzacio: new Date(fila.dataActualitzacio).toISOString(),
  };
}
