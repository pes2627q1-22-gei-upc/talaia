import type { createDb } from '@talaia/db';
import { MAX_FOTOS_REGISTRE, type RegistreObservacio, type InsigniaNova } from '@talaia/shared';
import { sql } from 'kysely';

import { esdevenimentsPublics } from '../esdeveniments/esdevenimentsRepository';
import { ApiError } from '../middleware/errors';
import { createTrofeusRepository, type TrofeuNou } from '../trofeus/trofeusRepository';
import { createTrofeusService } from '../trofeus/trofeusService';
import { createInsigniesRepository } from '../trofeus/insigniesRepository';
import { createInsigniesService } from '../trofeus/insigniesService';
import { observationEventFromRow, observationMatchesEvent } from './eventWindow';
import { BUCKET_OBSERVACIONS } from './storageGateway';

type Db = ReturnType<typeof createDb>;

/** Màxim de registres per perfil (HU21): 409 `observation_limit_reached`. */
export const MAX_REGISTRES = 500;

/** Una foto tal com és a la taula, amb si el fitxer ja és al bucket. */
export type FotoDesada = {
  id: string;
  ordre: number;
  path: string;
  pujada: boolean;
  dataCreacio: string;
};

/** Un registre amb els textos traduïts del punt i les fotos sense signar: el servei hi posa les URL. */
export type RegistreDesat = Omit<RegistreObservacio, 'punt' | 'fotos'> & {
  punt: (NonNullable<RegistreObservacio['punt']> & { textos?: unknown }) | null;
  fotos: FotoDesada[];
};

/** El que el servei ja ha validat i calculat: la nit, els identificadors i els camins. */
export type RegistreACrear = {
  id: string;
  /** Exactament un de `puntId` i `miradorId` (la ruta ho valida i la taula ho exigeix). */
  puntId: string | null;
  miradorId: string | null;
  esdevenimentId: string | null;
  dataHora: Date;
  nit: string;
  valoracio: number;
  /** La valoració del lloc (HU53); només amb `puntId` (la ruta ho valida i la taula ho exigeix). */
  valoracioLloc: number | null;
  notes: string | null;
  fotos: { id: string; ordre: number; path: string }[];
};

export type CreateRegistreResult =
  | { ok: true; registre: RegistreDesat; trofeusNous: TrofeuNou[]; insigniesNoves: InsigniaNova[] }
  | {
      ok: false;
      reason:
        | 'punt_not_found'
        | 'viewpoint_not_found'
        | 'event_not_found'
        | 'event_outside_observation_window'
        | 'limit'
        | 'duplicate';
    };

/** Els camps que canvien, ja validats; `nit` acompanya sempre `dataHora`. */
export type RegistreAModificar = {
  dataHora?: Date;
  nit?: string;
  valoracio?: number;
  notes?: string | null;
  esdevenimentId?: string | null;
};

export type UpdateRegistreResult =
  | { ok: true; registre: RegistreDesat }
  | { ok: false; reason: 'not_found' | 'duplicate' }
  | {
      ok: false;
      reason: 'event_not_found' | 'event_outside_observation_window';
      /** El fenomen comprovat: el nou o, si el PATCH només mou la data, el desat. */
      esdevenimentId: string;
    };

export type RemoveFotoResult =
  { ok: true } | { ok: false; reason: 'not_found' | 'photo_not_found' };

/** Amb `ok`, els camins de Storage de totes les fotos esborrades, que encara cal treure del bucket. */
export type RemoveRegistreResult =
  { ok: true; paths: string[] } | { ok: false; reason: 'not_found' };

export type AddFotoResult =
  | { ok: true; foto: { id: string; ordre: number; path: string } }
  | { ok: false; reason: 'not_found' | 'limit' };

/**
 * Registres d'observació d'un usuari (HU21, TG-200). Totes les operacions reben el perfil de
 * l'usuari del JWT i hi filtren a l'SQL: els registres d'un altre usuari no es poden ni llegir ni
 * tocar. Les consultes només s'escriuen aquí (ADR-0013). Un error de la base de dades es propaga i
 * acaba en un 500.
 */
