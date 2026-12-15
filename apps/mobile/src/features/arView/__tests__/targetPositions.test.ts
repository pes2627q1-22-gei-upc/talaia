import { Body, Equator, Horizon, MakeTime, Observer } from 'astronomy-engine';

import {
  DEFAULT_TARGETS,
  defaultTargets,
  targetPosition,
  targetPositions,
  type HorizontalPosition,
  type SkyTarget,
} from '../model/targetPositions';

const BARCELONA = { lat: 41.39, lon: 2.17 };
/** La Polar en J2000: 02h 31m 49s, +89° 15′ 51″ (a ~0,74° del pol). */
const POLARIS: SkyTarget = { kind: 'radiant', key: 'polaris', ra: 37.9546, dec: 89.2641 };
/** El radiant de les Gemínides al màxim (IMO): AR 112°, Dec +33°. */
const GEMINIDS: SkyTarget = { kind: 'radiant', key: 'gem', ra: 112, dec: 33, name: 'Gemínides' };

const hours = (from: string, count: number, stepMin = 60) =>
  Array.from({ length: count }, (_, i) => new Date(Date.parse(from) + i * stepMin * 60_000));

const RAD = Math.PI / 180;
/** Distància angular entre dos punts del cel, en graus. */
function separation(a: HorizontalPosition, b: HorizontalPosition): number {
  const cos =
    Math.sin(a.altitude * RAD) * Math.sin(b.altitude * RAD) +
    Math.cos(a.altitude * RAD) *
      Math.cos(b.altitude * RAD) *
      Math.cos((a.azimuth - b.azimuth) * RAD);
  return Math.acos(Math.min(1, Math.max(-1, cos))) / RAD;
}
/** Distància d'un azimut al nord, en graus (0–180). */
const fromNorth = (azimuth: number) => Math.min(azimuth, 360 - azimuth);

function sun(date: Date): HorizontalPosition {
  const observer = new Observer(BARCELONA.lat, BARCELONA.lon, 0);
  const { ra, dec } = Equator(Body.Sun, date, observer, true, true);
  const { azimuth, altitude } = Horizon(date, observer, ra, dec, 'normal');
  return { azimuth, altitude };
}

const position = (target: SkyTarget, date: Date) => {
  const result = targetPosition(target, BARCELONA, date);
  if (!result) throw new Error('sense posició');
  return result;
};

describe('punts fixos J2000 (radiants i constel·lacions)', () => {
  it('la Polar és a l’alçada de la latitud i cap al nord, a qualsevol hora', () => {
    for (const date of hours('2026-12-08T00:00:00Z', 24)) {
      const polaris = position(POLARIS, date);
      expect(Math.abs(polaris.altitude - BARCELONA.lat)).toBeLessThan(1);
      expect(fromNorth(polaris.azimuth)).toBeLessThan(1.5);
      expect(polaris.aboveHorizon).toBe(true);
    }
  });

  it('el pol sud és a −latitud: sota l’horitzó', () => {
    const southPole: SkyTarget = { kind: 'radiant', key: 'pol-sud', ra: 0, dec: -90 };
    const result = position(southPole, new Date('2026-12-08T20:00:00Z'));
    expect(result.altitude).toBeCloseTo(-BARCELONA.lat, 0);
    expect(result.aboveHorizon).toBe(false);
  });

  it('el radiant de les Gemínides culmina al sud a 90° − latitud + declinació', () => {
    const night = hours('2026-12-13T18:00:00Z', 6 * 12, 10).map((date) => position(GEMINIDS, date));
    const top = night.reduce((a, b) => (b.altitude > a.altitude ? b : a));
    // La precessió des del 2000 mou la declinació menys de 0,4°.
    expect(Math.abs(top.altitude - (90 - BARCELONA.lat + 33))).toBeLessThan(0.6);
    expect(Math.abs(top.azimuth - 180)).toBeLessThan(5);
    expect(top).toMatchObject({ key: 'gem', kind: 'radiant', name: 'Gemínides' });
  });

  it('un punt J2000 cau on Astronomy Engine situa el mateix astre pel cos', () => {
    const date = new Date('2026-12-08T22:00:00Z');
    const observer = new Observer(BARCELONA.lat, BARCELONA.lon, 0);
    // La Lluna en J2000, topocèntrica i amb aberració, passada com si fos un punt fix.
    const { ra, dec } = Equator(Body.Moon, MakeTime(date), observer, false, true);
    const asFixed = position({ kind: 'radiant', key: 'x', ra: ra * 15, dec }, date);
    expect(separation(asFixed, position({ kind: 'moon' }, date))).toBeLessThan(0.01);
  });

  it('situa una constel·lació pel codi de la IAU, amb el nom llatí', () => {
    const date = new Date('2026-12-08T22:00:00Z');
    const umi = position({ kind: 'constellation', code: 'UMi' }, date);
    expect(umi).toMatchObject({ key: 'UMi', kind: 'constellation', name: 'Ursa Minor' });
    // El centre de l'Óssa Menor és a ~+77°: sempre per sobre de l'horitzó a Barcelona.
    expect(umi.aboveHorizon).toBe(true);
    expect(targetPosition({ kind: 'constellation', code: 'Xyz' }, BARCELONA, date)).toBeUndefined();
  });
});

