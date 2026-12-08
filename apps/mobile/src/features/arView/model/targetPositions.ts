/**
 * On és cada objectiu de la vista «Apunta al cel» (HU46, TG-245, ADR-0040 punt 2): l'azimut i
 * l'alçada de la Lluna, dels planetes, dels radiants de les pluges d'estels i dels centres de les
 * constel·lacions, vistos des d'un lloc en un instant. Codi pur amb Astronomy Engine, sense React
 * ni xarxa: la ubicació no surt del mòbil.
 *
 * Les alçades són aparents (amb la refracció «normal» d'Astronomy Engine), perquè la vista dibuixa
 * on es veu l'objectiu, no on és geomètricament. Prop de l'horitzó la diferència és de ~0,5°, i a
 * més de 10° d'alçada, de menys de 0,1°.
 */
import {
  Body,
  Equator,
  Horizon,
  HorizonFromVector,
  MakeTime,
  Observer,
  RotateVector,
  Rotation_EQJ_HOR,
  Vector,
  type AstroTime,
  type RotationMatrix,
} from 'astronomy-engine';
// Només les dades (88 centres J2000 de la IAU, TG-209): el barril de `@talaia/index` també porta el
// client d'Open-Meteo i zod, que l'app no fa servir.
import { CENTRES_CONSTELLACIONS } from '@talaia/index/src/centresConstellacions';

/**
 * Un punt del cel vist des del lloc de l'usuari, en graus. És el sistema que fan servir també
 * l'orientació del mòbil (TG-244) i la projecció a la pantalla (TG-248).
 */
export type HorizontalPosition = {
  /** De 0 a 360 (sense arribar-hi), des del nord real en sentit horari: 90 est, 180 sud, 270 oest. */
  azimuth: number;
  /** De −90 a 90, aparent (amb refracció). Negativa: sota l'horitzó. */
  altitude: number;
};

/** On és l'usuari: la ubicació del mòbil o la del punt del pla. */
export type SkyLocation = {
  lat: number;
  lon: number;
  /** Metres sobre el nivell del mar; sense, compta com a 0 (canvia la Lluna menys de 0,01°). */
  elevation?: number | null;
};

/** Els planetes que es veuen a ull nu, de Mercuri a Saturn. */
export const NAKED_EYE_PLANETS = [
  Body.Mercury,
  Body.Venus,
  Body.Mars,
  Body.Jupiter,
  Body.Saturn,
] as const;
export type NakedEyePlanet = (typeof NAKED_EYE_PLANETS)[number];

/**
 * Un objectiu de la vista, com a dades. La Lluna i els planetes es calculen pel cos; el radiant
 * d'una pluja ve de l'esdeveniment (`radiant_maxim`, J2000 en graus), i una constel·lació, pel
 * codi de la IAU (`ConstellacioVisible.codi`).
 */
export type SkyTarget =
  | { kind: 'moon' }
  | { kind: 'planet'; body: NakedEyePlanet }
  | {
      kind: 'radiant';
      /** Identificador estable (l'id de l'esdeveniment, per exemple): la clau del resultat. */
      key: string;
      /** Ascensió recta i declinació J2000, en graus. */
      ra: number;
      dec: number;
      /** El nom que ensenya la vista (el de l'esdeveniment), si en té. */
      name?: string;
    }
  | { kind: 'constellation'; code: string };

export type SkyTargetKind = SkyTarget['kind'];

/** Un objectiu ja situat al cel. */
export type TargetPosition = HorizontalPosition & {
  /**
   * Clau del nom: `moon`, el cos en minúscules (`venus`), la `key` del radiant o el codi IAU de
   * la constel·lació (`Ori`). La vista la tradueix.
   */
  key: string;
  kind: SkyTargetKind;
  /** El nom que ja ve amb les dades: el del radiant o el llatí de la constel·lació. */
  name?: string;
  /** Si el centre és per sobre de l'horitzó astronòmic (alçada aparent > 0). */
  aboveHorizon: boolean;
};

/** La Lluna i els cinc planetes a ull nu, en aquest ordre. */
export const DEFAULT_TARGETS: readonly SkyTarget[] = [
  { kind: 'moon' },
  ...NAKED_EYE_PLANETS.map((body): SkyTarget => ({ kind: 'planet', body })),
];

/** La Lluna, els planetes i, darrere, els radiants i les constel·lacions que demani la vista. */
export const defaultTargets = (extra: readonly SkyTarget[] = []): SkyTarget[] => [
  ...DEFAULT_TARGETS,
  ...extra,
];

