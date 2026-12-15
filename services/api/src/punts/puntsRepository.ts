import { lat, lon, type createDb } from '@talaia/db';
import { sql } from 'kysely';
import { z } from 'zod';

import { factorsComuns } from '../index/factorsObjectiu';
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

/** Les dades d'un punt que surten de `punts_observacio` (la fitxa sense índex ni puntuació). */
export type PuntDetall = Omit<PuntFitxa, 'index' | 'valoracio'> & { textos?: unknown };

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
  /**
   * La puntuació d'un punt (HU53): la mitjana de les `valoracio_lloc` de les observacions, amb un
   * decimal, i quantes n'hi ha. `null` si no n'hi ha cap.
   */
  valoracioLloc(id: string): Promise<PuntFitxa['valoracio']>;
  /**
   * L'índex d'un punt de les hores `[desDe, finsA)`, en ordre: el de l'`objectiu` (ADR-0041) o, sense,
   * el del cel estrellat. Els factors d'un altre objectiu passen a ser els de `FactorsIndex`.
   */
  indexHores(id: string, desDe: Date, finsA: Date, objectiu?: ObjectiuIndex): Promise<IndexHora[]>;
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
 * Si el fenomen passa a aquella hora (ADR-0041, TG-273): la `condicio` (C) dels factors d'un
 * objectiu és més gran que 0. La fila `cel_estrellat` desa els factors de la v2, sense `condicio`:
 * hi fa el seu paper el factor `sol`, que és la C del cel estrellat. Sense cap dels dos, `true`:
 * no s'amaga res que no se sàpiga.
 */
function fenomenActiu(factors: unknown): boolean {
  const f = factors as { condicio?: unknown; sol?: unknown } | null | undefined;
  const c = typeof f?.condicio === 'number' ? f.condicio : f?.sol;
  return typeof c === 'number' ? c > 0 : true;
}

/**
 * L'índex del mapa a partir de les columnes d'`index_visibilitat` d'un `left join` amb l'hora en
 * curs: `null` si el worker encara no l'ha calculat. També el fan servir els favorits (TG-169).
 * - `deDia`: el factor `sol` 0 de la fila **`cel_estrellat`** de la mateixa hora, per a tots els
 *   objectius (`factorsCelEstrellat`; per defecte, els de la mateixa fila). Sense aquella fila,
 *   `false`.
 * - `actiu`: el fenomen de la fila passa a aquella hora (`fenomenActiu`).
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
  factorsCelEstrellat: unknown = factors,
): IndexMapa | null {
  if (valor === null || franja === null) return null;
  return {
    valor,
    // La taula ja limita `franja` a 'tap', 'jus' i 'ras' amb un check.
    franja: franja as FranjaIndex,
    deDia: (factorsCelEstrellat as { sol?: unknown } | null | undefined)?.sol === 0,
    actiu: fenomenActiu(factors),
  };
}

const Factor = z.number().min(0).max(1);

/**
 * Els factors de la fila `cel_estrellat` que fan falta per a les condicions. `humitat` no hi és a
 * les files de la v1, i `sol` només decideix `deDia`.
 */
const FactorsCondicionsSchema = z.object({
  nuvols: Factor,
  lluna: Factor,
  foscor: Factor,
  humitat: Factor.nullish(),
  sol: z.number().optional(),
});

/**
 * Les condicions del mapa sense objectiu (TG-273, ADR-0041) a partir de la fila `cel_estrellat`:
 * els factors v2 (`FactorsIndex`) i les columnes `foscor_estimada` i `humitat_corregida`. `null`
 * si el worker encara no l'ha calculada o si als factors (jsonb, sense esquema a la base de dades)
 * hi falta `nuvols`, `lluna` o `foscor` o no són de 0 a 1: aleshores, un avís al log.
 */
export function condicionsPunt(fila: {
  puntId?: string;
  factors: unknown;
  foscorEstimada: boolean | null;
  humitatCorregida: boolean | null;
}): CondicionsPunt | null {
  const { factors } = fila;
  if (factors === null || factors === undefined) return null;
  const parsed = FactorsCondicionsSchema.safeParse(factors);
  if (!parsed.success) {
    console.warn(
      `[punts] factors de cel_estrellat invàlids${fila.puntId ? ` al punt ${fila.puntId}` : ''}: sense condicions`,
      parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
    );
    return null;
  }
  const f = parsed.data;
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
      // Amb un altre objectiu, un segon join llegeix la fila `cel_estrellat` de la mateixa hora,
      // només per al Sol (`deDia`). Sense objectiu o amb `cel_estrellat`, ja és la fila `iv`.
      const ambCelEstrellat = objectiu !== undefined && objectiu !== OBJECTIU_MAPA;
      const files = await db
        .selectFrom('puntsObservacio as p')
        .leftJoin('indexVisibilitat as iv', (join) =>
          join
            .onRef('iv.puntId', '=', 'p.id')
            .on('iv.objectiu', '=', objectiu ?? OBJECTIU_MAPA)
            .on('iv.hora', '=', hora),
        )
        .$if(ambCelEstrellat, (qb) =>
          qb
            .leftJoin('indexVisibilitat as ce', (join) =>
              join
                .onRef('ce.puntId', '=', 'p.id')
                .on('ce.objectiu', '=', OBJECTIU_MAPA)
                .on('ce.hora', '=', hora),
            )
            .select('ce.factors as factorsCelEstrellat'),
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
      return files.map(({ valor, franja, factors, foscorEstimada, humitatCorregida, ...resta }) => {
        const { factorsCelEstrellat, ...punt } = resta as typeof resta & {
          factorsCelEstrellat?: unknown;
        };
        const index = indexMapa(
          { valor, franja, factors },
          ambCelEstrellat ? (factorsCelEstrellat ?? null) : factors,
        );
        return objectiu
          ? { ...punt, index }
          : {
              ...punt,
              index,
              condicions:
                valor === null
                  ? null
                  : condicionsPunt({ puntId: punt.id, factors, foscorEstimada, humitatCorregida }),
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

    async valoracioLloc(id) {
      const { mitjana, total } = await db
        .selectFrom('registresObservacio')
        // `avg` i `count` salten els registres que no valoren el lloc. L'arrodoniment el fa
        // Postgres, en decimal: 4,25 → 4,3.
        .select((eb) => [
          sql<string | null>`round(avg(${eb.ref('valoracioLloc')}), 1)`.as('mitjana'),
          eb.fn.count<string>('valoracioLloc').as('total'),
        ])
        .where('puntId', '=', id)
        .executeTakeFirstOrThrow();
      // `numeric` i `bigint` arriben com a text.
      return mitjana === null ? null : { mitjana: Number(mitjana), total: Number(total) };
    },

    async indexHores(id, desDe, finsA, objectiu = OBJECTIU_MAPA) {
      const files = await db
        .selectFrom('indexVisibilitat')
        .select(COLUMNES_INDEX_HORA)
        .where('puntId', '=', id)
        .where('objectiu', '=', objectiu)
        .where('hora', '>=', desDe)
        .where('hora', '<', finsA)
        .orderBy('hora')
        .execute();
      const index = files.map(toIndexHora);
      return objectiu === OBJECTIU_MAPA
        ? index
        : index.map((fila) => ({ ...fila, factors: factorsComuns(fila.factors) }));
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
