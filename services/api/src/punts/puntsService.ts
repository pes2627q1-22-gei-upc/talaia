import type { ComparacioPunts, IndexHora, ObjectiuIndex, PuntFitxa } from '@talaia/shared';

import { ApiError } from '../middleware/errors';
import { idiomesPreferits } from '../idioma';
import {
  createContentHashCache,
  type MapDocumentCache,
  type VersionedMapDocument,
} from './documentCache';
import { buildMapDocument, filterByBbox, type Bbox } from './mapDocument';
import type { PuntsRepository } from './puntsRepository';
import { puntLocalitzat } from './localitzacio';

const HORA_MS = 3_600_000;

export type PuntsService = {
  /**
   * El document del mapa, sencer o retallat per `bbox`, amb l'índex de l'`objectiu` o, sense, les
   * condicions (TG-273). L'`ETag` és el de la col·lecció.
   */
  getMapDocument(
    bbox?: Bbox,
    acceptLanguage?: string,
    objectiu?: ObjectiuIndex,
  ): Promise<VersionedMapDocument>;
  /**
   * La fitxa d'un punt publicat amb l'índex de l'hora en curs i de les `hores` següents i la
   * puntuació del lloc (HU53).
   */
  getFitxa(
    id: string,
    hores: number,
    now?: Date,
    acceptLanguage?: string,
    objectiu?: ObjectiuIndex,
  ): Promise<PuntFitxa>;
  /**
   * L'índex de l'hora en curs i de les `hores` següents de diversos punts publicats, sobre un eix
   * d'hores comú i en l'ordre d'`ids` (HU03, TG-196). Qualsevol id no publicat és un 404.
   */
  getComparacio(
    ids: readonly string[],
    hores: number,
    now?: Date,
    acceptLanguage?: string,
  ): Promise<ComparacioPunts>;
  /**
   * El catàleg ha canviat (administració, TG-174): la petició següent a `/punts` regenera el
   * document. La fitxa i les recomanacions no en tenen cap còpia: ja llegeixen la base de dades.
   */
  invalidateMapDocument(): void;
};

/** Inici de l'hora en curs (UTC): és la `hora` amb què el worker desa l'índex. */
export function iniciHora(now: Date): Date {
  return new Date(Math.floor(now.getTime() / HORA_MS) * HORA_MS);
}

/** Separa l'índex de l'hora en curs del de les hores següents (les files ja venen ordenades). */
export function splitIndexHores(files: IndexHora[], horaActual: Date): PuntFitxa['index'] {
  const actual = horaActual.getTime();
  return {
    actual: files.find((f) => Date.parse(f.hora) === actual) ?? null,
    properesHores: files.filter((f) => Date.parse(f.hora) > actual),
  };
}

/** L'eix d'hores de la comparació: l'hora en curs i les `hores` següents, en ISO 8601 (UTC). */
export function eixHores(horaActual: Date, hores: number): string[] {
  return Array.from({ length: hores + 1 }, (_, k) =>
    new Date(horaActual.getTime() + k * HORA_MS).toISOString(),
  );
}

/** Un error de la base de dades arriba al client com a 503, i el detall queda al log. */
async function fromDatabase<T>(context: string, query: () => Promise<T>): Promise<T> {
  try {
    return await query();
  } catch (err) {
    console.error(`[punts] ${context}`, err);
    throw new ApiError(
      503,
      'database_unavailable',
      'Ara mateix no es pot llegir el catàleg de punts',
    );
  }
}