describe('Lluna i planetes', () => {
  it('per defecte, la Lluna i els cinc planetes a ull nu; després, els que es demanen', () => {
    const date = new Date('2026-12-08T22:00:00Z');
    expect(targetPositions(DEFAULT_TARGETS, BARCELONA, date).map((p) => p.key)).toEqual([
      'moon',
      'mercury',
      'venus',
      'mars',
      'jupiter',
      'saturn',
    ]);
    const extra: SkyTarget[] = [
      GEMINIDS,
      { kind: 'constellation', code: 'Ori' },
      { kind: 'constellation', code: 'Xyz' },
    ];
    const all = targetPositions(defaultTargets(extra), BARCELONA, date);
    expect(all).toHaveLength(8);
    expect(all.slice(6).map((p) => p.key)).toEqual(['gem', 'Ori']);
  });

  it('dona azimuts a [0, 360), alçades a [−90, 90] i l’horitzó coherent', () => {
    for (const date of hours('2026-12-08T00:00:00Z', 48)) {
      for (const p of targetPositions(defaultTargets([GEMINIDS]), BARCELONA, date)) {
        expect(p.azimuth).toBeGreaterThanOrEqual(0);
        expect(p.azimuth).toBeLessThan(360);
        expect(Math.abs(p.altitude)).toBeLessThanOrEqual(90);
        expect(p.aboveHorizon).toBe(p.altitude > 0);
      }
    }
  });

  it('la Lluna surt i es pon cada dia (a 41° N, mai no és circumpolar)', () => {
    const day = hours('2026-12-08T00:00:00Z', 25).map((date) => position({ kind: 'moon' }, date));
    expect(day.some((p) => p.aboveHorizon)).toBe(true);
    expect(day.some((p) => !p.aboveHorizon)).toBe(true);
  });

  it('Mercuri i Venus mai no s’allunyen del Sol més de l’elongació màxima', () => {
    for (const date of hours('2026-01-01T12:00:00Z', 60, 7 * 24 * 60)) {
      const sol = sun(date);
      expect(separation(position({ kind: 'planet', body: Body.Mercury }, date), sol)).toBeLessThan(
        29,
      );
      expect(separation(position({ kind: 'planet', body: Body.Venus }, date), sol)).toBeLessThan(
        48,
      );
    }
  });

  it('a l’eclipsi del 12 d’agost de 2026, la Lluna tapa el Sol baix a l’oest', () => {
    const date = new Date('2026-08-12T18:30:00Z');
    const moon = position({ kind: 'moon' }, date);
    expect(separation(moon, sun(date))).toBeLessThan(0.5);
    expect(moon.aboveHorizon).toBe(true);
    expect(moon.altitude).toBeLessThan(15);
    expect(moon.azimuth).toBeGreaterThan(260);
    expect(moon.azimuth).toBeLessThan(300);
  });
});
