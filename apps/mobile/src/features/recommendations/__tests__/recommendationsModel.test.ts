import type { Recomanacio } from '@talaia/shared';

import {
  boundsOf,
  elision,
  localTime,
  nearbyOrigin,
  ordinal,
  parseQuery,
  resultsBack,
  toMapPoints,
} from '../recommendationsModel';
import i18n from '@/core/i18n';

const PARAMS = {
  objectiu: 'via_lactia',
  lat: '41.387',
  lon: '2.169',
  data: '2026-10-22',
  desDe: '22',
  finsA: '6',
  tempsMaxim: '90',
  lloc: 'Barcelona',
};

describe('parseQuery', () => {
  it('converteix els paràmetres de «Què vols veure?» en una consulta', () => {
    expect(parseQuery(PARAMS)).toEqual({
      objectiu: 'via_lactia',
      origen: { lat: 41.387, lon: 2.169 },
      data: '2026-10-22',
      desDe: 22,
      finsA: 6,
      tempsMaxim: 90,
    });
  });

  it('sense cerca («Mostra el mapa») o amb un paràmetre que falta o no és vàlid, no hi ha consulta', () => {
    expect(parseQuery({})).toBeNull();
    expect(parseQuery({ ...PARAMS, objectiu: 'lluna' })).toBeNull();
    expect(parseQuery({ ...PARAMS, data: '22/10/2026' })).toBeNull();
    expect(parseQuery({ ...PARAMS, lat: '' })).toBeNull();
    expect(parseQuery({ ...PARAMS, tempsMaxim: 'molt' })).toBeNull();
    const { finsA: _, ...senseFinsA } = PARAMS;
    expect(parseQuery(senseFinsA)).toBeNull();
  });

  it('«A prop meu» només porta l’origen, sigui la ubicació o un lloc triat al mapa', () => {
    expect(parseQuery({ aprop: 'aqui', lat: '41.387', lon: '2.169', lloc: 'Barcelona' })).toEqual({
      origen: { lat: 41.387, lon: 2.169 },
    });
    expect(parseQuery({ aprop: 'triat', lat: '42.1', lon: '1.8' })).toEqual({
      origen: { lat: 42.1, lon: 1.8 },
    });
    expect(parseQuery({ aprop: 'triat', lat: '42.1' })).toBeNull();
    expect(nearbyOrigin({ aprop: 'aqui' })).toBe('aqui');
    expect(nearbyOrigin({ aprop: 'triat' })).toBe('triat');
    // Un valor desconegut no és «A prop meu»: sense la resta de la cerca, no hi ha consulta.
    expect(nearbyOrigin({ aprop: 'lluny' })).toBeNull();
    expect(parseQuery({ aprop: 'lluny', lat: '42.1', lon: '1.8' })).toBeNull();
    expect(nearbyOrigin(PARAMS)).toBeNull();
  });
});

describe('parseQuery amb una constel·lació (TG-213)', () => {
  const ORIO = {
    ...PARAMS,
    objectiu: 'constellacions',
    constellacio: 'Ori',
    constellationName: 'Orió',
  };

  it('«On veure-la» envia el codi de la IAU a l’API, i el nom no', () => {
    expect(parseQuery(ORIO)).toEqual({
      objectiu: 'constellacions',
      origen: { lat: 41.387, lon: 2.169 },
      data: '2026-10-22',
      desDe: 22,
      finsA: 6,
      tempsMaxim: 90,
      constellacio: 'Ori',
    });
  });

  it('sense codi, amb un altre objectiu, amb un fenomen o des d’«A prop meu», no hi ha consulta', () => {
    expect(parseQuery({ ...ORIO, constellacio: ' ' })).toBeNull();
    expect(parseQuery({ ...ORIO, objectiu: 'cel_estrellat' })).toBeNull();
    expect(parseQuery({ ...ORIO, esdevenimentId: 'leonids-2026' })).toBeNull();
    expect(
      parseQuery({ aprop: 'aqui', lat: '41.387', lon: '2.169', constellacio: 'Ori' }),
    ).toBeNull();
  });
});

