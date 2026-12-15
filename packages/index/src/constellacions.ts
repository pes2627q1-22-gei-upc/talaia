/**
 * Constel·lacions visibles una nit des d'un lloc (HU32, TG-209). Codi pur amb Astronomy Engine,
 * sense xarxa ni base de dades.
 *
 * Cada constel·lació es representa pel seu **centre**: la mitjana dels vectors unitaris de la
 * seva àrea del cel, segons els límits oficials de la IAU (Delporte 1930) que porta Astronomy
 * Engine (`Constellation`). `centresConstellacions` el calcula mostrejant l'esfera, i
 * `scripts/genera-centres-constellacions.ts` en desa el resultat a `centresConstellacions.ts`
 * perquè no s'hagi de recalcular a cada arrencada.
 *
 * Una constel·lació és visible si el centre arriba a `ALCADA_MINIMA_VISIBLE` durant la foscor
 * (Sol per sota de −12°). Les coordenades són J2000; per passar-les a l'horitzó del lloc,
 * `Rotation_EQJ_HOR` ja hi aplica la precessió i la nutació de la data.
 */
import type { ConstellacioVisible, ConstellacionsVisibles } from '@talaia/shared';
import {
  Constellation,
  HorizonFromVector,
  MakeTime,
  Observer,
  RotateVector,
  Rotation_EQJ_HOR,
  Vector,
} from 'astronomy-engine';

import { nitAstronomica, type LlocObservacio } from './astronomia';
import { CENTRES_CONSTELLACIONS } from './centresConstellacions';

/** El centre d'una constel·lació, en coordenades equatorials J2000. */
export type CentreConstellacio = {
  /** Abreviatura de la IAU (`Ori`). */
  codi: string;
  /** Nom oficial en llatí (`Orion`). */
  nomLlati: string;
  /** Ascensió recta del centre, en hores (0–24). */
  ra: number;
  /** Declinació del centre, en graus. */
  dec: number;
  /** Declinació mínima i màxima de l'àrea: diu si una part de la constel·lació arriba a sortir. */
  decMin: number;
  decMax: number;
  /** Àrea, en graus quadrats (la IAU en dona 41.253 per a tot el cel). */
  area: number;
};

/**
 * Alçada del centre a partir de la qual una constel·lació compta com a visible. Amb el centre a
 * 12°, la meitat de la constel·lació és més amunt i les estrelles brillants es destrien de la
 * calitja de l'horitzó. És el llindar que deixa dins l'Escorpió i el Sagitari a l'estiu des de tot
 * Catalunya (els centres hi arriben a 15–16°), i fora les que només treuen el cap, com el Llop o la
 * Corona Austral (6–7°).
 */
export const ALCADA_MINIMA_VISIBLE = 12;

/** Cada quants minuts es mostreja la foscor: a 10 minuts, l'alçada màxima es desvia menys de 0,1°. */
export const PAS_MOSTREIG_MIN = 10;

/**
 * Els noms que Astronomy Engine escriu diferent de la llista oficial de la IAU
 * (https://www.iau.org/public/themes/constellations/).
 */
const NOMS_IAU: Readonly<Record<string, string>> = {
  Ant: 'Antlia',
  Boo: 'Boötes',
  Cam: 'Camelopardalis',
  PsA: 'Piscis Austrinus',
};

/** Per a Astronomy Engine, qualsevol opció falsa vol dir alçada geomètrica, sense refracció. */
const SENSE_REFRACCIO = '';
const GRAUS_QUADRATS_ESFERA = 129_600 / Math.PI;
const RAD = Math.PI / 180;
const arrodoneix = (valor: number, decimals: number): number =>
  Math.round(valor * 10 ** decimals) / 10 ** decimals;

/**
 * El centre de cada una de les 88 constel·lacions a partir dels límits de la IAU: mostreja
 * l'esfera amb una espiral de Fibonacci (punts repartits per igual àrea), assigna cada punt a la
 * seva constel·lació i en fa la mitjana dels vectors. Amb 200.000 mostres (l'script), el centre es
 * desvia menys de 0,1° i l'àrea, menys del 0,5 %. Ordenats pel codi.
 *
 * Serpens és l'única constel·lació partida en dues (Caput i Cauda): el seu centre cau entre les
 * dues parts, a Ophiuchus, i serveix igualment per a l'alçada.
 */
