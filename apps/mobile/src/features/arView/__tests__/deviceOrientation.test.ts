import {
  applyCalibration,
  calibrationFor,
  cameraPose,
  createOrientationTracker,
  deviceAxes,
  headingFromReading,
  headingOffsetSample,
  isLowAccuracy,
  MOTION_FRAME_NORTH_OFFSET,
  normalizeDegrees,
  smoothAngle,
  smoothVector,
  type MotionRotation,
} from '../model/deviceOrientation';

const rad = (degrees: number) => (degrees * Math.PI) / 180;
const rotation = (alpha: number, beta: number, gamma: number): MotionRotation => ({
  alpha: rad(alpha),
  beta: rad(beta),
  gamma: rad(gamma),
});
const pose = (r: MotionRotation) => {
  const { forward, top } = deviceAxes(r);
  return cameraPose(forward, top);
};
/** Diferència angular més curta, per comparar azimuts a prop de 0°/360°. */
const angleGap = (a: number, b: number) => Math.abs(((((b - a) % 360) + 540) % 360) - 180);

describe('postures clau (marc d’Android: X = est, Y = nord)', () => {
  it('pla i de cara amunt: la càmera mira a terra', () => {
    expect(pose(rotation(0, 0, 0)).altitude).toBeCloseTo(-90);
    expect(pose(rotation(37, 0, 0)).altitude).toBeCloseTo(-90);
  });

  it('pla i de cara avall: la càmera mira al zenit', () => {
    expect(pose(rotation(0, 0, 180)).altitude).toBeCloseTo(90);
  });

  it('dret en vertical cap al nord: horitzó, azimut 0 i sense inclinació', () => {
    const result = pose(rotation(0, 90, 0));
    expect(result.altitude).toBeCloseTo(0);
    expect(angleGap(result.azimuth, 0)).toBeCloseTo(0);
    expect(result.roll).toBeCloseTo(0);
  });

  it('dret en vertical cap a l’est (alpha = -azimut a Android)', () => {
    const result = pose(rotation(-90, 90, 0));
    expect(result.altitude).toBeCloseTo(0);
    expect(result.azimuth).toBeCloseTo(90);
    expect(result.roll).toBeCloseTo(0);
  });

  it('dret cap al sud-oest', () => {
    expect(pose(rotation(-225, 90, 0)).azimuth).toBeCloseTo(225);
  });

  it('inclinat 45° amunt cap al nord, escrit amb els dos trios possibles', () => {
    // Beta més enllà de 90° (W3C) o beta 45° amb el mòbil girat (rang d'iOS i d'Android).
    for (const r of [rotation(0, 135, 0), rotation(180, 45, 180)]) {
      const result = pose(r);
      expect(result.altitude).toBeCloseTo(45);
      expect(angleGap(result.azimuth, 0)).toBeCloseTo(0);
      expect(angleGap(result.roll, 0)).toBeCloseTo(0);
    }
  });

  it('inclinat 45° avall cap al nord', () => {
    const result = pose(rotation(0, 45, 0));
    expect(result.altitude).toBeCloseTo(-45);
    expect(angleGap(result.azimuth, 0)).toBeCloseTo(0);
  });

  it('en horitzontal amb la vora de dalt a l’esquerra: inclinació -90°', () => {
    const result = pose(rotation(90, 0, -90));
    expect(result.altitude).toBeCloseTo(0);
    expect(angleGap(result.azimuth, 0)).toBeCloseTo(0);
    expect(result.roll).toBeCloseTo(-90);
  });

  it('dret i girat 20° cap a la dreta sobre l’eix de la càmera: inclinació +20°', () => {
    // La vora de dalt s'inclina cap a l'est, que és la dreta de qui mira al nord.
    const r = rotation(-90, 70, 90);
    const { top } = deviceAxes(r);
    expect(top[0]).toBeCloseTo(Math.sin(rad(20)));
    expect(top[2]).toBeCloseTo(Math.cos(rad(20)));
    const result = pose(r);
    expect(result.altitude).toBeCloseTo(0);
    expect(angleGap(result.azimuth, 0)).toBeCloseTo(0);
    expect(result.roll).toBeCloseTo(20);
  });
});

describe('deviceAxes', () => {
  it('dona sempre vectors unitaris i perpendiculars', () => {
    for (const r of [rotation(12, -34, 56), rotation(-170, 89, -120), rotation(300, 1, 179)]) {
      const { forward, top } = deviceAxes(r);
      expect(Math.hypot(...forward)).toBeCloseTo(1);
      expect(Math.hypot(...top)).toBeCloseTo(1);
      expect(forward[0] * top[0] + forward[1] * top[1] + forward[2] * top[2]).toBeCloseTo(0);
    }
  });

  it('l’alçada és l’asin de la component vertical de la càmera', () => {
    const r = rotation(10, 30, -50);
    expect(pose(r).altitude).toBeCloseTo((Math.asin(deviceAxes(r).forward[2]) * 180) / Math.PI);
  });
});