describe('resultsBack', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('ca');
  });

  it('els resultats d’una constel·lació tornen a la seva fitxa, amb el nom a l’enrere', () => {
    expect(resultsBack({ constellacio: 'Ori', constellationName: 'Orió' }, i18n.t)).toEqual({
      to: 'Orió',
      fallback: '/constellacions/Ori',
    });
    // Sense el nom (un enllaç antic), diu «Constel·lacions».
    expect(resultsBack({ constellacio: 'Ori' }, i18n.t)).toEqual({
      to: 'Constel·lacions',
      fallback: '/constellacions/Ori',
    });
  });

  it('la resta d’orígens no canvien', () => {
    expect(resultsBack({ esdevenimentId: 'leonids-2026' }, i18n.t)).toEqual({
      to: 'Fenomen',
      fallback: '/calendari/leonids-2026',
    });
    expect(resultsBack({ aprop: 'aqui' }, i18n.t)).toEqual({ to: 'Mapa', fallback: '/mapa' });
    expect(resultsBack(PARAMS, i18n.t)).toEqual({ to: 'Explora', fallback: '/' });
  });
});

describe('toMapPoints', () => {
  it('el marcador porta l’índex de la millor hora, o cap si no en té', () => {
    const punt = (id: string, valor: number | null): Recomanacio => ({
      id,
      nom: id,
      municipi: 'Àger',
      lat: 42.05,
      lon: 0.75,
      distanciaKm: 120,
      tempsEstimat: 100,
      millorHora:
        valor === null
          ? null
          : {
              hora: '2026-10-22T00:00:00Z',
              valor,
              franja: 'ras',
              factors: { nuvols: 1, sol: 1, foscor: 1, lluna: 1 },
              foscorEstimada: false,
            },
      mitjana: valor,
      horesAmbIndex: valor === null ? 0 : 6,
    });
    expect(toMapPoints([punt('montsec', 87), punt('cadi', null)])).toEqual({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [0.75, 42.05] },
          properties: {
            id: 'montsec',
            nom: 'montsec',
            municipi: 'Àger',
            index: { valor: 87, franja: 'ras' },
          },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [0.75, 42.05] },
          properties: { id: 'cadi', nom: 'cadi', municipi: 'Àger', index: null },
        },
      ],
    });
  });
});

it('localTime dona l’hora de Catalunya amb els minuts, a l’estiu i a l’hivern', () => {
  expect(localTime('2026-10-23T00:00:00Z')).toBe('02:00');
  expect(localTime('2026-10-22T19:30:00Z')).toBe('21:30');
  expect(localTime('2026-12-01T21:00:00Z')).toBe('22:00');
});

it.each([
  ['ca', [1, 2, 3, 4, 5, 11], ['1r', '2n', '3r', '4t', '5è', '11è']],
  ['es', [1, 2, 10], ['1.º', '2.º', '10.º']],
  [
    'en',
    [1, 2, 3, 4, 11, 12, 13, 21, 22, 23],
    ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd'],
  ],
])('ordinal en %s', (language, positions, expected) => {
  expect(positions.map((position) => ordinal(position, language))).toEqual(expected);
});

it('boundsOf dona la zona que conté tots els llocs, o res si no n’hi ha', () => {
  expect(
    boundsOf([
      { lat: 42.05, lon: 0.75 },
      { lat: 41.98, lon: 2.82 },
      { lat: 42.32, lon: 3.3 },
    ]),
  ).toEqual([
    [0.75, 41.98],
    [3.3, 42.32],
  ]);
  expect(boundsOf([])).toBeNull();
});

it('la cerca per esdeveniment envia el codi i l’origen, sense inventar una franja', () => {
  const event = { esdevenimentId: 'leonids-2026', lat: '41.98', lon: '2.82' };
  expect(parseQuery(event)).toEqual({
    esdevenimentId: 'leonids-2026',
    origen: { lat: 41.98, lon: 2.82 },
  });
  expect(parseQuery({ ...event, tempsMaxim: '90' })).toMatchObject({ tempsMaxim: 90 });
  for (const invalid of [
    { esdevenimentId: '' },
    { lat: '' },
    { lon: 'abc' },
    { tempsMaxim: 'abc' },
    { data: '2026-11-18' },
    { desDe: '22' },
    { finsA: '6' },
  ])
    expect(parseQuery({ ...event, ...invalid })).toBeNull();
});

it('elision diu quan s’apostrofa la «de» catalana: vocal, hac, l’u i l’onze', () => {
  for (const text of ['Igualada', 'Olot', 'Horta', 'Úrgell', '1 h', '1 h 30 min', '11 h']) {
    expect(elision(text)).toBe('vowel');
  }
  for (const text of ['Girona', 'Vic', '15 min', '10 min', '2 h', '45 min']) {
    expect(elision(text)).toBeUndefined();
  }
});
