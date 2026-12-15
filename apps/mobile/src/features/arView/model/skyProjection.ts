import type { CameraOrientation, SkyDirection } from './deviceOrientation';

const RAD = Math.PI / 180;

/**
 * Camp de visió vertical de la càmera del darrere amb el mòbil dret i la imatge omplint la
 * pantalla (ADR-0040: Expo no el dona). La imatge es retalla pels costats, i l'alt de la pantalla
 * és el costat llarg del sensor.
 */
// ponytail: un valor per plataforma; si el calibratge no n'hi ha prou, un ajust per model.
export const VERTICAL_FOV_DEG = { ios: 66, android: 62 } as const;

export type ScreenSize = { width: number; height: number };

/** On queda un objecte a la pantalla. */
export type ScreenPoint = {
  x: number;
  y: number;
  /** Davant de la càmera i dins de la pantalla, amb el marge. */
  onScreen: boolean;
  /**
   * Cap on s'ha de girar el mòbil per trobar-lo, en graus: 0 amunt, 90 a la dreta, 180 avall i
   * 270 a l'esquerra, com el veu qui mira la pantalla. També val si és darrere.
   */
  arrow: number;
};

/** Marge (en punts) perquè una etiqueta a tocar de la vora no compti com a «a la pantalla». */
const EDGE_MARGIN = 24;

/**
 * Projecció rectilínia (ADR-0040, TG-248): d'alçada i azimut a un punt de la pantalla, amb
 * l'orientació de la càmera (`roll` positiu si la vora de dalt s'inclina cap a la dreta) i el camp
 * de visió vertical. Funció pura: la vista la crida a cada lectura.
 */
export function projectToScreen(
  target: SkyDirection,
  camera: CameraOrientation,
  size: ScreenSize,
  verticalFovDeg: number,
): ScreenPoint {
  const v = unit(target);
  const forward = unit(camera);
  const az = camera.azimuth * RAD;
  // La dreta i el dalt de la càmera abans del `roll`: l'horitzontal cap a la dreta i el seu
  // perpendicular cap amunt (dalt = dreta × davant).
  const right0 = [Math.cos(az), -Math.sin(az), 0] as const;
  const up0 = cross(right0, forward);
  const roll = camera.roll * RAD;
  const right = combine(right0, Math.cos(roll), up0, -Math.sin(roll));
  const up = combine(up0, Math.cos(roll), right0, Math.sin(roll));

  const cx = dot(v, right);
  const cy = dot(v, up);
  const cz = dot(v, forward);
  const focal = size.height / 2 / Math.tan((verticalFovDeg / 2) * RAD);
  const x = size.width / 2 + (focal * cx) / cz;
  const y = size.height / 2 - (focal * cy) / cz;
  const onScreen =
    cz > 0 &&
    x >= EDGE_MARGIN &&
    x <= size.width - EDGE_MARGIN &&
    y >= EDGE_MARGIN &&
    y <= size.height - EDGE_MARGIN;
  // Darrere, s'ha de girar, no aixecar el mòbil: si s'apunta una mica amunt, `cy` és positiu i
  // `atan2` diria «amunt», cap al zenit i de cap per avall. Cap al costat més curt; just darrere,
  // a la dreta.
  const arrow = cz < 0 ? (cx < 0 ? 270 : 90) : normalize(Math.atan2(cx, cy) / RAD);
  return { x, y, onScreen, arrow };
}

export type CompassPoint = 'n' | 'ne' | 'e' | 'se' | 's' | 'so' | 'o' | 'no';

const COMPASS: readonly CompassPoint[] = ['n', 'ne', 'e', 'se', 's', 'so', 'o', 'no'];

/** El punt cardinal o intermedi més proper a un azimut (0 = nord, 90 = est). */
export function compassPoint(azimuth: number): CompassPoint {
  return COMPASS[Math.round(normalize(azimuth) / 45) % 8]!;
}

/** L'alçada arrodonida a 5° per dir-la («a uns 45° d'alçada»), entre 0 i 90. */
export function roundedAltitude(altitude: number): number {
  return Math.min(90, Math.max(0, Math.round(altitude / 5) * 5));
}

export type TurnHint = 'right' | 'left' | 'up' | 'down';

/** La fletxa en paraules: cap a quin costat queda més a prop. */
export function turnHint(arrow: number): TurnHint {
  const angle = normalize(arrow);
  if (angle >= 315 || angle < 45) return 'up';
  if (angle < 135) return 'right';
  if (angle < 225) return 'down';
  return 'left';
}

type Vec = readonly [number, number, number];

/** Vector unitari est, nord, amunt. */
function unit({ azimuth, altitude }: SkyDirection): Vec {
  const az = azimuth * RAD;
  const alt = altitude * RAD;
  return [Math.cos(alt) * Math.sin(az), Math.cos(alt) * Math.cos(az), Math.sin(alt)];
}

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

const combine = (a: Vec, ka: number, b: Vec, kb: number): Vec => [
  a[0] * ka + b[0] * kb,
  a[1] * ka + b[1] * kb,
  a[2] * ka + b[2] * kb,
];

const normalize = (angle: number) => ((angle % 360) + 360) % 360;