describe('headingFromReading', () => {
  it('prefereix el nord real', () => {
    expect(headingFromReading({ trueHeading: 45, magHeading: 43, accuracy: 3 })).toEqual({
      heading: 45,
      north: 'true',
    });
  });

  it('sense permís (trueHeading -1) recorre al nord magnètic', () => {
    expect(headingFromReading({ trueHeading: -1, magHeading: 43, accuracy: 3 })).toEqual({
      heading: 43,
      north: 'magnetic',
    });
  });

  it('normalitza 360° i descarta lectures sense valor', () => {
    expect(headingFromReading({ trueHeading: 360, magHeading: 0, accuracy: 3 })?.heading).toBe(0);
    expect(headingFromReading({ trueHeading: -1, magHeading: -1, accuracy: 3 })).toBeNull();
    expect(headingFromReading({ trueHeading: NaN, magHeading: NaN, accuracy: 3 })).toBeNull();
  });
});

it('la precisió baixa és 0 o 1 de l’escala 0–3', () => {
  expect([0, 1, 2, 3].map(isLowAccuracy)).toEqual([true, true, false, false]);
});

describe('headingOffsetSample', () => {
  it('pla: el desfasament és el rumb menys l’azimut de la vora de dalt al marc', () => {
    // Vora de dalt cap a l'est del marc (90°) i la brúixola diu 100° → desfasament 10°.
    const sample = headingOffsetSample([1, 0, 0], 100);
    expect(sample?.offset).toBeCloseTo(10);
    expect(sample?.weight).toBeCloseTo(1);
  });

  it('dona la volta pel nord', () => {
    expect(headingOffsetSample([0, 1, 0], 359)?.offset).toBeCloseTo(359);
    expect(headingOffsetSample([Math.sin(rad(10)), Math.cos(rad(10)), 0], 5)?.offset).toBeCloseTo(
      355,
    );
  });

  it('no en fa cas amb la vora de dalt a més de 45° de l’horitzó', () => {
    expect(headingOffsetSample(deviceAxes(rotation(0, 90, 0)).top, 0)).toBeNull();
    expect(headingOffsetSample(deviceAxes(rotation(0, 50, 0)).top, 0)).toBeNull();
    const tilted = headingOffsetSample(deviceAxes(rotation(0, 30, 0)).top, 0);
    expect(tilted?.weight).toBeGreaterThan(0);
    expect(tilted?.weight).toBeLessThan(1);
  });
});

describe('filtre', () => {
  it('l’angle passa pel nord per la banda curta', () => {
    expect(angleGap(smoothAngle(359, 1, 0.5), 0)).toBeCloseTo(0);
    expect(angleGap(smoothAngle(350, 20, 0.5), 5)).toBeCloseTo(0);
    expect(smoothAngle(null, 370, 0.1)).toBeCloseTo(10);
  });

  it('el vector també: de 359° a 1° d’azimut no passa pel sud', () => {
    const a = deviceAxes(rotation(1, 90, 0)).forward; // azimut 359°
    const b = deviceAxes(rotation(-1, 90, 0)).forward; // azimut 1°
    const mixed = smoothVector(a, b, 0.5);
    expect(angleGap(cameraPose(mixed, [0, 0, 1]).azimuth, 0)).toBeCloseTo(0);
    expect(Math.hypot(...mixed)).toBeCloseTo(1);
  });

  it('normalizeDegrees deixa els angles a [0, 360)', () => {
    expect([-10, 0, 360, 725, -0].map(normalizeDegrees)).toEqual([350, 0, 0, 5, 0]);
  });
});

describe('calibratge', () => {
  it('desa la correcció d’azimut (pel camí curt) i d’alçada', () => {
    const calibration = calibrationFor(
      { azimuth: 350, altitude: 20 },
      { azimuth: 5, altitude: 23 },
    );
    expect(calibration.azimuth).toBeCloseTo(15);
    expect(calibration.altitude).toBeCloseTo(3);
    const corrected = applyCalibration({ azimuth: 350, altitude: 20, roll: 4 }, calibration);
    expect(corrected.azimuth).toBeCloseTo(5);
    expect(corrected.altitude).toBeCloseTo(23);
    expect(corrected.roll).toBe(4);
  });

  it('sense calibratge, la lectura queda igual; l’alçada no passa de ±90°', () => {
    const orientation = { azimuth: 10, altitude: 88, roll: 0 };
    expect(applyCalibration(orientation, null)).toBe(orientation);
    expect(applyCalibration(orientation, { azimuth: -20, altitude: 5 })).toEqual({
      azimuth: 350,
      altitude: 90,
      roll: 0,
    });
  });
});

