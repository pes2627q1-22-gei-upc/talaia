import type { createDb } from '@talaia/db';
import { MAX_FOTOS_REGISTRE, type RegistreObservacio, type InsigniaNova } from '@talaia/shared';
import { sql } from 'kysely';

import { esdevenimentsPublics } from '../esdeveniments/esdevenimentsRepository';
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
  /** Els registres del perfil, del més recent al més antic, amb les fotos. */
  list(perfilId: string): Promise<RegistreDesat[]>;
  /**
   * El registre, si és del perfil. Abans, esborra les files de les fotos que no s'han pujat i són
   * d'abans de `pendentsAbansDe` (la URL de pujada ja ha caducat).
   */
  findById(perfilId: string, id: string, pendentsAbansDe: Date): Promise<RegistreDesat | undefined>;
};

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
          // Els mateixos filtres que `GET /esdeveniments/{id}`.
          const esdeveniment = await esdevenimentsPublics(trx)
            .select([
              'e.codi',
              'e.inici',
              'e.fi',
              'e.precisio',
              sql<boolean>`(f.tipus_codi = 'pluja_estels' and exists (select 1 from public.fonts_astronomiques font where font.codi = e.font_codi and font.organitzacio = 'IMO'))`.as(
                'diesImoUtc',
              ),
            ])
            .where('e.codi', '=', registre.esdevenimentId)
            .forShare()
            .executeTakeFirst();
          if (!esdeveniment) return { ok: false, reason: 'event_not_found' } as const;
          if (!observationMatchesEvent(observationEventFromRow(esdeveniment), registre.dataHora)) {
            return { ok: false, reason: 'event_outside_observation_window' } as const;
          }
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
            oc
              .columns(['perfilId', registre.puntId !== null ? 'puntId' : 'miradorId', 'dataHora'])
              .doNothing(),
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
