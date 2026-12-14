import { aEsdevenimentsIndex } from '../calendari';

const GEMINIDES = {
  tipus: 'pluja_estels',
  inici: new Date('2026-12-04T00:00:00Z'),
  fi: new Date('2026-12-17T23:59:59Z'),
  maxim: new Date('2026-12-14T07:00:00Z'),
  zhr: { valor: 150 },
  radiant_maxim: { ascensio_recta_graus: 112, declinacio_graus: 33 },
};

describe("calendari de l'índex per fenomen (ADR-0041)", () => {
  it('converteix les pluges amb màxim, ZHR i radiant, i els eclipsis solars i lunars', () => {
    expect(
      aEsdevenimentsIndex([
        { ...GEMINIDES, radiantMaxim: GEMINIDES.radiant_maxim },
        {
          tipus: 'eclipsi_llunar',
          inici: '2026-08-28T02:00:00Z',
          fi: '2026-08-28T06:00:00Z',
          maxim: null,
          zhr: null,
          radiantMaxim: null,
        },
        {
          tipus: 'eclipsi_solar',
          inici: '2026-08-12T17:30:00Z',
          fi: '2026-08-12T19:30:00Z',
          maxim: null,
          zhr: null,
          radiantMaxim: null,
        },
      ]),
    ).toEqual({
      pluges: [
        {
          inici: '2026-12-04T00:00:00.000Z',
          fi: '2026-12-17T23:59:59.000Z',
          maxim: '2026-12-14T07:00:00.000Z',
          zhr: 150,
          radiant: { ra: 112, dec: 33 },
        },
      ],
      eclipsis: [
        { tipus: 'lunar', inici: '2026-08-28T02:00:00.000Z', fi: '2026-08-28T06:00:00.000Z' },
        { tipus: 'solar', inici: '2026-08-12T17:30:00.000Z', fi: '2026-08-12T19:30:00.000Z' },
      ],
    });
  });

  it('deixa fora les pluges sense màxim, sense ZHR o sense radiant, i els altres tipus', () => {
    const base = { ...GEMINIDES, radiantMaxim: GEMINIDES.radiant_maxim };
    expect(
      aEsdevenimentsIndex([
        { ...base, maxim: null },
        { ...base, zhr: null },
        { ...base, zhr: { valor: 'molts' } },
        { ...base, radiantMaxim: { ascensio_recta_graus: 112 } },
        { ...base, tipus: 'conjuncio' },
      ]),
    ).toEqual({ pluges: [], eclipsis: [] });
  });
});
