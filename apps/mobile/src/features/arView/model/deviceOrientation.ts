import { headingDelta } from '@/features/map/headingFilter';

/**
 * Orientació de la càmera del darrere (TG-244, ADR-0040 punt 1). Codi pur, sense React.
 *
 * Convencions de tot el mòdul:
 * - Angles de sortida en **graus**. Azimut des del nord en sentit horari (0 = N, 90 = E), a
 *   [0, 360). Alçada sobre l'horitzó, a [-90, 90]. Inclinació (`roll`) a (-180, 180].
 * - Eixos del mòbil (els de `DeviceMotion` i del W3C): +X cap a la vora dreta, +Y cap a la vora de
 *   dalt (en vertical), +Z surt de la pantalla cap a l'usuari. La càmera del darrere mira cap a -Z.
 * - La rotació de `DeviceMotion` (`alpha`, `beta`, `gamma`, en **radiants**) és la de les dues
 *   plataformes: R = Rz(alpha) · Rx(beta) · Ry(gamma), que passa un vector del mòbil al marc del
 *   món del sensor (Z cap amunt). A Android ve de `TYPE_ROTATION_VECTOR` amb `getOrientation`
 *   (`alpha = -azimut`, `beta = -pitch`, `gamma = roll`): X = est, Y = nord magnètic. A iOS és el
 *   `yaw`, `pitch` i `roll` de `CMAttitude` amb `xMagneticNorthZVertical`: X = nord magnètic,
 *   Y = oest. En totes dues, `beta` va de -90° a 90° i `gamma` de -180° a 180°; la matriu és la
 *   mateixa encara que una postura es pugui escriure amb dos trios d'angles.
 * - Per això l'azimut del marc del sensor no és el de la brúixola: hi ha un desfasament fix per
 *   plataforma (`MOTION_FRAME_NORTH_OFFSET`) que el rumb de `watchHeadingAsync` corregeix.
 */

export type Vec3 = readonly [x: number, y: number, z: number];

/** `DeviceMotionMeasurement.rotation`, en radiants. */
export type MotionRotation = { alpha: number; beta: number; gamma: number };

/**
 * Una direcció del cel, en graus: azimut des del nord real i alçada sobre l'horitzó. Té la mateixa
 * forma que la posició dels objectius (TG-245), perquè la projecció (TG-248) les combini.
 */
export type SkyDirection = { azimuth: number; altitude: number };

/**
 * Cap on mira la càmera del darrere. `roll` és el gir de la imatge al voltant de l'eix de la
 * càmera: 0 amb el mòbil dret (la vora de dalt cap al cel), positiu si la vora de dalt s'inclina
 * cap a la dreta (gir horari tal com ho veu qui mira la pantalla).
 */
export type CameraOrientation = SkyDirection & { roll: number };

/** `LocationHeadingObject` de `watchHeadingAsync`. */
export type HeadingReading = { trueHeading: number; magHeading: number; accuracy: number };

/** Respecte de quin nord és l'azimut: el real necessita el permís de localització. */
export type NorthReference = 'true' | 'magnetic';

/** Correcció del calibratge manual, en graus. Se suma a la lectura dels sensors. */
export type CalibrationOffset = { azimuth: number; altitude: number };

const DEG = 180 / Math.PI;
const RAD = Math.PI / 180;

/**
 * Azimut de la brúixola menys l'azimut al marc del sensor (`azimutMarc`, vegeu `cameraPose`),
 * abans de cap lectura del rumb. Android: X = est, Y = nord → 0. iOS: X = nord, Y = oest → el
 * nord queda a 90° del marc → -90. Hipòtesi a confirmar al mòbil; el rumb la corregeix sol.
 */
export const MOTION_FRAME_NORTH_OFFSET = { ios: -90, android: 0 } as const;

/**
 * El rumb de la brúixola és el de la vora de dalt del mòbil projectada a l'horitzó, i només val
 * si la vora de dalt no és gaire vertical: a Android, l'azimut de `getOrientation` es torna
 * soroll quan el mòbil és dret, i iOS, amb el mòbil dret, passa a donar el rumb de la càmera.
 * Per això només es fa servir amb la vora de dalt a menys de 45° de l'horitzó.
 */
const MIN_TOP_HORIZONTAL = Math.cos(45 * RAD);

/** Constant de temps del suavitzat de la rotació (giroscopi, poc soroll: només el pols). */
export const MOTION_SMOOTHING_MS = 80;
/** Constant de temps del desfasament del rumb: la brúixola és sorollosa i el desfasament, fix. */
export const HEADING_OFFSET_SMOOTHING_MS = 2000;

export function normalizeDegrees(angle: number) {
  const value = angle % 360;
  return value < 0 ? value + 360 : value + 0;
}