export function createPuntsService(
  cache: MapDocumentCache,
  repository: PuntsRepository,
): PuntsService {
  return {
    async getMapDocument(bbox, acceptLanguage, objectiu) {
      const doc = await fromDatabase("no s'ha pogut llegir el catàleg", () =>
        cache.get(acceptLanguage, objectiu),
      );
      return bbox ? { ...doc, geojson: filterByBbox(doc.geojson, bbox) } : doc;
    },

    async getFitxa(id, hores, now = new Date(), acceptLanguage, objectiu) {
      const horaActual = iniciHora(now);
      const finsA = new Date(horaActual.getTime() + (hores + 1) * HORA_MS);
      const [punt, files, valoracio] = await fromDatabase(
        `no s'ha pogut llegir el punt ${id}`,
        () =>
          Promise.all([
            repository.findPublished(id),
            repository.indexHores(id, horaActual, finsA, objectiu),
            repository.valoracioLloc(id),
          ]),
      );
      if (!punt) {
        throw new ApiError(404, 'punt_not_found', `No hi ha cap punt publicat amb id ${id}`);
      }
      return {
        ...puntLocalitzat(punt, acceptLanguage),
        index: splitIndexHores(files, horaActual),
        valoracio,
      };
    },

    async getComparacio(ids, hores, now = new Date(), acceptLanguage) {
      const horaActual = iniciHora(now);
      const finsA = new Date(horaActual.getTime() + (hores + 1) * HORA_MS);
      const [punts, files] = await fromDatabase("no s'han pogut llegir els punts a comparar", () =>
        Promise.all([
          repository.findPublishedMany(ids),
          repository.indexHoresMany(ids, horaActual, finsA),
        ]),
      );
      const perId = new Map(punts.map((punt) => [punt.id, punt]));
      const absents = ids.filter((id) => !perId.has(id));
      if (absents.length > 0) {
        throw new ApiError(
          404,
          'punt_not_found',
          `No hi ha cap punt publicat amb id ${absents.join(', ')}`,
        );
      }
      const eix = eixHores(horaActual, hores);
      const perPuntIHora = new Map(
        files.map(({ puntId, index }) => [`${puntId}/${index.hora}`, index]),
      );
      return {
        hores: eix,
        // Després del 404, tots els ids hi són: `flatMap` només evita l'asserció de no nul.
        punts: ids.flatMap((id) => {
          const punt = perId.get(id);
          if (!punt) return [];
          return [
            {
              ...puntLocalitzat(punt, acceptLanguage),
              index: eix.map((hora) => perPuntIHora.get(`${id}/${hora}`) ?? null),
            },
          ];
        }),
      };
    },

    invalidateMapDocument() {
      cache.invalidate();
    },
  };
}

/**
 * El servei amb la memòria cau per defecte: un document per idioma i objectiu (més el de sense
 * objectiu, TG-273), creat quan es demana. Es regenera en canviar l'hora (l'índex del mapa és el
 * de l'hora en curs), quan el worker acaba una execució i, si no, com a molt cada 5 minuts.
 */
export function createDefaultPuntsService(
  repository: PuntsRepository,
  now: () => number = Date.now,
): PuntsService {
  const caches = new Map<string, MapDocumentCache>();
  return createPuntsService(
    {
      get: (acceptLanguage, objectiu) => {
        // La llista normalitzada és finita (ca/es/en) i conserva les reserves per camp; els
        // objectius, els set de la ruta: com a molt unes desenes de documents.
        const preferencies = idiomesPreferits(acceptLanguage).join(',');
        const clau = `${objectiu ?? 'condicions'}|${preferencies}`;
        let cache = caches.get(clau);
        if (!cache) {
          cache = createContentHashCache(
            async (hora = iniciHora(new Date(now())).getTime()) =>
              buildMapDocument(
                (await repository.listPublished(new Date(hora), objectiu)).map((punt) =>
                  puntLocalitzat(punt, preferencies),
                ),
              ),
            {
              period: (t) => iniciHora(new Date(t)).getTime(),
              version: async () => (await repository.indexVersion()) ?? 'cap',
              now,
              etagKey: objectiu ?? 'condicions',
            },
          );
          caches.set(clau, cache);
        }
        return cache.get();
      },
      // Un canvi del catàleg (TG-174) val per a tots els idiomes i objectius: cap document no es
      // pot quedar amb el punt d'abans.
      invalidate: () => {
        for (const cache of caches.values()) cache.invalidate();
      },
    },
    repository,
  );
}