export function centresConstellacions(mostres: number): CentreConstellacio[] {
  if (!Number.isInteger(mostres) || mostres < 1000) {
    throw new RangeError(`mostres ha de ser un enter de 1000 o més (rebut: ${mostres})`);
  }
  const angleAuri = Math.PI * (3 - Math.sqrt(5));
  const acumulats = new Map<
    string,
    { nom: string; x: number; y: number; z: number; n: number; decMin: number; decMax: number }
  >();
  for (let i = 0; i < mostres; i++) {
    const z = 1 - (2 * (i + 0.5)) / mostres;
    const r = Math.sqrt(1 - z * z);
    const x = r * Math.cos(angleAuri * i);
    const y = r * Math.sin(angleAuri * i);
    const dec = Math.asin(z) / RAD;
    const ra = ((Math.atan2(y, x) * 12) / Math.PI + 24) % 24;
    const { symbol, name } = Constellation(ra, dec);
    const a = acumulats.get(symbol) ?? {
      nom: name,
      x: 0,
      y: 0,
      z: 0,
      n: 0,
      decMin: 90,
      decMax: -90,
    };
    a.x += x;
    a.y += y;
    a.z += z;
    a.n += 1;
    a.decMin = Math.min(a.decMin, dec);
    a.decMax = Math.max(a.decMax, dec);
    acumulats.set(symbol, a);
  }
  return [...acumulats.entries()]
    .map(([codi, a]) => {
      const modul = Math.hypot(a.x, a.y, a.z);
      return {
        codi,
        nomLlati: NOMS_IAU[codi] ?? a.nom,
        ra: arrodoneix(((Math.atan2(a.y, a.x) * 12) / Math.PI + 24) % 24, 3),
        dec: arrodoneix(Math.asin(a.z / modul) / RAD, 2),
        decMin: arrodoneix(a.decMin, 1),
        decMax: arrodoneix(a.decMax, 1),
        area: Math.round((a.n / mostres) * GRAUS_QUADRATS_ESFERA),
      };
    })
    .sort((a, b) => a.codi.localeCompare(b.codi));
}

/** Vector unitari J2000 d'un centre, per rotar-lo a l'horitzó de cada instant. */
function vectorDe({ ra, dec }: Pick<CentreConstellacio, 'ra' | 'dec'>, data: Date): Vector {
  const alfa = ra * 15 * RAD;
  const delta = dec * RAD;
  return new Vector(
    Math.cos(delta) * Math.cos(alfa),
    Math.cos(delta) * Math.sin(alfa),
    Math.sin(delta),
    MakeTime(data),
  );
}

/**
 * Les constel·lacions que es veuen la nit que comença el vespre de `nit` (`YYYY-MM-DD`) des d'un
 * lloc: les que tenen el centre a `alcadaMinima` graus o més en algun moment de la foscor (del
 * final del crepuscle nàutic al començament del de l'endemà), amb l'alçada més gran, l'azimut i
 * l'hora d'aquell moment, i les franges en què són prou altes (`visibleDes`/`visibleFins` és la que
 * conté l'hora de la màxima). De la més alta a la més baixa.
 *
 * L'alçada és geomètrica (sense refracció), com la del Sol i la Lluna d'`astronomia.ts`. Si el Sol
 * no arriba a −12° (a latituds altes a l'estiu), la foscor és de la posta a la sortida del Sol.
 */