/** Pes d'una lectura nova en una mitjana exponencial que depèn del temps, no del ritme del sensor. */
export function smoothingWeight(elapsedMs: number, timeConstantMs: number) {
  return 1 - Math.exp(-Math.max(elapsedMs, 0) / timeConstantMs);
}

function dot(a: Vec3, b: Vec3) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function normalize(v: Vec3): Vec3 | null {
  const length = Math.hypot(v[0], v[1], v[2]);
  return length > 1e-9 ? [v[0] / length, v[1] / length, v[2] / length] : null;
}

/**
 * La vora de dalt (+Y) i la direcció de la càmera del darrere (-Z) del mòbil al marc del món del
 * sensor: les columnes 1 i 2 (canviada de signe) de R = Rz(alpha) · Rx(beta) · Ry(gamma).
 */
export function deviceAxes({ alpha, beta, gamma }: MotionRotation): { forward: Vec3; top: Vec3 } {
  const [ca, sa] = [Math.cos(alpha), Math.sin(alpha)];
  const [cb, sb] = [Math.cos(beta), Math.sin(beta)];
  const [cg, sg] = [Math.cos(gamma), Math.sin(gamma)];
  return {
    top: [-sa * cb, ca * cb, sb],
    forward: [-(ca * sg + sa * sb * cg), -(sa * sg - ca * sb * cg), -(cb * cg)],
  };
}

/**
 * Azimut (al marc del sensor), alçada i inclinació de la càmera a partir dels seus eixos.
 *
 * L'alçada és l'asin de la component vertical de la direcció de la càmera. La inclinació compara
 * la vora de dalt amb el «dalt» de la imatge (la vertical projectada al pla de la imatge, ⟂ a la
 * càmera) i la «dreta» (càmera × dalt). Quan la càmera mira just al zenit o al nadir, l'azimut no
 * està definit i surt del soroll, però la inclinació es calcula amb el mateix azimut i el trio
 * continua descrivint bé la postura.
 */
export function cameraPose(forward: Vec3, top: Vec3): CameraOrientation {
  const azimuth = Math.atan2(forward[0], forward[1]);
  const altitude = Math.atan2(forward[2], Math.hypot(forward[0], forward[1]));
  const [sinAz, cosAz] = [Math.sin(azimuth), Math.cos(azimuth)];
  const [sinAlt, cosAlt] = [Math.sin(altitude), Math.cos(altitude)];
  const up: Vec3 = [-sinAlt * sinAz, -sinAlt * cosAz, cosAlt];
  const right: Vec3 = [cosAz, -sinAz, 0];
  const roll = Math.atan2(dot(top, right), dot(top, up)) * DEG;
  return {
    azimuth: normalizeDegrees(azimuth * DEG),
    altitude: altitude * DEG,
    roll: roll === -180 ? 180 : roll + 0,
  };
}

/**
 * El rumb d'una lectura de `watchHeadingAsync`. Sense permís de localització, `trueHeading` és -1
 * i es fa servir el magnètic. `null` si la lectura no val.
 */
export function headingFromReading({
  trueHeading,
  magHeading,
}: HeadingReading): { heading: number; north: NorthReference } | null {
  if (Number.isFinite(trueHeading) && trueHeading >= 0) {
    return { heading: normalizeDegrees(trueHeading), north: 'true' };
  }
  if (Number.isFinite(magHeading) && magHeading >= 0) {
    return { heading: normalizeDegrees(magHeading), north: 'magnetic' };
  }
  return null;
}

/**
 * Precisió de la brúixola (0–3, la mateixa escala a iOS i a Android). Amb 0 o 1 (més de 35° de
 * dubte a iOS), la vista ha de demanar moure el mòbil fent un vuit.
 */
export function isLowAccuracy(accuracy: number) {
  return !(accuracy >= 2);
}

/**
 * Desfasament entre el rumb de la brúixola i el marc del sensor que en dona una lectura: el rumb
 * menys l'azimut de la vora de dalt al marc. Pesa més com més plana és la vora de dalt, i `null`
 * si és massa vertical per fer-ne cas (vegeu `MIN_TOP_HORIZONTAL`).
 */
export function headingOffsetSample(
  top: Vec3,
  heading: number,
): { offset: number; weight: number } | null {
  const horizontal = Math.hypot(top[0], top[1]);
  if (horizontal < MIN_TOP_HORIZONTAL) return null;
  const topAzimuth = Math.atan2(top[0], top[1]) * DEG;
  return {
    offset: normalizeDegrees(heading - topAzimuth),
    weight: Math.min((horizontal - MIN_TOP_HORIZONTAL) / (1 - MIN_TOP_HORIZONTAL), 1),
  };
}

/**
 * Mitjana exponencial d'un angle sobre el vector unitari, de manera que de 359° a 1° passa per 0°
 * i no per 180°.
 */