export type ObservacionsRepository = {
  /**
   * Crea el registre i les files de les seves fotos si el punt és publicat (o el mirador és del
   * perfil i no s'ha esborrat), l'esdeveniment (si n'hi ha) és públic, l'usuari no ha arribat a
   * `MAX_REGISTRES` i no en té cap altre al mateix lloc i a la mateixa `dataHora` (un doble toc).
   */
  create(perfilId: string, registre: RegistreACrear): Promise<CreateRegistreResult>;
  /** Si el registre existeix i és del perfil. Només llegeix: no bloqueja ni esborra res. */
  exists(perfilId: string, id: string): Promise<boolean>;
  /**
   * Si la foto `fotoId` és d'un registre propi (TG-205): `ok`, `not_found` (cap registre propi
   * amb aquest id) o `photo_not_found` (el registre no té aquesta foto).
   */
  findFoto(
    perfilId: string,
    registreId: string,
    fotoId: string,
  ): Promise<'ok' | 'not_found' | 'photo_not_found'>;
  /**
   * Afegeix una foto a la primera posició lliure (0–4) d'un registre propi. Abans, allibera les
   * posicions de les fotos que no s'han pujat i són d'abans de `pendentsAbansDe`. El camí el
   * construeix `path` amb la posició que toca.
   */
  addFoto(
    perfilId: string,
    registreId: string,
    foto: { id: string; path: string },
    pendentsAbansDe: Date,
  ): Promise<AddFotoResult>;
  /**
   * Modifica un registre propi (HU23, TG-204). Bloqueja primer el perfil i després el registre, com
   * a `create` i a l'esborrat (TG-205): dos canvis alhora no es trepitgen amb la clau única. Torna a
   * validar l'esdeveniment si canvia ell o la `dataHora`, i la clau única del lloc si canvia la
   * `dataHora`. No toca els trofeus. Retorna el registre com `findById`.
   */
  update(
    perfilId: string,
    id: string,
    canvis: RegistreAModificar,
    pendentsAbansDe: Date,
  ): Promise<UpdateRegistreResult>;
  /**
   * Esborra una foto d'un registre propi i n'allibera la posició. El fitxer s'esborra amb
   * `removeFile` abans del commit: si Storage falla, la transacció es desfà i la foto es manté. Si
   * falla la base de dades després, la fila queda sense fitxer i un nou intent l'acaba d'esborrar.
   */
  removeFoto(
    perfilId: string,
    registreId: string,
    fotoId: string,
    removeFile: (path: string) => Promise<void>,
  ): Promise<RemoveFotoResult>;
  /**
   * Esborra un registre propi i les seves fotos (HU24, TG-205), només a la base de dades: bloqueja
   * primer el perfil i després el registre, com `create` i `update`, esborra la fila (les de les
   * fotos se'n van en cascada) i fa el commit. Retorna els camins de les fotos perquè qui la crida
   * els tregui de Storage un cop alliberats els bloquejos. Si la base de dades falla, la transacció
   * es desfà i llança un `ApiError` 503 `service_unavailable`. No toca els trofeus ni les insígnies.
   */
  remove(perfilId: string, id: string): Promise<RemoveRegistreResult>;
  /** Els registres del perfil, del més recent al més antic, amb les fotos. */
  list(perfilId: string): Promise<RegistreDesat[]>;
  /**
   * El registre, si és del perfil. Abans, esborra les files de les fotos que no s'han pujat i són
   * d'abans de `pendentsAbansDe` (la URL de pujada ja ha caducat).
   */
  findById(perfilId: string, id: string, pendentsAbansDe: Date): Promise<RegistreDesat | undefined>;
};

/**
 * La columna del lloc d'un registre, que forma la clau única amb el perfil i la `dataHora`
 * (`registres_observacio_perfil_punt_hora_key` o `…_perfil_mirador_hora_key`, TG-321).
 */
export const columnaLloc = (registre: { puntId: string | null }) =>
  registre.puntId !== null ? ('puntId' as const) : ('miradorId' as const);

/**
 * Si l'esdeveniment és públic (els filtres de `GET /esdeveniments/{id}`) i l'observació de
 * `dataHora` hi encaixa. El bloqueja `for share` fins al commit.
 */
async function comprovaEsdeveniment(
  conn: Db,
  codi: string,
  dataHora: Date,
): Promise<'ok' | 'event_not_found' | 'event_outside_observation_window'> {
  const esdeveniment = await esdevenimentsPublics(conn)
    .select([
      'e.codi',
      'e.inici',
      'e.fi',
      'e.precisio',
      sql<boolean>`(f.tipus_codi = 'pluja_estels' and exists (select 1 from public.fonts_astronomiques font where font.codi = e.font_codi and font.organitzacio = 'IMO'))`.as(
        'diesImoUtc',
      ),
    ])
    .where('e.codi', '=', codi)
    .forShare()
    .executeTakeFirst();
  if (!esdeveniment) return 'event_not_found';
  return observationMatchesEvent(observationEventFromRow(esdeveniment), dataHora)
    ? 'ok'
    : 'event_outside_observation_window';
}

