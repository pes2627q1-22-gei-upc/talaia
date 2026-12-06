import { lat, lon, type createDb } from '@talaia/db';
import type {
  DireccioHoritzo,
  FranjaIndex,
  IndexHora,
  IndexMapa,
  PuntFitxa,
  PuntObservacio,
} from '@talaia/shared';

type Db = ReturnType<typeof createDb>;

/** Les dades d'un punt que surten de `punts_observacio` (la fitxa sense l'índex). */
export type PuntDetall = Omit<PuntFitxa, 'index'> & { textos?: unknown };

/** Les dades d'un punt per comparar-lo (TG-196): les de `PuntComparat` sense l'índex. */
export type PuntResum = Pick<PuntDetall, 'id' | 'nom' | 'municipi' | 'lat' | 'lon' | 'sqm'> & {
  textos?: unknown;
};

/** Una fila d'`index_visibilitat` d'un dels punts que es comparen. */
export type IndexHoraPunt = { puntId: string; index: IndexHora };

/** Un punt del mapa amb l'índex de l'hora en curs (`null` si el worker encara no l'ha calculat). */
export type PuntMapa = PuntObservacio & { index: IndexMapa | null; textos?: unknown };

/** Accés als punts d'observació (ADR-0013): les consultes només s'escriuen aquí. */
export type PuntsRepository = {
  /** Punts visibles al mapa (`estat = 'PUBLICAT'`), amb l'índex de l'`hora` (inici, en UTC). */
  listPublished(hora: Date): Promise<PuntMapa[]>;
  /**
   * Versió de l'índex: quan va acabar l'última execució del worker que ha desat l'índex d'algun
   * punt (ADR-0012, ADR-0024), o `null` si encara no n'hi ha cap.
   */
  indexVersion(): Promise<string | null>;
  /** Un punt publicat, o `undefined` si no existeix o no és `PUBLICAT`. */
  findPublished(id: string): Promise<PuntDetall | undefined>;
  /** L'índex d'un punt de les hores `[desDe, finsA)`, en ordre. */
  indexHores(id: string, desDe: Date, finsA: Date): Promise<IndexHora[]>;
  /** Els punts publicats d'entre `ids`, en una sola consulta i en qualsevol ordre (TG-196). */
  findPublishedMany(ids: readonly string[]): Promise<PuntResum[]>;
  /** L'índex de les hores `[desDe, finsA)` de tots els `ids`, en una sola consulta (TG-196). */
  indexHoresMany(ids: readonly string[], desDe: Date, finsA: Date): Promise<IndexHoraPunt[]>;
};

/**
 * L'objectiu de l'índex que llegeixen el mapa, la fitxa, el desglossament, la comparació i els
 * favorits: el cel estrellat, que és la v2 (ADR-0041). L'índex dels altres objectius és TG-273.
 */
export const OBJECTIU_MAPA = 'cel_estrellat';

/** Les columnes d'`index_visibilitat` que formen un `IndexHora`. */
const COLUMNES_INDEX_HORA = [
  'hora',
  'valor',
  'franja',
  'factors',
  'foscorEstimada',
  'versio',
  'humitatCorregida',
] as const;

type FilaIndexHora = {
  hora: Date;
  valor: number;
  franja: FranjaIndex;
  factors: unknown;
  foscorEstimada: boolean;
  versio: number;
  humitatCorregida: boolean;
};

function toIndexHora(f: FilaIndexHora): IndexHora {
  return {
    hora: f.hora.toISOString(),
    valor: f.valor,
    franja: f.franja,
    // jsonb sense tipus: l'escriu només el worker, amb `FactorsIndex` (ADR-0018).
    factors: f.factors as IndexHora['factors'],
    foscorEstimada: f.foscorEstimada,
    versio: f.versio,
    humitatCorregida: f.humitatCorregida,
  };
}

/** `numeric` arriba com a text per no perdre precisió; amb 2 decimals, un number n'hi ha prou. */
const sqmNumber = (sqm: string | number | null) => (sqm === null ? null : Number(sqm));

/**
 * L'índex del mapa a partir de les columnes d'`index_visibilitat` d'un `left join` amb l'hora en
 * curs: `null` si el worker encara no l'ha calculat. També el fan servir els favorits (TG-169).
 */
