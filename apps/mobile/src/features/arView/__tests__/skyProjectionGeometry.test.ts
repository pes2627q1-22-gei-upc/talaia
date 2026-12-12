import {
  applyCalibration,
  calibrationFor,
  cameraPose,
  deviceAxes,
  type MotionRotation,
  type SkyDirection,
  type Vec3,
} from '../model/deviceOrientation';
import { projectToScreen, VERTICAL_FOV_DEG } from '../model/skyProjection';

/**
 * La conversió sencera de la vista AR (TG-248): de la rotació del mòbil (TG-244) i d'una direcció
 * del cel (TG-245) a un punt de la pantalla. El resultat esperat surt d'un altre camí que el del
 * codi: es tria el punt de la pantalla, es passa a una direcció amb els eixos del mòbil (sense
 * azimut, alçada ni `roll`) i `projectToScreen` l'ha de tornar al mateix lloc.
 */
const SIZE = { width: 390, height: 844 };
const FOV = VERTICAL_FOV_DEG.ios;
const CENTRE = { x: SIZE.width / 2, y: SIZE.height / 2 };
const FOCAL = SIZE.height / 2 / Math.tan((FOV / 2) * (Math.PI / 180));
const RAD = Math.PI / 180;

const rotation = (alpha: number, beta: number, gamma: number): MotionRotation => ({
  alpha: alpha * RAD,
  beta: beta * RAD,
  gamma: gamma * RAD,
});

const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

function toSky([x, y, z]: Vec3): SkyDirection {
  return { azimuth: Math.atan2(x, y) / RAD, altitude: Math.atan2(z, Math.hypot(x, y)) / RAD };
}

/** La direcció del cel que la càmera veu al punt `(x, y)` de la pantalla. */
function skyAt({ x, y }: { x: number; y: number }, motion: MotionRotation): SkyDirection {
  const { forward, top } = deviceAxes(motion);
  const right = cross(forward, top);
  const dx = (x - CENTRE.x) / FOCAL;
  const dy = (CENTRE.y - y) / FOCAL;
  return toSky([
    forward[0] + dx * right[0] + dy * top[0],
    forward[1] + dx * right[1] + dy * top[1],
    forward[2] + dx * right[2] + dy * top[2],
  ]);
}

const poseOf = (motion: MotionRotation) => {
  const { forward, top } = deviceAxes(motion);
  return cameraPose(forward, top);
};

const POSTURES: [string, MotionRotation][] = [
  ['dret, cap a l’horitzó', rotation(0, 90, 0)],
  ['dret, girat cap a un altre azimut', rotation(137, 89, 0)],
  ['inclinat cap al cel', rotation(-60, 130, 0)],
  ['inclinat cap a terra', rotation(20, 55, 0)],
  ['tort cap a la dreta', rotation(45, 80, 35)],
  ['tort cap a l’esquerra', rotation(200, 70, -50)],
  ['apaïsat', rotation(10, 5, 88)],
  ['gairebé al zenit', rotation(75, 178, 3)],
];

describe('de la rotació del mòbil a la pantalla', () => {
  it.each(POSTURES)('%s: cada direcció torna al seu punt', (_name, motion) => {
    const camera = poseOf(motion);
    for (const point of [
      CENTRE,
      { x: 60, y: 90 },
      { x: 340, y: 120 },
      { x: 50, y: 780 },
      { x: 300, y: 600 },
    ]) {
      const projected = projectToScreen(skyAt(point, motion), camera, SIZE, FOV);
      expect(projected.x).toBeCloseTo(point.x, 4);
      expect(projected.y).toBeCloseTo(point.y, 4);
      expect(projected.onScreen).toBe(true);
    }
  });

  it.each(POSTURES)('%s: la fletxa apunta cap on surt l’objecte', (_name, motion) => {
    const camera = poseOf(motion);
    // Fora de la pantalla per cada costat, encara davant de la càmera.
    for (const [point, arrow] of [
      [{ x: CENTRE.x, y: -400 }, 0],
      [{ x: 900, y: CENTRE.y }, 90],
      [{ x: CENTRE.x, y: 1400 }, 180],
      [{ x: -600, y: CENTRE.y }, 270],
    ] as const) {
      const projected = projectToScreen(skyAt(point, motion), camera, SIZE, FOV);
      expect(projected.onScreen).toBe(false);
      const difference = ((projected.arrow - arrow + 540) % 360) - 180;
      expect(difference).toBeCloseTo(0, 4);
    }
  });
});

type Matrix = readonly [Vec3, Vec3, Vec3];

const multiply = (a: Matrix, b: Matrix): Matrix =>
  [0, 1, 2].map((i) =>
    [0, 1, 2].map((j) => a[i]![0] * b[0]![j]! + a[i]![1] * b[1]![j]! + a[i]![2] * b[2]![j]!),
  ) as unknown as Matrix;