/** Si el fitxer de la foto `f` ja és al bucket. */
const pujada = sql<boolean>`exists (select 1 from storage.objects o where o.bucket_id = ${BUCKET_OBSERVACIONS} and o.name = f.path)`;

export function createObservacionsRepository(db: Db): ObservacionsRepository {
  const registresDelPerfil = (conn: Db, perfilId: string) =>
    conn
      .selectFrom('registresObservacio as r')
      // Exactament un dels dos (TG-321): l'altre surt amb les columnes a `null`.
      .leftJoin('puntsObservacio as p', 'p.id', 'r.puntId')
      .leftJoin('miradorsPersonals as m', 'm.id', 'r.miradorId')
      .select([
        'r.id',
        'p.id as puntId',
        'p.nom as puntNom',
        'p.municipi as puntMunicipi',
        'p.textos as puntTextos',
        'p.estat as puntEstat',
        'm.id as miradorId',
        'm.nom as miradorNom',
        'm.dataEsborrat as miradorDataEsborrat',
        'r.esdevenimentId',
        'r.dataHora',
        // `pg` llegeix un `date` a la mitjanit local del procés: millor com a text (ADR-0033).
        sql<string>`r.nit::text`.as('nit'),
        'r.valoracio',
        'r.notes',
        'r.dataCreacio',
        'r.dataActualitzacio',
      ])
      .where('r.perfilId', '=', perfilId);

  const fotosDe = async (conn: Db, registreIds: string[]) => {
    if (registreIds.length === 0) return new Map<string, FotoDesada[]>();
    const files = await conn
      .selectFrom('fotosRegistre as f')
      .select(['f.id', 'f.registreId', 'f.ordre', 'f.path', 'f.dataCreacio', pujada.as('pujada')])
      .where('f.registreId', 'in', registreIds)
      .orderBy('f.ordre')
      .execute();
    const perRegistre = new Map<string, FotoDesada[]>();
    for (const { registreId, ...foto } of files) {
      const llista = perRegistre.get(registreId) ?? [];
      llista.push({ ...foto, pujada: foto.pujada === true, dataCreacio: iso(foto.dataCreacio) });
      perRegistre.set(registreId, llista);
    }
    return perRegistre;
  };

  /** Esborra les fotos sense fitxer d'abans de `abansDe` d'un registre propi. */
  const purgaPendents = (conn: Db, perfilId: string, registreId: string, abansDe: Date) =>
    conn
      .deleteFrom('fotosRegistre as f')
      .where('f.registreId', '=', registreId)
      .where('f.dataCreacio', '<', abansDe)
      .where(({ not }) => not(pujada))
      .where('f.registreId', 'in', (eb) =>
        eb.selectFrom('registresObservacio').select('id').where('perfilId', '=', perfilId),
      )
      .execute();

  return {
    async create(perfilId, registre) {
      return db.transaction().execute(async (trx) => {
        // Bloqueja el perfil: dues creacions alhora no poden passar totes dues el límit.
        await trx
          .selectFrom('perfils')
          .select('id')
          .where('id', '=', perfilId)
          .forUpdate()
          .executeTakeFirst();

        if (registre.puntId !== null) {
          const punt = await trx
            .selectFrom('puntsObservacio')
            .select('id')
            .where('id', '=', registre.puntId)
            .where('estat', '=', 'PUBLICAT')
            .forShare()
            .executeTakeFirst();
          if (!punt) return { ok: false, reason: 'punt_not_found' } as const;
        } else {
          // Bloqueja el mirador: esborrar-lo alhora (`miradorsRepository.remove`) espera, i llavors
          // ja veu aquesta observació i el marca com a esborrat en lloc d'esborrar-lo.
          const mirador = await trx
            .selectFrom('miradorsPersonals')
            .select('id')
            .where('id', '=', registre.miradorId!)
            .where('perfilId', '=', perfilId)
            .where('dataEsborrat', 'is', null)
            .forShare()
            .executeTakeFirst();
          if (!mirador) return { ok: false, reason: 'viewpoint_not_found' } as const;
        }

        if (registre.esdevenimentId) {
          const event = await comprovaEsdeveniment(trx, registre.esdevenimentId, registre.dataHora);
          if (event !== 'ok') return { ok: false, reason: event } as const;
        }

        const { total } = await trx
          .selectFrom('registresObservacio')
          .select((eb) => eb.fn.countAll<string>().as('total'))
          .where('perfilId', '=', perfilId)
          .executeTakeFirstOrThrow();
        if (Number(total) >= MAX_REGISTRES) return { ok: false, reason: 'limit' } as const;

        const inserit = await trx
          .insertInto('registresObservacio')
          .values({
            id: registre.id,
            perfilId,
            puntId: registre.puntId,
            miradorId: registre.miradorId,
            esdevenimentId: registre.esdevenimentId,
            dataHora: registre.dataHora,
            nit: registre.nit,
            valoracio: registre.valoracio,
            valoracioLloc: registre.valoracioLloc,
            notes: registre.notes,
          })
          // `registres_observacio_perfil_punt_hora_key` o `…_perfil_mirador_hora_key`: un doble toc
          // a «Desa» no en crea dues.
          .onConflict((oc) =>
            oc.columns(['perfilId', columnaLloc(registre), 'dataHora']).doNothing(),
          )
          .returning('id')
          .executeTakeFirst();
        if (!inserit) return { ok: false, reason: 'duplicate' } as const;

        if (registre.fotos.length > 0) {
          await trx
            .insertInto('fotosRegistre')
            .values(registre.fotos.map((f) => ({ ...f, registreId: registre.id })))
            .execute();
        }

        // Un esborrat concurrent no pot eliminar una fila mentre es compta per atorgar
        // trofeus. Si ja l'està esborrant, esperem i el recompte veu el resultat confirmat.
        // Ordre de bloqueig compartit amb TG-205: perfil primer, després registres.
        await trx
          .selectFrom('registresObservacio')
          .select('id')
          .where('perfilId', '=', perfilId)
          .orderBy('id')
          .forShare()
          .execute();

        const trofeusNous = await createTrofeusService(createTrofeusRepository(trx)).avalua(
          perfilId,
        );
        const insigniesNoves = await createInsigniesService(createInsigniesRepository(trx)).avalua(
          perfilId,
        );

        const fila = await registresDelPerfil(trx, perfilId)
          .where('r.id', '=', registre.id)
          .executeTakeFirstOrThrow();
        const fotos = await fotosDe(trx, [registre.id]);
        return {
          ok: true,
          registre: toRegistre(fila, fotos),
          trofeusNous,
          insigniesNoves,
        } as const;
      });
    },

    async exists(perfilId, id) {
      const fila = await db
        .selectFrom('registresObservacio')
        .select('id')
        .where('id', '=', id)
        .where('perfilId', '=', perfilId)
        .executeTakeFirst();
      return fila !== undefined;
    },

    async findFoto(perfilId, registreId, fotoId) {
      const fila = await db
        .selectFrom('registresObservacio as r')
        .leftJoin('fotosRegistre as f', (join) =>
          join.onRef('f.registreId', '=', 'r.id').on('f.id', '=', fotoId),
        )
        .select('f.id as fotoId')
        .where('r.id', '=', registreId)
        .where('r.perfilId', '=', perfilId)
        .executeTakeFirst();
      if (!fila) return 'not_found';
      return fila.fotoId === null ? 'photo_not_found' : 'ok';
    },

    async addFoto(perfilId, registreId, foto, pendentsAbansDe) {
      return db.transaction().execute(async (trx) => {
        // Bloqueja el registre: dues fotos alhora no poden agafar la mateixa posició.
        const registre = await trx
          .selectFrom('registresObservacio')
          .select('id')
          .where('id', '=', registreId)
          .where('perfilId', '=', perfilId)
          .forUpdate()
          .executeTakeFirst();
        if (!registre) return { ok: false, reason: 'not_found' } as const;

        await purgaPendents(trx, perfilId, registreId, pendentsAbansDe);
        const ocupades = await trx
          .selectFrom('fotosRegistre')
          .select('ordre')
          .where('registreId', '=', registreId)
          .execute();
        const ordre = primeraPosicioLliure(ocupades.map((f) => f.ordre));
        if (ordre === undefined) return { ok: false, reason: 'limit' } as const;

        await trx
          .insertInto('fotosRegistre')
          .values({ id: foto.id, registreId, ordre, path: foto.path })
          .execute();
        return { ok: true, foto: { id: foto.id, ordre, path: foto.path } } as const;
      });
    },

    async update(perfilId, id, canvis, pendentsAbansDe) {
      return db.transaction().execute(async (trx) => {
        // Primer el perfil i després el registre, el mateix ordre que `create` i l'esborrat.
        await trx
          .selectFrom('perfils')
          .select('id')
          .where('id', '=', perfilId)
          .forUpdate()
          .executeTakeFirst();
        const actual = await trx
          .selectFrom('registresObservacio')
          .select(['id', 'puntId', 'miradorId', 'esdevenimentId', 'dataHora'])
          .where('id', '=', id)
          .where('perfilId', '=', perfilId)
          .forUpdate()
          .executeTakeFirst();
        if (!actual) return { ok: false, reason: 'not_found' } as const;

        const dataHora = canvis.dataHora ?? new Date(iso(actual.dataHora));
        const canviaHora =
          canvis.dataHora !== undefined && +canvis.dataHora !== +new Date(iso(actual.dataHora));
        const esdevenimentId =
          canvis.esdevenimentId !== undefined ? canvis.esdevenimentId : actual.esdevenimentId;
        // Un esdeveniment que no canvia ni es mou de data no es torna a validar: un fenomen que
        // després s'ha despublicat no impedeix corregir la valoració.
        if (esdevenimentId && (canvis.esdevenimentId !== undefined || canviaHora)) {
          const event = await comprovaEsdeveniment(trx, esdevenimentId, dataHora);
          if (event !== 'ok') return { ok: false, reason: event, esdevenimentId } as const;
        }

        if (canviaHora) {
          const columna = columnaLloc(actual);
          const altre = await trx
            .selectFrom('registresObservacio')
            .select('id')
            .where('perfilId', '=', perfilId)
            .where(columna, '=', actual[columna]!)
            .where('dataHora', '=', dataHora)
            .where('id', '!=', id)
            .executeTakeFirst();
          if (altre) return { ok: false, reason: 'duplicate' } as const;
        }

        const set = {
          ...(canvis.dataHora !== undefined ? { dataHora, nit: canvis.nit! } : {}),
          ...(canvis.valoracio !== undefined ? { valoracio: canvis.valoracio } : {}),
          ...(canvis.notes !== undefined ? { notes: canvis.notes } : {}),
          ...(canvis.esdevenimentId !== undefined ? { esdevenimentId: canvis.esdevenimentId } : {}),
        };
        if (Object.keys(set).length > 0) {
          await trx.updateTable('registresObservacio').set(set).where('id', '=', id).execute();
        }

        await purgaPendents(trx, perfilId, id, pendentsAbansDe);
        // Un fenomen o un dia nous poden completar un trofeu o una insígnia: s'atorguen com en
        // crear-la, perquè la pantalla de trofeus (que compta en viu) no ensenyi un progrés complet
        // sense el nivell. No se'n treu cap. El perfil ja és bloquejat: cap esborrat no s'hi creua.
        if (canvis.esdevenimentId != null || canviaHora) {
          await createTrofeusService(createTrofeusRepository(trx)).avalua(perfilId);
          await createInsigniesService(createInsigniesRepository(trx)).avalua(perfilId);
        }
        const fila = await registresDelPerfil(trx, perfilId)
          .where('r.id', '=', id)
          .executeTakeFirstOrThrow();
        return { ok: true, registre: toRegistre(fila, await fotosDe(trx, [id])) } as const;
      });
    },

    async removeFoto(perfilId, registreId, fotoId, removeFile) {
      return db.transaction().execute(async (trx) => {
        // El registre, bloquejat com a `addFoto`: una foto nova no pot agafar la posició a mitges.
        const registre = await trx
          .selectFrom('registresObservacio')
          .select('id')
          .where('id', '=', registreId)
          .where('perfilId', '=', perfilId)
          .forUpdate()
          .executeTakeFirst();
        if (!registre) return { ok: false, reason: 'not_found' } as const;
        const foto = await trx
          .deleteFrom('fotosRegistre')
          .where('id', '=', fotoId)
          .where('registreId', '=', registreId)
          .returning('path')
          .executeTakeFirst();
        if (!foto) return { ok: false, reason: 'photo_not_found' } as const;
        // Abans del commit: si Storage falla, es desfà l'esborrat i la foto continua sencera.
        await removeFile(foto.path);
        return { ok: true } as const;
      });
    },

    async remove(perfilId, id) {
      try {
        return await db.transaction().execute(async (trx) => {
          // Primer el perfil i després el registre, el mateix ordre que `create` i `update`.
          await trx
            .selectFrom('perfils')
            .select('id')
            .where('id', '=', perfilId)
            .forUpdate()
            .executeTakeFirst();
          const registre = await trx
            .selectFrom('registresObservacio')
            .select('id')
            .where('id', '=', id)
            .where('perfilId', '=', perfilId)
            .forUpdate()
            .executeTakeFirst();
          if (!registre) return { ok: false, reason: 'not_found' } as const;

          // Totes, també les que no s'han pujat: un camí sense fitxer no és cap error a Storage.
          const fotos = await trx
            .selectFrom('fotosRegistre')
            .select('path')
            .where('registreId', '=', id)
            .orderBy('ordre')
            .execute();
          // Les files de `fotos_registre` se'n van en cascada. Storage no es toca aquí: mentre durés,
          // els bloquejos del perfil aturarien els `POST` i `PATCH` de l'usuari i ocuparien una
          // connexió del pool (TG-205).
          await trx
            .deleteFrom('registresObservacio')
            .where('id', '=', id)
            .where('perfilId', '=', perfilId)
            .execute();
          return { ok: true, paths: fotos.map((f) => f.path) } as const;
        });
      } catch (error) {
        // Desfeta la transacció, no s'ha esborrat res, ni tampoc a Storage. El 503 diu que es pot
        // tornar a provar, com documenta l'OpenAPI; l'error original queda al log.
        console.error("[observacions] no s'ha pogut esborrar l'observació", error);
        throw new ApiError(
          503,
          'service_unavailable',
          'Ara mateix no es pot esborrar l’observació. Torna-ho a provar.',
        );
      }
    },

    async list(perfilId) {
      const files = await registresDelPerfil(db, perfilId)
        .orderBy('r.dataHora', 'desc')
        .orderBy('r.id')
        .execute();
      const fotos = await fotosDe(
        db,
        files.map((f) => f.id),
      );
      return files.map((fila) => toRegistre(fila, fotos));
    },

    async findById(perfilId, id, pendentsAbansDe) {
      await purgaPendents(db, perfilId, id, pendentsAbansDe);
      const fila = await registresDelPerfil(db, perfilId).where('r.id', '=', id).executeTakeFirst();
      if (!fila) return undefined;
      return toRegistre(fila, await fotosDe(db, [id]));
    },
  };
}

