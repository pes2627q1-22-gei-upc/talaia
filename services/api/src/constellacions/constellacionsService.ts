/**
 * Constel·lacions visibles una nit des d'una ubicació de Catalunya (HU32, TG-209). El càlcul és
 * pur i determinista (`constellacionsVisibles` de `@talaia/index`, Astronomy Engine), sense base de
 * dades ni xarxa: el servei només valida el lloc, tria la nit i desa els resultats en memòria.
 */
import { constellacionsVisibles } from '@talaia/index';
import type { ConstellacionsVisibles } from '@talaia/shared';

import { upcomingNight } from '../index/night';
import { ApiError } from '../middleware/errors';
import { isInCatalonia } from '../visibilitat/catalunya';
import { createLruCache } from '../visibilitat/lruCache';
import { cellaDe } from '../visibilitat/visibilitatService';

export type ConsultaConstellacions = {
  lat: number;
  lon: number;
  /** `YYYY-MM-DD`, el dia del vespre. Per defecte, la nit que toca (`upcomingNight`). */
  nit?: string;
};

export type ConstellacionsService = {
  getVisibles(consulta: ConsultaConstellacions): Promise<ConstellacionsVisibles>;
};

/** Combinacions de cel·la i nit que es guarden: cada càlcul en fa uns 35 ms. */
export const MAX_ENTRADES_CACHE = 1_000;
/**
 * Les nits que es poden demanar, relatives a la que toca: de l'anterior a un any vista. Cada nit
 * nova costa uns 35 ms de CPU; sense aquest marge, qualsevol podria demanar nits del 2000 al 2100
 * i saltar-se la memòria cau.
 */
export const NITS_ENRERE = 1;
export const NITS_ENDAVANT = 366;
/** El resultat d'una cel·la i una nit no canvia: es guarda un dia, només per no créixer sense límit. */
const VIGENCIA_MS = 86_400_000;

export function createConstellacionsService({
  now = () => new Date(),
  maxEntrades = MAX_ENTRADES_CACHE,
}: { now?: () => Date; maxEntrades?: number } = {}): ConstellacionsService {
  const cache = createLruCache<ConstellacionsVisibles>({
    maxEntries: maxEntrades,
    now: () => now().getTime(),
  });

  return {
    async getVisibles({ lat, lon, nit }) {
      if (!isInCatalonia(lat, lon)) {
        throw new ApiError(
          422,
          'fora_de_catalunya',
          'Aquesta ubicació és fora de Catalunya: Talaia només calcula el cel dins de Catalunya',
        );
      }
      const actual = upcomingNight(now());
      const quina = nit ?? actual;
      const [primera, darrera] = [sumaDies(actual, -NITS_ENRERE), sumaDies(actual, NITS_ENDAVANT)];
      if (quina < primera || quina > darrera) {
        throw new ApiError(
          400,
          'validation_error',
          `nit ha de ser entre el ${primera} i el ${darrera} (de la nit anterior a un any vista)`,
        );
      }
      const cella = cellaDe(lat, lon);
      const { value } = await cache.get(`${cella.lat},${cella.lon},${quina}`, async () => ({
        value: { ...cella, ...constellacionsVisibles(cella, quina) },
        expiresAt: now().getTime() + VIGENCIA_MS,
      }));
      return value;
    },
  };
}

/** `YYYY-MM-DD` més (o menys) uns quants dies, en el calendari. */
function sumaDies(dia: string, dies: number): string {
  const data = new Date(`${dia}T00:00:00Z`);
  data.setUTCDate(data.getUTCDate() + dies);
  return data.toISOString().slice(0, 10);
}
