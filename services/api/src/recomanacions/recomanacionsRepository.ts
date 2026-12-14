import { dinsRadi, distancia, lat, lon, puntDesDeLonLat, type createDb } from '@talaia/db';
import type { IndexHora, PuntObservacio } from '@talaia/shared';

type Db = ReturnType<typeof createDb>;

/** Un punt candidat amb la distància en línia recta a l'origen, en metres. */
export type PuntCandidat = PuntObservacio & { distanciaM: number; textos?: unknown };

/** Els objectius de l'índex que llegeixen les recomanacions (els que es poden cercar, ADR-0041). */
export type ObjectiuRecomanacio =
  | 'cel_estrellat'
  | 'constellacions'
  | 'pluja_estels'
  | 'via_lactia'
  | 'posta_sol'
  | 'sortida_sol'
  | 'eclipsi';

/** L'índex d'una hora d'un punt concret. */
export type IndexHoraPunt = IndexHora & { puntId: string };

/** Accés a les dades de les recomanacions (ADR-0013): les consultes només s'escriuen aquí. */
export type RecomanacionsRepository = {
  /** Punts publicats per distància; `metres: null` considera tot el catàleg. */
  puntsDinsRadi(
    origen: { lat: number; lon: number },
    metres: number | null,
  ): Promise<PuntCandidat[]>;
  /**
   * L'índex dels punts `ids` de les hores `[desDe, finsA)`, per punt i per hora. Per defecte, el
   * del cel estrellat (la v2); si no, el de l'objectiu (ADR-0041).
   */
  indexHores(
    ids: string[],
    desDe: Date,
    finsA: Date,
    objectiu?: ObjectiuRecomanacio,
  ): Promise<IndexHoraPunt[]>;
};

export function createRecomanacionsRepository(db: Db): RecomanacionsRepository {
  return {
    async puntsDinsRadi(origen, metres) {
      let query = db
        .selectFrom('puntsObservacio')
        .select((eb) => [
          'id',
          'nom',
          'textos',
          'municipi',
          lon(eb.ref('ubicacio')).as('lon'),
          lat(eb.ref('ubicacio')).as('lat'),
          distancia(eb.ref('ubicacio'), puntDesDeLonLat(origen.lon, origen.lat)).as('distanciaM'),
        ])
        .where('estat', '=', 'PUBLICAT');
      if (metres !== null) {
        query = query.where((eb) =>
          dinsRadi(eb.ref('ubicacio'), puntDesDeLonLat(origen.lon, origen.lat), metres),
        );
      }
      const files = await query.orderBy('distanciaM').execute();
      // `st_distance` és `double precision`: pg ja el retorna com a number.
      return files.map((f) => ({ ...f, distanciaM: Number(f.distanciaM) }));
    },

    async indexHores(ids, desDe, finsA, objectiu = 'cel_estrellat') {
      if (ids.length === 0) return [];
      const files = await db
        .selectFrom('indexVisibilitat')
        .select([
          'puntId',
          'hora',
          'valor',
          'franja',
          'factors',
          'foscorEstimada',
          'versio',
          'humitatCorregida',
        ])
        .where('puntId', 'in', ids)
        // L'índex de l'objectiu (ADR-0041): el mateix que ensenya el mapa amb aquell fenomen.
        .where('objectiu', '=', objectiu)
        .where('hora', '>=', desDe)
        .where('hora', '<', finsA)
        .orderBy('puntId')
        .orderBy('hora')
        .execute();
      return files.map((f) => ({
        puntId: f.puntId,
        hora: f.hora.toISOString(),
        valor: f.valor,
        franja: f.franja,
        // jsonb sense tipus: l'escriu només el worker, amb `FactorsIndex` (ADR-0018).
        factors: f.factors as IndexHora['factors'],
        foscorEstimada: f.foscorEstimada,
        versio: f.versio,
        humitatCorregida: f.humitatCorregida,
      }));
    },
  };
}
