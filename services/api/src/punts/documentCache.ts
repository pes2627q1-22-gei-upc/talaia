import { createHash } from 'node:crypto';

import type { ObjectiuIndex, PuntsMapaGeoJson } from '@talaia/shared';

/** El document del mapa amb la seva versió, que és l'`ETag` (entre cometes). */
export type VersionedMapDocument = { geojson: PuntsMapaGeoJson; etag: string };

/**
 * D'on surt el document i quan es regenera: `createContentHashCache`. N'hi ha un per idioma i per
 * objectiu, més el de sense objectiu (TG-273).
 */
export type MapDocumentCache = {
  get(acceptLanguage?: string, objectiu?: ObjectiuIndex): Promise<VersionedMapDocument>;
  /**
   * Descarta tots els documents: la petició següent el torna a construir. Es crida quan
   * l'administració canvia el catàleg (TG-174), perquè un punt retirat deixi de sortir al mapa al
   * moment.
   */
  invalidate(): void;
};

export type ContentHashCacheOptions = {
  /** Edat màxima del document abans de tornar-lo a construir. */
  ttlMs?: number;
  /**
   * Període de les dades, calculat del rellotge a cada petició sense anar a la BD (l'hora en curs:
   * l'índex del mapa és el d'aquesta hora). Si canvia, el document es regenera al moment, i `load`
   * el rep perquè les dades i el període surtin del mateix rellotge.
   */
  period?: (now: number) => number;
  /**
   * Versió de les dades (ADR-0012): l'última execució del worker. Si canvia, el document es
   * regenera encara que no hagi passat `ttlMs`. Es consulta com a molt cada `checkMs`.
   */
  version?: () => Promise<string>;
  checkMs?: number;
  now?: () => number;
  /**
   * Entra al càlcul de l'`ETag` (TG-273): dos documents iguals de memòries cau diferents (per
   * exemple, dos objectius sense cap índex calculat) no comparteixen `ETag`, i el d'un objectiu no
   * dona mai un 304 en un altre.
   */
  etagKey?: string;
};

export function etagFor(geojson: PuntsMapaGeoJson, key?: string): string {
  const hash = createHash('sha256');
  if (key !== undefined) hash.update(`${key}\n`);
  return `"${hash.update(JSON.stringify(geojson)).digest('base64url')}"`;
}

/**
 * Document en memòria amb un `ETag` calculat del contingut, regenerat cada `ttlMs`, quan canvia
 * el `period` o la `version`, o després d'`invalidate()`.
 * - Les peticions simultànies comparteixen una sola regeneració. Una regeneració començada abans
 *   d'`invalidate()` pot portar les dades d'abans del canvi: no compta, i se'n fa una altra.
 * - Si no es pot llegir la versió, se serveix el document que hi ha fins a `ttlMs`.
 * - Si la regeneració falla i ja hi havia un document, se serveix l'antic i es torna a provar
 *   al cap de `ttlMs`. Si no n'hi havia cap, l'error arriba a qui ha fet la petició.
 */
export function createContentHashCache(
  load: (period: number | undefined) => Promise<PuntsMapaGeoJson>,
  {
    ttlMs = 5 * 60_000,
    period,
    version,
    checkMs = 60_000,
    now = Date.now,
    etagKey,
  }: ContentHashCacheOptions = {},
): MapDocumentCache {
  let current:
    | {
        doc: VersionedMapDocument;
        loadedAt: number;
        checkedAt: number;
        period?: number;
        version?: string;
        /** El valor de `generation` quan va començar la regeneració que l'ha construït. */
        generation: number;
      }
    | undefined;
  let refreshing: Promise<VersionedMapDocument> | undefined;
  /** Puja a cada `invalidate()`: un document d'una generació anterior ja no val. */
  let generation = 0;

  const readVersion = async () => {
    try {
      return await version?.();
    } catch (err) {
      console.error("[punts] no s'ha pogut llegir la versió de l'índex", err);
      return undefined;
    }
  };

  const refresh = async () => {
    const loadedGeneration = generation;
    const loadedPeriod = period?.(now());
    const loadedVersion = await readVersion();
    const geojson = await load(loadedPeriod);
    const doc = { geojson, etag: etagFor(geojson, etagKey) };
    current = {
      doc,
      loadedAt: now(),
      checkedAt: now(),
      period: loadedPeriod,
      version: loadedVersion,
      generation: loadedGeneration,
    };
    return doc;
  };

  /** Si toca, mira si la versió ha canviat des de l'última regeneració. */
  const versionChanged = async () => {
    if (!version || !current || now() - current.checkedAt < checkMs) return false;
    current.checkedAt = now();
    const latest = await readVersion();
    return latest !== undefined && latest !== current.version;
  };

  return {
    async get() {
      if (
        current &&
        now() - current.loadedAt < ttlMs &&
        !(await versionChanged()) &&
        // Després de l'`await`: si l'hora ha canviat o s'ha invalidat mentre es llegia la versió,
        // també es regenera.
        period?.(now()) === current.period &&
        current.generation === generation
      ) {
        return current.doc;
      }
      const regenera = () =>
        (refreshing ??= refresh().finally(() => {
          refreshing = undefined;
        }));
      try {
        const doc = await regenera();
        // Una regeneració començada abans de canviar el període o d'invalidar el document porta
        // les dades d'abans: qui s'hi ha enganxat després en demana una de nova.
        if ((period && period(now()) !== current?.period) || current?.generation !== generation) {
          return await regenera();
        }
        return doc;
      } catch (err) {
        if (!current) throw err;
        console.error("[punts] no s'ha pogut regenerar el document; se serveix l'anterior", err);
        // Com sempre que falla: l'anterior fins a `ttlMs`, també si s'havia invalidat, perquè cada
        // petició no esperi una base de dades caiguda.
        current.loadedAt = now();
        current.generation = generation;
        return current.doc;
      }
    },

    invalidate() {
      generation += 1;
    },
  };
}
