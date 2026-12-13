import { compassPoint, projectToScreen, roundedAltitude, turnHint } from '../model/skyProjection';

const SIZE = { width: 390, height: 844 };
const FOV = 66;
const camera = (azimuth: number, altitude: number, roll = 0) => ({ azimuth, altitude, roll });

describe('projectToScreen', () => {
  it('el que és just davant queda al centre', () => {
    const point = projectToScreen({ azimuth: 120, altitude: 30 }, camera(120, 30), SIZE, FOV);
    expect(point.x).toBeCloseTo(195);
    expect(point.y).toBeCloseTo(422);
    expect(point.onScreen).toBe(true);
  });

  it('més amunt surt més amunt, i a l’est d’on mira, a la dreta', () => {
    const higher = projectToScreen({ azimuth: 0, altitude: 10 }, camera(0, 0), SIZE, FOV);
    expect(higher.y).toBeLessThan(422);
    expect(higher.x).toBeCloseTo(195);
    const east = projectToScreen({ azimuth: 5, altitude: 0 }, camera(0, 0), SIZE, FOV);
    expect(east.x).toBeGreaterThan(195);
  });

  it('a mig camp de visió, a la vora de dalt', () => {
    const point = projectToScreen({ azimuth: 0, altitude: FOV / 2 }, camera(0, 0), SIZE, FOV);
    expect(point.y).toBeCloseTo(0, 5);
    expect(point.onScreen).toBe(false);
    expect(point.arrow).toBeCloseTo(0);
  });

  it('amb la vora de dalt girada cap a la dreta (roll 90°), el cel queda a l’esquerra', () => {
    const point = projectToScreen({ azimuth: 0, altitude: 10 }, camera(0, 0, 90), SIZE, FOV);
    expect(point.x).toBeLessThan(195);
    expect(point.y).toBeCloseTo(422);
  });

  it('darrere: fora de la pantalla, amb la fletxa cap al costat més curt', () => {
    const behindRight = projectToScreen({ azimuth: 150, altitude: 0 }, camera(0, 0), SIZE, FOV);
    expect(behindRight.onScreen).toBe(false);
    expect(behindRight.arrow).toBeCloseTo(90);
    const behindLeft = projectToScreen({ azimuth: 210, altitude: 0 }, camera(0, 0), SIZE, FOV);
    expect(behindLeft.arrow).toBeCloseTo(270);
    const exactlyBehind = projectToScreen({ azimuth: 180, altitude: 0 }, camera(0, 0), SIZE, FOV);
    expect(exactlyBehind.arrow).toBe(90);
  });

  it('darrere amb la càmera mirant amunt: cal girar-se, no aixecar el mòbil', () => {
    for (const [target, cam, hint] of [
      [{ azimuth: 350, altitude: 10 }, camera(180, 10), 'right'],
      [{ azimuth: 30, altitude: 10 }, camera(180, 25), 'left'],
      [{ azimuth: 90, altitude: 20 }, camera(250, 40), 'left'],
    ] as const) {
      const point = projectToScreen(target, cam, SIZE, FOV);
      expect(point.onScreen).toBe(false);
      expect(turnHint(point.arrow)).toBe(hint);
    }
  });

  it('un objecte sota on mira la càmera porta la fletxa avall', () => {
    const point = projectToScreen({ azimuth: 0, altitude: -60 }, camera(0, 20), SIZE, FOV);
    expect(point.onScreen).toBe(false);
    expect(turnHint(point.arrow)).toBe('down');
  });
});

it('compassPoint: el punt més proper, també a prop del nord', () => {
  expect(compassPoint(0)).toBe('n');
  expect(compassPoint(350)).toBe('n');
  expect(compassPoint(44)).toBe('ne');
  expect(compassPoint(90)).toBe('e');
  expect(compassPoint(200)).toBe('s');
  expect(compassPoint(-90)).toBe('o');
  expect(compassPoint(315)).toBe('no');
});

it('roundedAltitude: a 5°, entre 0 i 90', () => {
  expect(roundedAltitude(43)).toBe(45);
  expect(roundedAltitude(-3)).toBe(0);
  expect(roundedAltitude(91)).toBe(90);
});

it('turnHint: cada quadrant', () => {
  expect(turnHint(10)).toBe('up');
  expect(turnHint(350)).toBe('up');
  expect(turnHint(90)).toBe('right');
  expect(turnHint(180)).toBe('down');
  expect(turnHint(260)).toBe('left');
});