export function constellacionsVisibles(
  lloc: LlocObservacio,
  nit: string,
  {
    alcadaMinima = ALCADA_MINIMA_VISIBLE,
    centres = CENTRES_CONSTELLACIONS,
  }: { alcadaMinima?: number; centres?: readonly CentreConstellacio[] } = {},
): Omit<ConstellacionsVisibles, 'lat' | 'lon'> {
  const nitAstro = nitAstronomica(lloc, nit);
  const inici = Date.parse(nitAstro.fiCrepuscleNautic ?? nitAstro.postaSol);
  const fi = Date.parse(nitAstro.iniciCrepuscleNautic ?? nitAstro.sortidaSol);
  const pas = PAS_MOSTREIG_MIN * 60_000;
  const instants: Date[] = [];
  for (let t = inici; t < fi; t += pas) instants.push(new Date(t));
  instants.push(new Date(fi));

  const observer = new Observer(lloc.lat, lloc.lon, lloc.altitud ?? 0);
  const mostres = instants.map((data) => ({
    data,
    rotacio: Rotation_EQJ_HOR(MakeTime(data), observer),
  }));

  const constellacions: ConstellacioVisible[] = [];
  for (const centre of centres) {
    let millor = { alcada: -90, azimut: 0, i: 0 };
    const alcades = mostres.map(({ data, rotacio }, i) => {
      const { lat: alcada, lon: azimut } = HorizonFromVector(
        RotateVector(rotacio, vectorDe(centre, data)),
        SENSE_REFRACCIO,
      );
      if (alcada > millor.alcada) millor = { alcada, azimut, i };
      return alcada;
    });
    const trams = tramsPerSobre(alcades, alcadaMinima);
    // La màxima passa del llindar si n'hi ha cap que en passi, i per tant és dins d'un tram.
    const principal = trams.find(([des, fins]) => des <= millor.i && millor.i <= fins);
    if (!principal) continue;
    const iso = (i: number) => arrodoneixAlMinut(instants[i] ?? new Date(fi));
    constellacions.push({
      codi: centre.codi,
      nomLlati: centre.nomLlati,
      alcadaMaxima: arrodoneix(millor.alcada, 1),
      azimut: arrodoneix(millor.azimut, 1),
      horaMaxima: iso(millor.i),
      visibleDes: iso(principal[0]),
      visibleFins: iso(principal[1]),
      franges: trams.map(([des, fins]) => ({ des: iso(des), fins: iso(fins) })),
    });
  }
  constellacions.sort((a, b) => b.alcadaMaxima - a.alcadaMaxima || a.codi.localeCompare(b.codi));

  return {
    nit,
    foscor: { inici: arrodoneixAlMinut(new Date(inici)), fi: arrodoneixAlMinut(new Date(fi)) },
    alcadaMinima,
    constellacions,
  };
}

/**
 * Els trams continus (índexs del primer i de l'últim instant) en què l'alçada és `minima` o més.
 * Una constel·lació a prop del pol pot pondre's a mitja nit i tornar a sortir abans de l'alba: la
 * Lira, al Montsec el desembre, és alta al vespre i a la matinada, però a la 01:13 UTC és sota
 * l'horitzó.
 */
export function tramsPerSobre(alcades: readonly number[], minima: number): [number, number][] {
  const trams: [number, number][] = [];
  let inici = -1;
  alcades.forEach((alcada, i) => {
    if (alcada >= minima) {
      if (inici < 0) inici = i;
    } else if (inici >= 0) {
      trams.push([inici, i - 1]);
      inici = -1;
    }
  });
  if (inici >= 0) trams.push([inici, alcades.length - 1]);
  return trams;
}

function arrodoneixAlMinut(data: Date): string {
  return new Date(Math.round(data.getTime() / 60_000) * 60_000).toISOString();
}

/**
 * Alçada del centre a partir de la qual una constel·lació triada es veu sencera i ben amunt: el
 * factor d'alçada de les recomanacions per a una constel·lació (HU34, TG-212) hi val 1.
 */
export const ALCADA_PLENA_RECOMANACIO = 30;

/**
 * Factor d'alçada de la constel·lació triada (HU34, TG-212, ADR-0041): 0 per sota
 * d'`ALCADA_MINIMA_VISIBLE` (12°), 1 a partir d'`ALCADA_PLENA_RECOMANACIO` (30°) i en línia recta
 * entremig. Multiplica l'índex de l'objectiu `constellacions` de cada punt i hora.
 */
export function factorAlcadaConstellacio(alcada: number): number {
  const fraccio =
    (alcada - ALCADA_MINIMA_VISIBLE) / (ALCADA_PLENA_RECOMANACIO - ALCADA_MINIMA_VISIBLE);
  return Math.min(1, Math.max(0, fraccio));
}

/** El centre d'una constel·lació pel codi de la IAU (`Ori`, `UMa`…), o `undefined`. */
export function centreConstellacio(
  codi: string,
  centres: readonly CentreConstellacio[] = CENTRES_CONSTELLACIONS,
): CentreConstellacio | undefined {
  return centres.find((c) => c.codi === codi);
}