/**
 * La posició més baixa (de 0 a `max` - 1) que no és a `ocupades`; `undefined` si no n'hi ha cap de
 * lliure. També la fan servir les fotos dels punts (TG-216).
 */
export function primeraPosicioLliure(
  ocupades: number[],
  max = MAX_FOTOS_REGISTRE,
): number | undefined {
  for (let ordre = 0; ordre < max; ordre++) {
    if (!ocupades.includes(ordre)) return ordre;
  }
  return undefined;
}

function iso(value: unknown): string {
  return (value instanceof Date ? value : new Date(String(value))).toISOString();
}

function toRegistre(
  fila: {
    id: string;
    puntId: string | null;
    puntNom: string | null;
    puntMunicipi: string | null;
    puntTextos: unknown;
    puntEstat: string | null;
    miradorId: string | null;
    miradorNom: string | null;
    miradorDataEsborrat: unknown;
    esdevenimentId: string | null;
    dataHora: unknown;
    nit: string;
    valoracio: number;
    notes: string | null;
    dataCreacio: unknown;
    dataActualitzacio: unknown;
  },
  fotos: Map<string, FotoDesada[]>,
): RegistreDesat {
  return {
    id: fila.id,
    punt:
      fila.puntId === null
        ? null
        : {
            id: fila.puntId,
            nom: fila.puntNom!,
            municipi: fila.puntMunicipi!,
            publicat: fila.puntEstat === 'PUBLICAT',
            textos: fila.puntTextos,
          },
    mirador:
      fila.miradorId === null
        ? null
        : {
            id: fila.miradorId,
            nom: fila.miradorNom!,
            esborrat: fila.miradorDataEsborrat !== null,
          },
    esdevenimentId: fila.esdevenimentId,
    dataHora: iso(fila.dataHora),
    nit: fila.nit,
    valoracio: fila.valoracio,
    notes: fila.notes,
    fotos: fotos.get(fila.id) ?? [],
    dataCreacio: iso(fila.dataCreacio),
    dataActualitzacio: iso(fila.dataActualitzacio),
  };
}
