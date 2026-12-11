import type {
  IndexHoraPunt,
  PuntCandidat,
  RecomanacionsRepository,
} from './recomanacionsRepository';

/** Quant duren a la memòria el catàleg i l'índex d'una franja. */
export const TTL_MS = 60_000;
/** Franges de l'índex que es guarden alhora: cada consulta pot demanar-ne una de diferent. */
export const MAX_FRANGES = 50;

export type RecomanacionsMemoria = RecomanacionsRepository & {
  /** Ho descarta tot: es crida quan canvia el catàleg, com el document del mapa (TG-174). */
  invalida(): void;
};

type Punt = { lat: number; lon: number };

/**
 * Distància en línia recta sobre l'el·lipsoide, en metres: la fórmula de la FCC (47 CFR 73.208),
 * feta per a distàncies de fins a 475 km. Dins de Catalunya s'aparta com a molt 55 m de la
 * geodèsica que fa servir PostGIS (5 m a 140 km); l'haversine, que suposa una esfera, centenars.
 */
export function distanciaMetres(a: Punt, b: Punt): number {
  const mitjana = (((a.lat + b.lat) / 2) * Math.PI) / 180;
  const kmPerGrauLat = 111.13209 - 0.56605 * Math.cos(2 * mitjana) + 0.0012 * Math.cos(4 * mitjana);
  const kmPerGrauLon =
    111.41513 * Math.cos(mitjana) -
    0.09455 * Math.cos(3 * mitjana) +
    0.00012 * Math.cos(5 * mitjana);
  return 1000 * Math.hypot(kmPerGrauLat * (a.lat - b.lat), kmPerGrauLon * (a.lon - b.lon));
}

/**
 * RNF02 (TG-224): el repositori de les recomanacions amb el catàleg i l'índex en memòria. Amb un
 * pool de 5 connexions i dues consultes per petició, 40 peticions alhora feien cua i passaven dels
 * 500 ms. El catàleg són unes desenes de punts i l'índex canvia un cop l'hora: es llegeixen com a
 * molt un cop per minut, les peticions simultànies comparteixen la lectura i el radi es calcula aquí.
 *
 * Una lectura que falla no es guarda: l'error arriba a qui l'esperava i la petició següent hi torna.
 */
export function ambMemoria(
  repository: RecomanacionsRepository,
  now: () => number = Date.now,
): RecomanacionsMemoria {
  type Entrada<T> = { caduca: number; valor: Promise<T> };
  const cataleg = new Map<string, Entrada<PuntCandidat[]>>();
  const franges = new Map<string, Entrada<Map<string, IndexHoraPunt[]>>>();

  function llegeix<T>(memoria: Map<string, Entrada<T>>, clau: string, carrega: () => Promise<T>) {
    const actual = memoria.get(clau);
    if (actual && now() < actual.caduca) return actual.valor;
    const entrada = { caduca: now() + TTL_MS, valor: carrega() };
    entrada.valor.catch(() => {
      if (memoria.get(clau) === entrada) memoria.delete(clau);
    });
    // Es treu abans de desar-la perquè l'ordre del `Map` sigui el de lectura: la primera, la més vella.
    memoria.delete(clau);
    memoria.set(clau, entrada);
    const [mesVella] = memoria.keys();
    if (memoria.size > MAX_FRANGES && mesVella !== undefined) memoria.delete(mesVella);
    return entrada.valor;
  }

  // L'origen no importa: la distància es torna a calcular per a cada petició.
  const punts = () =>
    llegeix(cataleg, 'publicats', () => repository.puntsDinsRadi({ lat: 41.4, lon: 2.2 }, null));

  return {
    async puntsDinsRadi(origen, metres) {
      return (await punts())
        .map((punt) => ({ ...punt, distanciaM: distanciaMetres(origen, punt) }))
        .filter((punt) => metres === null || punt.distanciaM <= metres)
        .sort((a, b) => a.distanciaM - b.distanciaM);
    },

    async indexHores(ids, desDe, finsA, objectiu = 'cel_estrellat') {
      if (ids.length === 0) return [];
      const clau = `${objectiu}|${desDe.getTime()}|${finsA.getTime()}`;
      const perPunt = await llegeix(franges, clau, async () => {
        const tots = (await punts()).map((punt) => punt.id);
        const agrupat = new Map<string, IndexHoraPunt[]>();
        for (const fila of await repository.indexHores(tots, desDe, finsA, objectiu)) {
          const files = agrupat.get(fila.puntId);
          if (files) files.push(fila);
          else agrupat.set(fila.puntId, [fila]);
        }
        return agrupat;
      });
      return ids.flatMap((id) => perPunt.get(id) ?? []);
    },

    invalida() {
      cataleg.clear();
      franges.clear();
    },
  };
}