describe('createOrientationTracker', () => {
  const flatTopNorth = rotation(0, 0, 0); // Android: vora de dalt cap al nord, pla.

  it('sense cap lectura no dona orientació', () => {
    expect(createOrientationTracker(0).orientation()).toBeNull();
  });

  it('abans del rumb, l’azimut surt del marc del sensor amb el desfasament de la plataforma', () => {
    const tracker = createOrientationTracker(MOTION_FRAME_NORTH_OFFSET.android);
    tracker.pushMotion(rotation(-90, 90, 0), 0);
    expect(tracker.orientation()?.azimuth).toBeCloseTo(90);
    expect(tracker.status()).toEqual({ northReference: 'magnetic', lowAccuracy: false });
  });

  it('marc d’iOS (X = nord, Y = oest): mòbil dret cap al nord', () => {
    const tracker = createOrientationTracker(MOTION_FRAME_NORTH_OFFSET.ios);
    // La càmera cap a +X del marc d'iOS: alpha = -90° (la vora de dalt, en pla, cap a +X).
    tracker.pushMotion(rotation(-90, 90, 0), 0);
    expect(angleGap(tracker.orientation()!.azimuth, 0)).toBeCloseTo(0);
    tracker.resetMotion();
    // Pla amb la vora de dalt cap a +X i la brúixola diu 0°: el desfasament es confirma.
    tracker.pushMotion(rotation(-90, 0, 0), 0);
    tracker.pushHeading({ trueHeading: 0, magHeading: 359, accuracy: 3 }, 0);
    tracker.resetMotion();
    tracker.pushMotion(rotation(180, 90, 0), 0); // càmera cap a -Y del marc = est
    expect(tracker.orientation()!.azimuth).toBeCloseTo(90);
  });

  it('el rumb fixa el nord real i serveix després amb el mòbil dret', () => {
    const tracker = createOrientationTracker(0);
    tracker.pushMotion(flatTopNorth, 0);
    // Declinació de 2°: la brúixola, amb nord real, diu 2° amb la vora de dalt al nord magnètic.
    tracker.pushHeading({ trueHeading: 2, magHeading: 0, accuracy: 3 }, 0);
    expect(tracker.status().northReference).toBe('true');
    tracker.resetMotion();
    tracker.pushMotion(rotation(0, 90, 0), 1000);
    expect(tracker.orientation()!.azimuth).toBeCloseTo(2);
    expect(tracker.orientation()!.altitude).toBeCloseTo(0);
    tracker.resetMotion();
    tracker.pushMotion(rotation(180, 45, 180), 2000); // 45° amunt
    expect(tracker.orientation()!.azimuth).toBeCloseTo(2);
    expect(tracker.orientation()!.altitude).toBeCloseTo(45);
  });

  it('amb el mòbil dret, el rumb (soroll a la vertical) no mou l’azimut', () => {
    const tracker = createOrientationTracker(0);
    tracker.pushMotion(rotation(0, 90, 0), 0);
    tracker.pushHeading({ trueHeading: 180, magHeading: 178, accuracy: 3 }, 100);
    expect(angleGap(tracker.orientation()!.azimuth, 0)).toBeCloseTo(0);
    expect(tracker.status().northReference).toBe('magnetic');
  });

  it('suavitza el desfasament amb el temps i pel camí curt', () => {
    const tracker = createOrientationTracker(0);
    tracker.pushMotion(flatTopNorth, 0);
    tracker.pushHeading({ trueHeading: 358, magHeading: 358, accuracy: 3 }, 0);
    tracker.pushHeading({ trueHeading: 8, magHeading: 8, accuracy: 3 }, 50);
    tracker.resetMotion();
    tracker.pushMotion(rotation(0, 90, 0), 100);
    const azimuth = tracker.orientation()!.azimuth;
    expect(angleGap(azimuth, 358)).toBeGreaterThan(0);
    expect(angleGap(azimuth, 358)).toBeLessThan(2);
  });

  it('una brúixola sense calibrar (precisió 0) avisa però no mou el nord', () => {
    const tracker = createOrientationTracker(0);
    tracker.pushMotion(flatTopNorth, 0);
    tracker.pushHeading({ trueHeading: 90, magHeading: 90, accuracy: 0 }, 0);
    expect(tracker.status().lowAccuracy).toBe(true);
    tracker.resetMotion();
    tracker.pushMotion(rotation(0, 90, 0), 10);
    expect(angleGap(tracker.orientation()!.azimuth, 0)).toBeCloseTo(0);
  });

  it('precisió 1: fa servir la lectura però demana el vuit', () => {
    const tracker = createOrientationTracker(0);
    tracker.pushMotion(flatTopNorth, 0);
    tracker.pushHeading({ trueHeading: -1, magHeading: 30, accuracy: 1 }, 0);
    expect(tracker.status()).toEqual({ northReference: 'magnetic', lowAccuracy: true });
    tracker.resetMotion();
    tracker.pushMotion(rotation(0, 90, 0), 10);
    expect(tracker.orientation()!.azimuth).toBeCloseTo(30);
  });

  it('suavitza el tremolor de la rotació sense donar la volta pel nord', () => {
    const tracker = createOrientationTracker(0);
    tracker.pushMotion(rotation(1, 90, 0), 0); // 359°
    tracker.pushMotion(rotation(-1, 90, 0), 16); // 1°, 16 ms després
    const azimuth = tracker.orientation()!.azimuth;
    expect(azimuth > 359 || azimuth < 0.5).toBe(true);
  });

  it('ignora rotacions que no són números', () => {
    const tracker = createOrientationTracker(0);
    tracker.pushMotion({ alpha: NaN, beta: 0, gamma: 0 }, 0);
    expect(tracker.orientation()).toBeNull();
  });
});
