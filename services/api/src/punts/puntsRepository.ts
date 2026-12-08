import { lat, lon, type createDb } from '@talaia/db';
import type {
  CondicionsPunt,
  DireccioHoritzo,
  FranjaIndex,
  IndexHora,
  IndexMapa,
  ObjectiuIndex,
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

/**
 * Un punt del mapa amb l'índex de l'hora en curs (`null` si el worker encara no l'ha calculat) i,
 * només quan es llegeix sense objectiu, les condicions (TG-273).
 */
export type PuntMapa = PuntObservacio & {
  index: IndexMapa | null;
  condicions?: CondicionsPunt | null;
  textos?: unknown;
};

/** Accés als punts d'observació (ADR-0013): les consultes només s'escriuen aquí. */
export type PuntsRepository = {
  /**
   * Punts visibles al mapa (`estat = 'PUBLICAT'`), amb l'índex de l'`hora` (inici, en UTC) de
   * l'`objectiu` (TG-273). Sense objectiu, l'índex i les condicions del cel estrellat.
   */
  listPublished(hora: Date, objectiu?: ObjectiuIndex): Promise<PuntMapa[]>;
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
 * L'objectiu de l'índex que llegeixen la fitxa, el desglossament, la comparació i els favorits, i
 * el del mapa sense `objectiu` (d'on surten les condicions): el cel estrellat, que és la v2
 * (ADR-0041). Amb `objectiu`, el mapa llegeix el d'aquell objectiu (TG-273).
 */
export const OBJECTIU_MAPA = 'cel_estrellat' satisfies ObjectiuIndex;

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
 * Els objectius que ja passen de dia o tocant al dia (ADR-0041): el seu índex no es pinta mai «de
 * dia» al mapa (`deDia` sempre `false`), encara que el Sol sigui amunt.
 */
export const OBJECTIUS_DE_DIA: readonly ObjectiuIndex[] = ['posta_sol', 'sortida_sol', 'eclipsi'];

/**
 * L'índex del mapa a partir de les columnes d'`index_visibilitat` d'un `left join` amb l'hora en
 * curs: `null` si el worker encara no l'ha calculat. També el fan servir els favorits (TG-169).
 * `deDia` és el factor `sol` 0, i sempre `false` amb els `OBJECTIUS_DE_DIA`.
 */
export function indexMapa(
  {
    valor,
    franja,
    factors,
  }: {
    valor: number | null;
    franja: string | null;
    factors: unknown;
  },
  objectiu: ObjectiuIndex = OBJECTIU_MAPA,
): IndexMapa | null {
  if (valor === null || franja === null) return null;
  return {
    valor,
    // La taula ja limita `franja` a 'tap', 'jus' i 'ras' amb un check.
    franja: franja as FranjaIndex,
    deDia: !OBJECTIUS_DE_DIA.includes(objectiu) && (factors as { sol?: number } | null)?.sol === 0,
  };
}

/**
 * Les condicions del mapa sense objectiu (TG-273, ADR-0041) a partir de la fila `cel_estrellat`:
 * els factors v2 (`FactorsIndex`) i les columnes `foscor_estimada` i `humitat_corregida`. `null`
 * si el worker encara no l'ha calculada.
 */
export function condicionsPunt(fila: {
  factors: unknown;
  foscorEstimada: boolean | null;
  humitatCorregida: boolean | null;
}): CondicionsPunt | null {
  const { factors } = fila;
  if (factors === null || factors === undefined) return null;
  // jsonb sense tipus: l'escriu només el worker, amb `FactorsIndex` (ADR-0018, ADR-0038).
  const f = factors as IndexHora['factors'];
  return {
    nuvols: f.nuvols,
    lluna: f.lluna,
    foscor: f.foscor,
    humitat: f.humitat ?? null,
    deDia: f.sol === 0,
    foscorEstimada: fila.foscorEstimada ?? false,
    humitatCorregida: fila.humitatCorregida ?? false,
  };
}

export function createPuntsRepository(db: Db): PuntsRepository {
  return {
    async listPublished(hora, objectiu) {
      const files = await db
        .selectFrom('puntsObservacio as p')
        .leftJoin('indexVisibilitat as iv', (join) =>
          join
            .onRef('iv.puntId', '=', 'p.id')
            .on('iv.objectiu', '=', objectiu ?? OBJECTIU_MAPA)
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
          'iv.foscorEstimada',
          'iv.humitatCorregida',
        ])
        .where('p.estat', '=', 'PUBLICAT')
        .orderBy('p.slug')
        .execute();
      return files.map(({ valor, franja, factors, foscorEstimada, humitatCorregida, ...punt }) => {
        const index = indexMapa({ valor, franja, factors }, objectiu);
        return objectiu
          ? { ...punt, index }
          : {
              ...punt,
              index,
              condicions:
                valor === null
                  ? null
                  : condicionsPunt({ factors, foscorEstimada, humitatCorregida }),
            };
      });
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