const apply = (m: Matrix, v: Vec3): Vec3 =>
  m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]) as unknown as Vec3;

/** R = Rz(alpha) · Rx(beta) · Ry(gamma) multiplicant les tres matrius, sense `deviceAxes`. */
function rotationMatrix({ alpha, beta, gamma }: MotionRotation): Matrix {
  const [ca, sa, cb, sb, cg, sg] = [alpha, beta, gamma].flatMap((angle) => [
    Math.cos(angle),
    Math.sin(angle),
  ]) as [number, number, number, number, number, number];
  const rz: Matrix = [
    [ca, -sa, 0],
    [sa, ca, 0],
    [0, 0, 1],
  ];
  const rx: Matrix = [
    [1, 0, 0],
    [0, cb, -sb],
    [0, sb, cb],
  ];
  const ry: Matrix = [
    [cg, 0, sg],
    [0, 1, 0],
    [-sg, 0, cg],
  ];
  return multiply(multiply(rz, rx), ry);
}

describe('casos absoluts, calculats a mà', () => {
  const tan = (degrees: number) => Math.tan(degrees * RAD);
  const project = (target: SkyDirection, motion: MotionRotation) =>
    projectToScreen(target, poseOf(motion), SIZE, FOV);

  it.each(POSTURES)('%s: els eixos del mòbil són els de la matriu de rotació', (_name, motion) => {
    const r = rotationMatrix(motion);
    const { forward, top } = deviceAxes(motion);
    const expectedTop = apply(r, [0, 1, 0]);
    const expectedForward = apply(r, [0, 0, -1]);
    for (const i of [0, 1, 2]) {
      expect(top[i]).toBeCloseTo(expectedTop[i]!, 12);
      expect(forward[i]).toBeCloseTo(expectedForward[i]!, 12);
    }
  });

  // Amb beta = 90° el mòbil és dret: la càmera (-Z) mira al nord del marc (+Y), a l'horitzó.
  it('dret cap al nord: el nord al centre i 10° amunt o a la dreta, a f·tan 10°', () => {
    const upright = rotation(0, 90, 0);
    expect(poseOf(upright).azimuth).toBeCloseTo(0, 9);
    expect(poseOf(upright).altitude).toBeCloseTo(0, 9);
    expect(poseOf(upright).roll).toBeCloseTo(0, 9);
    const centre = project({ azimuth: 0, altitude: 0 }, upright);
    expect(centre.x).toBeCloseTo(CENTRE.x, 6);
    expect(centre.y).toBeCloseTo(CENTRE.y, 6);
    const above = project({ azimuth: 0, altitude: 10 }, upright);
    expect(above.x).toBeCloseTo(CENTRE.x, 6);
    expect(above.y).toBeCloseTo(CENTRE.y - FOCAL * tan(10), 6);
    const east = project({ azimuth: 10, altitude: 0 }, upright);
    expect(east.x).toBeCloseTo(CENTRE.x + FOCAL * tan(10), 6);
    expect(east.y).toBeCloseTo(CENTRE.y, 6);
  });

  it('alpha = 90° gira la càmera cap a l’oest (270°), com a Android (alpha = -azimut)', () => {
    const west = rotation(90, 90, 0);
    expect(poseOf(west).azimuth).toBeCloseTo(270, 9);
    const target = project({ azimuth: 270, altitude: 0 }, west);
    expect(target.x).toBeCloseTo(CENTRE.x, 6);
    expect(target.y).toBeCloseTo(CENTRE.y, 6);
    // El nord queda 90° a la dreta: fora de la pantalla, i la fletxa diu «a la dreta».
    const north = project({ azimuth: 0, altitude: 0 }, west);
    expect(north.onScreen).toBe(false);
    expect(north.arrow).toBeCloseTo(90, 6);
  });

  it('inclinat 30° cap al cel (beta = 120°): 30° d’alçada al centre i 40° a f·tan 10° més amunt', () => {
    const tilted = rotation(0, 120, 0);
    expect(poseOf(tilted).altitude).toBeCloseTo(30, 9);
    const centre = project({ azimuth: 0, altitude: 30 }, tilted);
    expect(centre.x).toBeCloseTo(CENTRE.x, 6);
    expect(centre.y).toBeCloseTo(CENTRE.y, 6);
    const above = project({ azimuth: 0, altitude: 40 }, tilted);
    expect(above.x).toBeCloseTo(CENTRE.x, 6);
    expect(above.y).toBeCloseTo(CENTRE.y - FOCAL * tan(10), 6);
  });

  // Càmera al nord i la vora de dalt inclinada θ cap a la dreta: dalt = (sin θ, 0, cos θ). Amb
  // R = Rz(-90°) · Rx(90° - θ) · Ry(90°), +Y va a aquest dalt i -Z, al nord (vegeu la matriu).
  it.each([20, -35])(
    'tort %d° cap a la dreta: el que és amunt al cel surt girat cap a l’altre costat',
    (theta) => {
      const tilted = rotation(-90, 90 - theta, 90);
      const r = rotationMatrix(tilted);
      const top = apply(r, [0, 1, 0]);
      const forward = apply(r, [0, 0, -1]);
      [Math.sin(theta * RAD), 0, Math.cos(theta * RAD)].forEach((value, i) =>
        expect(top[i]).toBeCloseTo(value, 12),
      );
      [0, 1, 0].forEach((value, i) => expect(forward[i]).toBeCloseTo(value, 12));
      expect(poseOf(tilted).roll).toBeCloseTo(theta, 9);
      // Si la pantalla gira θ en sentit horari, la vertical del cel hi queda girada θ a l'esquerra.
      const above = project({ azimuth: 0, altitude: 10 }, tilted);
      expect(above.x).toBeCloseTo(CENTRE.x - FOCAL * tan(10) * Math.sin(theta * RAD), 6);
      expect(above.y).toBeCloseTo(CENTRE.y - FOCAL * tan(10) * Math.cos(theta * RAD), 6);
    },
  );
});

