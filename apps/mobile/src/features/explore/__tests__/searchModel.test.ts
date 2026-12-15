import type { Esdeveniment } from '@talaia/shared';

import {
  buildRecommendationsQuery,
  defaultGoal,
  defaultSettings,
  isDefaultRange,
  nextEclipse,
  recommendationsParams,
  settingsFromParams,
  weekEvents,
} from '../exploreModel';

const at = (hour: number) => new Date(2026, 11, 7, hour);

const event = (id: string, tipus: string, maxim: string, fi = '2026-12-31T00:00:00Z') =>
  ({ id, tipus, nom: id, inici: maxim, fi, maxim }) as unknown as Esdeveniment;

describe('cerca d’Explora (TG-316)', () => {
  it('els valors de sempre: aquesta nit, de 22:00 a 06:00 i 2 h 30 min', () => {
    expect(defaultSettings(at(21))).toEqual({
      night: '2026-12-07',
      range: { from: 22, to: 6 },
      travel: 150,
    });
    expect(defaultSettings(at(3)).night).toBe('2026-12-06');
    expect(isDefaultRange({ from: 22, to: 6 })).toBe(true);
    expect(isDefaultRange({ from: 23, to: 6 })).toBe(false);
  });

  it('buildRecommendationsQuery arrodoneix l’origen i porta els valors', () => {
    const query = buildRecommendationsQuery('pluja_estels', {
      ...defaultSettings(at(21)),
      origin: { lat: 41.387412, lon: 2.168569 },
    });
    expect(query).toEqual({
      objectiu: 'pluja_estels',
      origen: { lat: 41.387, lon: 2.169 },
      data: '2026-12-07',
      desDe: 22,
      finsA: 6,
      tempsMaxim: 150,
    });
    expect(recommendationsParams(query, 'Barcelona')).toEqual({
      objectiu: 'pluja_estels',
      lat: '41.387',
      lon: '2.169',
      data: '2026-12-07',
      desDe: '22',
      finsA: '6',
      tempsMaxim: '150',
      lloc: 'Barcelona',
    });
    expect(recommendationsParams(query)).not.toHaveProperty('lloc');
  });

  it('inclou la posta i la sortida amb la franja per defecte, i respecta una franja triada', () => {
    const values = { ...defaultSettings(at(15)), origin: { lat: 41, lon: 2 } };
    for (const goal of ['posta_sol', 'sortida_sol'] as const) {
      expect(buildRecommendationsQuery(goal, values)).toMatchObject({ desDe: 12, finsA: 11 });
      expect(
        buildRecommendationsQuery(goal, { ...values, range: { from: 16, to: 20 } }),
      ).toMatchObject({ desDe: 16, finsA: 20 });
    }
  });

  it('l’objectiu per defecte és el primer interès amb rànquing, o el cel estrellat', () => {
    expect(defaultGoal([])).toBe('cel_estrellat');
    expect(defaultGoal(['lluna', 'pluges', 'via_lactia'])).toBe('pluja_estels');
    expect(defaultGoal(['postes', 'constellacions'])).toBe('cel_estrellat');
  });

  it('la setmana: sense els acabats ni els de més enllà de set dies, primer els interessos', () => {
    const now = Date.parse('2026-12-07T20:00:00Z');
    const events = [
      event('lluna-nova', 'fase_llunar', '2026-12-09T05:00:00Z'),
      event('acabat', 'pluja_estels', '2026-12-05T00:00:00Z', '2026-12-06T00:00:00Z'),
      event('geminides', 'pluja_estels', '2026-12-13T20:00:00Z'),
      event('conjuncio', 'conjuncio', '2026-12-08T20:00:00Z'),
      event('lluny', 'pluja_estels', '2026-12-22T20:00:00Z'),
    ];
    expect(weekEvents(events, [], '2026-12-07', now).map((e) => e.id)).toEqual([
      'conjuncio',
      'lluna-nova',
      'geminides',
    ]);
    expect(weekEvents(events, ['pluges', 'lluna'], '2026-12-07', now).map((e) => e.id)).toEqual([
      'geminides',
      'lluna-nova',
      'conjuncio',
    ]);
  });

  it('el pròxim eclipsi que no s’ha acabat, sigui solar o lunar (TG-341)', () => {
    const now = Date.parse('2026-12-07T20:00:00Z');
    const events = [
      event('lunar', 'eclipsi_llunar', '2027-02-20T20:00:00Z'),
      event('passat', 'eclipsi_solar', '2026-08-12T18:00:00Z', '2026-08-12T19:00:00Z'),
      event('solar', 'eclipsi_solar', '2027-08-02T09:00:00Z'),
      event('geminides', 'pluja_estels', '2026-12-13T20:00:00Z'),
    ];
    expect(nextEclipse(events, now)?.id).toBe('lunar');
    expect(nextEclipse(events.slice(1), now)?.id).toBe('solar');
    expect(nextEclipse(events.slice(3), now)).toBeUndefined();
  });

  it('si aquesta setmana no hi ha res, el pròxim fenomen', () => {
    const now = Date.parse('2026-12-07T20:00:00Z');
    const events = [
      event('lluny', 'pluja_estels', '2026-12-22T20:00:00Z'),
      event('mes-lluny', 'fase_llunar', '2026-12-28T20:00:00Z'),
    ];
    expect(weekEvents(events, [], '2026-12-07', now).map((e) => e.id)).toEqual(['lluny']);
    expect(weekEvents([], [], '2026-12-07', now)).toEqual([]);
  });

  it('llegeix els valors de la ruta de resultats, i el que no hi és o no val, el de sempre', () => {
    expect(
      settingsFromParams({ data: '2026-12-13', desDe: '23', finsA: '4', tempsMaxim: '90' }, at(21)),
    ).toEqual({ night: '2026-12-13', range: { from: 23, to: 4 }, travel: 90 });
    expect(settingsFromParams({ data: 'demà', desDe: '25', tempsMaxim: 'x' }, at(21))).toEqual(
      defaultSettings(at(21)),
    );
  });
});