export function indexMapa({
  valor,
  franja,
  factors,
}: {
  valor: number | null;
  franja: string | null;
  factors: unknown;
}): IndexMapa | null {
  if (valor === null || franja === null) return null;
  return {
    valor,
    // La taula ja limita `franja` a 'tap', 'jus' i 'ras' amb un check.
    franja: franja as FranjaIndex,
    deDia: (factors as IndexHora['factors'] | null)?.sol === 0,
  };
}

export function createPuntsRepository(db: Db): PuntsRepository {
  return {
    async listPublished(hora) {
      const files = await db
        .selectFrom('puntsObservacio as p')
        .leftJoin('indexVisibilitat as iv', (join) =>
          join
            .onRef('iv.puntId', '=', 'p.id')
            .on('iv.objectiu', '=', OBJECTIU_MAPA)
            .on('iv.hora', '=', hora),
        )
        .select((eb) => [
          'p.id',
          'p.nom',
          'p.textos',
          'p.municipi',
          lon(eb.ref('p.ubicacio')).as('lon'),
          lat(eb.ref('p.ubicacio')).as('lat'),
          'iv.valor',
          'iv.franja',
          'iv.factors',
        ])
        .where('p.estat', '=', 'PUBLICAT')
        .orderBy('p.slug')
        .execute();
      return files.map(({ valor, franja, factors, ...punt }) => ({
        ...punt,
        index: indexMapa({ valor, franja, factors }),
      }));
    },
    async indexVersion() {
      const fila = await db
        .selectFrom('execucionsWorker')
        .select((eb) => eb.fn.max('acabadaEl').as('acabadaEl'))
        // També les execucions amb algun lot fallat: si n'han desat algun, el mapa ha canviat.
        .where('punts', '>', 0)
        .executeTakeFirst();
      return fila?.acabadaEl ? new Date(fila.acabadaEl).toISOString() : null;
    },

    async findPublished(id) {
      const fila = await db
        .selectFrom('puntsObservacio')
        .select((eb) => [
          'id',
          'nom',
          'textos',
          'municipi',
          'descripcio',
          'altitud',
          'horitzoObert',
          'accessibilitat',
          'sqm',
          lon(eb.ref('ubicacio')).as('lon'),
          lat(eb.ref('ubicacio')).as('lat'),
        ])
        .where('id', '=', id)
        .where('estat', '=', 'PUBLICAT')
        .executeTakeFirst();
      if (!fila) return undefined;
      return {
        ...fila,
        // La restricció de la taula només admet aquestes direccions.
        horitzoObert: fila.horitzoObert as DireccioHoritzo[] | null,
        sqm: sqmNumber(fila.sqm),
      };
    },

    async indexHores(id, desDe, finsA) {
      const files = await db
        .selectFrom('indexVisibilitat')
        .select(COLUMNES_INDEX_HORA)
        .where('puntId', '=', id)
        .where('objectiu', '=', OBJECTIU_MAPA)
        .where('hora', '>=', desDe)
        .where('hora', '<', finsA)
        .orderBy('hora')
        .execute();
      return files.map(toIndexHora);
    },

    async findPublishedMany(ids) {
      const files = await db
        .selectFrom('puntsObservacio')
        .select((eb) => [
          'id',
          'nom',
          'textos',
          'municipi',
          'sqm',
          lon(eb.ref('ubicacio')).as('lon'),
          lat(eb.ref('ubicacio')).as('lat'),
        ])
        .where('id', 'in', [...ids])
        .where('estat', '=', 'PUBLICAT')
        .execute();
      return files.map((fila) => ({ ...fila, sqm: sqmNumber(fila.sqm) }));
    },

    async indexHoresMany(ids, desDe, finsA) {
      const files = await db
        .selectFrom('indexVisibilitat')
        .select(['puntId', ...COLUMNES_INDEX_HORA])
        .where('puntId', 'in', [...ids])
        .where('objectiu', '=', OBJECTIU_MAPA)
        .where('hora', '>=', desDe)
        .where('hora', '<', finsA)
        .orderBy('puntId')
        .orderBy('hora')
        .execute();
      return files.map(({ puntId, ...fila }) => ({ puntId, index: toIndexHora(fila) }));
    },
  };
}