describe('marges i casos límit', () => {
  const north = { azimuth: 0, altitude: 0, roll: 0 };

  it('travessa el nord sense saltar: 359° i 1° queden a banda i banda, a la mateixa distància', () => {
    const left = projectToScreen({ azimuth: 359, altitude: 0 }, north, SIZE, FOV);
    const right = projectToScreen({ azimuth: 1, altitude: 0 }, north, SIZE, FOV);
    expect(left.x).toBeLessThan(CENTRE.x);
    expect(CENTRE.x - left.x).toBeCloseTo(right.x - CENTRE.x, 6);
    const same = projectToScreen({ azimuth: 361, altitude: 0 }, north, SIZE, FOV);
    expect(same.x).toBeCloseTo(right.x, 6);
  });

  it('al zenit l’azimut de l’objecte no hi compta', () => {
    const camera = { azimuth: 40, altitude: 80, roll: 0 };
    const a = projectToScreen({ azimuth: 0, altitude: 90 }, camera, SIZE, FOV);
    const b = projectToScreen({ azimuth: 250, altitude: 90 }, camera, SIZE, FOV);
    expect(a.x).toBeCloseTo(b.x, 6);
    expect(a.y).toBeCloseTo(b.y, 6);
    expect(a.onScreen).toBe(true);
    expect(a.y).toBeLessThan(CENTRE.y);
  });

  it('un objecte a tocar de la vora (menys de 24 punts) no compta com a la pantalla', () => {
    const motion = rotation(0, 90, 0);
    const camera = poseOf(motion);
    const at = (x: number, y: number) =>
      projectToScreen(skyAt({ x, y }, motion), camera, SIZE, FOV).onScreen;
    expect([at(25, 422), at(365, 422), at(195, 25), at(195, 819)]).toEqual(Array(4).fill(true));
    expect([at(23, 422), at(367, 422), at(195, 23), at(195, 821)]).toEqual(Array(4).fill(false));
  });

  it('el punt oposat es projecta al centre però no hi és: és darrere', () => {
    const behind = projectToScreen(
      { azimuth: 200, altitude: -30 },
      { azimuth: 20, altitude: 30, roll: 0 },
      SIZE,
      FOV,
    );
    expect(behind.x).toBeCloseTo(CENTRE.x);
    expect(behind.y).toBeCloseTo(CENTRE.y);
    expect(behind.onScreen).toBe(false);
  });

  it('amb un camp de visió més petit, el mateix objecte queda més lluny del centre', () => {
    const target = { azimuth: 0, altitude: 10 };
    const ios = projectToScreen(target, north, SIZE, VERTICAL_FOV_DEG.ios);
    const android = projectToScreen(target, north, SIZE, VERTICAL_FOV_DEG.android);
    expect(CENTRE.y - android.y).toBeGreaterThan(CENTRE.y - ios.y);
  });
});

it.each([
  [
    { azimuth: 352, altitude: 33, roll: 12 },
    { azimuth: 6, altitude: 40 },
  ],
  [
    { azimuth: 180, altitude: 60, roll: -20 },
    { azimuth: 171, altitude: 52 },
  ],
])('després de calibrar, l’objecte centrat queda al centre (%j)', (measured, moon) => {
  const before = projectToScreen(moon, measured, SIZE, FOV);
  expect(Math.hypot(before.x - CENTRE.x, before.y - CENTRE.y)).toBeGreaterThan(50);
  const calibrated = applyCalibration(measured, calibrationFor(measured, moon));
  const after = projectToScreen(moon, calibrated, SIZE, FOV);
  expect(after.x).toBeCloseTo(CENTRE.x, 4);
  expect(after.y).toBeCloseTo(CENTRE.y, 4);
});
