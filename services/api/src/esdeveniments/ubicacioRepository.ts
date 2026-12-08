import { lat, lon, type createDb } from '@talaia/db';
import type { IndexUbicacio, ObjectiuUbicacio } from './ubicacioRecomanada';

type Db = ReturnType<typeof createDb>;

export type UbicacioRepository = {
  indexs(desDe: Date, finsA: Date, objectius: ObjectiuUbicacio[]): Promise<IndexUbicacio[]>;
};

/** Índexs per lots, exclusivament dels punts publicats. */
export function createUbicacioRepository(db: Db): UbicacioRepository {
  return {
    async indexs(desDe, finsA, objectius) {
      if (objectius.length === 0) return [];
      const files = await db
        .selectFrom('indexVisibilitat as i')
        .innerJoin('puntsObservacio as p', 'p.id', 'i.puntId')
        .select((eb) => [
          'p.slug',
          'i.objectiu',
          'i.hora',
          'i.valor',
          'p.nom',
          'p.textos',
          lat(eb.ref('p.ubicacio')).as('latitud'),
          lon(eb.ref('p.ubicacio')).as('longitud'),
        ])
        .where('p.estat', '=', 'PUBLICAT')
        .where('i.objectiu', 'in', objectius)
        .where('i.valor', '>', 0)
        .where('i.hora', '>=', new Date(Math.floor(desDe.getTime() / 3_600_000) * 3_600_000))
        .where('i.hora', '<', finsA)
        .execute();
      return files.map((fila) => ({ ...fila, objectiu: fila.objectiu as ObjectiuUbicacio }));
    },
  };
}