export function smoothAngle(previous: number | null, next: number, weight: number) {
  if (previous === null) return normalizeDegrees(next);
  const x = (1 - weight) * Math.cos(previous * RAD) + weight * Math.cos(next * RAD);
  const y = (1 - weight) * Math.sin(previous * RAD) + weight * Math.sin(next * RAD);
  if (Math.hypot(x, y) < 1e-9) return normalizeDegrees(next);
  return normalizeDegrees(Math.atan2(y, x) * DEG);
}

/** Mitjana exponencial d'una direcció 3D, renormalitzada: sense salts a 0°/360° ni al zenit. */
export function smoothVector(previous: Vec3 | null, next: Vec3, weight: number): Vec3 {
  if (previous === null) return normalize(next) ?? next;
  const mixed: Vec3 = [
    previous[0] + weight * (next[0] - previous[0]),
    previous[1] + weight * (next[1] - previous[1]),
    previous[2] + weight * (next[2] - previous[2]),
  ];
  return normalize(mixed) ?? normalize(next) ?? next;
}

/** La correcció que porta la lectura dels sensors (`measured`) a l'objectiu centrat. */
export function calibrationFor(measured: SkyDirection, target: SkyDirection): CalibrationOffset {
  return {
    azimuth: headingDelta(measured.azimuth, target.azimuth),
    altitude: target.altitude - measured.altitude,
  };
}

export function applyCalibration(
  orientation: CameraOrientation,
  calibration: CalibrationOffset | null,
): CameraOrientation {
  if (calibration === null) return orientation;
  return {
    azimuth: normalizeDegrees(orientation.azimuth + calibration.azimuth),
    altitude: Math.max(-90, Math.min(90, orientation.altitude + calibration.altitude)),
    roll: orientation.roll,
  };
}

export type TrackerStatus = {
  /** Nord de l'azimut: el de l'última lectura del rumb que s'ha fet servir; sense, el magnètic. */
  northReference: NorthReference;
  /** La brúixola diu que va malament: cal fer un vuit. */
  lowAccuracy: boolean;
};

export type OrientationTracker = {
  pushMotion(rotation: MotionRotation, timeMs: number): void;
  pushHeading(reading: HeadingReading, timeMs: number): void;
  /** Cap on mira la càmera respecte del nord, suavitzat i sense calibratge; `null` sense lectura. */
  orientation(): CameraOrientation | null;
  status(): TrackerStatus;
  /** Oblida les lectures de la rotació (en tornar a engegar els sensors). Manté el desfasament. */
  resetMotion(): void;
};

/**
 * Combina les dues fonts: la rotació de `DeviceMotion` (giroscopi, fluida i definida en qualsevol
 * postura) dona la direcció de la càmera, i el rumb de la brúixola, molt suavitzat, només fixa on
 * és el nord dins del marc del sensor. Així l'azimut no salta quan el mòbil passa per la vertical,
 * on el rumb de la vora de dalt no està definit.
 */
export function createOrientationTracker(frameNorthOffset: number): OrientationTracker {
  let forward: Vec3 | null = null;
  let top: Vec3 | null = null;
  let motionTime = 0;
  let offset = normalizeDegrees(frameNorthOffset);
  let offsetTime: number | null = null;
  let northReference: NorthReference = 'magnetic';
  let lowAccuracy = false;

  return {
    pushMotion(rotation, timeMs) {
      const { alpha, beta, gamma } = rotation;
      if (![alpha, beta, gamma].every(Number.isFinite)) return;
      const axes = deviceAxes(rotation);
      const weight = smoothingWeight(timeMs - motionTime, MOTION_SMOOTHING_MS);
      forward = smoothVector(forward, axes.forward, weight);
      top = smoothVector(top, axes.top, weight);
      motionTime = timeMs;
    },
    pushHeading(reading, timeMs) {
      const parsed = headingFromReading(reading);
      if (parsed === null) return;
      lowAccuracy = isLowAccuracy(reading.accuracy);
      // Amb precisió 0 la brúixola no està calibrada: n'avisem però no en fem cas.
      if (!(reading.accuracy > 0) || top === null) return;
      const sample = headingOffsetSample(top, parsed.heading);
      if (sample === null || sample.weight <= 0) return;
      offset =
        offsetTime === null
          ? sample.offset
          : smoothAngle(
              offset,
              sample.offset,
              sample.weight * smoothingWeight(timeMs - offsetTime, HEADING_OFFSET_SMOOTHING_MS),
            );
      offsetTime = timeMs;
      northReference = parsed.north;
    },
    orientation() {
      if (forward === null || top === null) return null;
      const pose = cameraPose(forward, top);
      return { ...pose, azimuth: normalizeDegrees(pose.azimuth + offset) };
    },
    status() {
      return { northReference, lowAccuracy };
    },
    resetMotion() {
      forward = null;
      top = null;
      motionTime = 0;
    },
  };
}