/** La refracció estàndard d'Astronomy Engine (10 °C, 1.010 hPa). */
const REFRACTION = 'normal';
const RAD = Math.PI / 180;
const HOURS_TO_DEG = 15;
const CONSTELLATIONS = new Map(CENTRES_CONSTELLACIONS.map((centre) => [centre.codi, centre]));

/** A [0, 360): l'azimut de 360 és el nord, 0. */
const normalizeAzimuth = (azimuth: number): number => ((azimuth % 360) + 360) % 360;

/** El que es calcula una sola vegada per a tota la llista: l'instant, el lloc i la rotació. */
type Context = { time: AstroTime; observer: Observer; eqjToHor: () => RotationMatrix };

function context(location: SkyLocation, date: Date): Context {
  const time = MakeTime(date);
  const observer = new Observer(location.lat, location.lon, location.elevation ?? 0);
  let rotation: RotationMatrix | undefined;
  return { time, observer, eqjToHor: () => (rotation ??= Rotation_EQJ_HOR(time, observer)) };
}

/**
 * Un cos del sistema solar: coordenades equatorials de la data, topocèntriques i amb aberració
 * (`Equator(…, true, true)`), que és el que demana `Horizon`.
 */
function bodyPosition(body: Body, { time, observer }: Context): HorizontalPosition {
  const { ra, dec } = Equator(body, time, observer, true, true);
  const { azimuth, altitude } = Horizon(time, observer, ra, dec, REFRACTION);
  return { azimuth: normalizeAzimuth(azimuth), altitude };
}

/**
 * Un punt fix del cel en J2000 (graus). `Rotation_EQJ_HOR` hi aplica la precessió i la nutació
 * fins a la data: el pol J2000 ja s'ha mogut ~0,36° el 2026, i sense això l'error creixeria
 * ~0,014° l'any. No hi aplica l'aberració anual (≤ 20,5″) ni el moviment propi, que són molt per
 * sota dels 10° del criteri d'acceptació.
 */
function fixedPosition(raDeg: number, decDeg: number, ctx: Context): HorizontalPosition {
  const cosDec = Math.cos(decDeg * RAD);
  const j2000 = new Vector(
    cosDec * Math.cos(raDeg * RAD),
    cosDec * Math.sin(raDeg * RAD),
    Math.sin(decDeg * RAD),
    ctx.time,
  );
  const { lat, lon } = HorizonFromVector(RotateVector(ctx.eqjToHor(), j2000), REFRACTION);
  return { azimuth: normalizeAzimuth(lon), altitude: lat };
}

const withHorizon = (
  position: HorizontalPosition,
  rest: Omit<TargetPosition, keyof HorizontalPosition | 'aboveHorizon'>,
): TargetPosition => ({ ...rest, ...position, aboveHorizon: position.altitude > 0 });

function locate(target: SkyTarget, ctx: Context): TargetPosition | undefined {
  switch (target.kind) {
    case 'moon':
      return withHorizon(bodyPosition(Body.Moon, ctx), { key: 'moon', kind: 'moon' });
    case 'planet':
      return withHorizon(bodyPosition(target.body, ctx), {
        key: target.body.toLowerCase(),
        kind: 'planet',
      });
    case 'radiant':
      return withHorizon(fixedPosition(target.ra, target.dec, ctx), {
        key: target.key,
        kind: 'radiant',
        ...(target.name === undefined ? {} : { name: target.name }),
      });
    case 'constellation': {
      const centre = CONSTELLATIONS.get(target.code);
      if (!centre) return undefined;
      // Els centres tenen l'ascensió recta en hores.
      return withHorizon(fixedPosition(centre.ra * HOURS_TO_DEG, centre.dec, ctx), {
        key: centre.codi,
        kind: 'constellation',
        name: centre.nomLlati,
      });
    }
  }
}

/** On és un objectiu des de `location` a `date`. Una constel·lació que no existeix dona `undefined`. */
export const targetPosition = (
  target: SkyTarget,
  location: SkyLocation,
  date: Date,
): TargetPosition | undefined => locate(target, context(location, date));

/** On són tots els objectius, en el mateix ordre; els que no es poden situar no hi surten. */
export function targetPositions(
  targets: readonly SkyTarget[],
  location: SkyLocation,
  date: Date,
): TargetPosition[] {
  const ctx = context(location, date);
  return targets.flatMap((target) => locate(target, ctx) ?? []);
}
