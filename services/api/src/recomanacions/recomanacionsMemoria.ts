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

const A = 6_378_137;
const F = 1 / 298.257223563;
const B = A * (1 - F);
const RADI_MITJA = 6_371_008.8;
const RAD = Math.PI / 180;

/**
 * Distància en metres sobre l'el·lipsoide WGS84, el de la `geography` de PostGIS: la fórmula
 * inversa de Vincenty, que hi coincideix per sota del mil·límetre. Perquè el radi deixi fora o dins
 * exactament els mateixos punts que `st_dwithin`. Amb dos punts gairebé als antípodes la iteració no
 * convergeix i es fa servir l'esfera: a 20.000 km cap punt no és a la vora d'un radi de 461 km.
 */
export function distanciaMetres(a: Punt, b: Punt): number {
  const L = (b.lon - a.lon) * RAD;
  const U1 = Math.atan((1 - F) * Math.tan(a.lat * RAD));
  const U2 = Math.atan((1 - F) * Math.tan(b.lat * RAD));
  const [sinU1, cosU1, sinU2, cosU2] = [Math.sin(U1), Math.cos(U1), Math.sin(U2), Math.cos(U2)];
  let lambda = L;
  for (let i = 0; i < 200; i += 1) {
    const [sinL, cosL] = [Math.sin(lambda), Math.cos(lambda)];
    const sinSigma = Math.hypot(cosU2 * sinL, cosU1 * sinU2 - sinU1 * cosU2 * cosL);
    if (sinSigma === 0) return 0;
    const cosSigma = sinU1 * sinU2 + cosU1 * cosU2 * cosL;
    const sigma = Math.atan2(sinSigma, cosSigma);
    const sinAlpha = (cosU1 * cosU2 * sinL) / sinSigma;
    const cos2Alpha = 1 - sinAlpha * sinAlpha;
    // A l'equador cos²α és 0 i el terme no hi compta.
    const cos2SigmaM = cos2Alpha === 0 ? 0 : cosSigma - (2 * sinU1 * sinU2) / cos2Alpha;
    const C = (F / 16) * cos2Alpha * (4 + F * (4 - 3 * cos2Alpha));
    const anterior = lambda;
    lambda =
      L +
      (1 - C) *
        F *
        sinAlpha *
        (sigma + C * sinSigma * (cos2SigmaM + C * cosSigma * (2 * cos2SigmaM ** 2 - 1)));
    if (Math.abs(lambda - anterior) < 1e-12) {
      const u2 = (cos2Alpha * (A * A - B * B)) / (B * B);
      const k = 1 + (u2 / 16384) * (4096 + u2 * (-768 + u2 * (320 - 175 * u2)));
      const e = (u2 / 1024) * (256 + u2 * (-128 + u2 * (74 - 47 * u2)));
      const deltaSigma =
        e *
        sinSigma *
        (cos2SigmaM +
          (e / 4) *
            (cosSigma * (2 * cos2SigmaM ** 2 - 1) -
              (e / 6) * cos2SigmaM * (4 * sinSigma ** 2 - 3) * (4 * cos2SigmaM ** 2 - 3)));
      return B * k * (sigma - deltaSigma);
    }
  }
  const h =
    Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(L / 2) ** 2;
  return 2 * RADI_MITJA * Math.asin(Math.min(1, Math.sqrt(h)));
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
