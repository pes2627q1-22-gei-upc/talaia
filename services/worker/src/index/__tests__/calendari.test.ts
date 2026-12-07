import { fakeDb } from '../../testing/fakeDb';
import { aEsdevenimentsIndex, createKyselyCalendariIndex } from '../calendari';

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

  it('llegeix només els esdeveniments publicats i rellevants que se solapen amb la finestra', async () => {
    const { db, queries } = fakeDb([GEMINIDES]);
    const desDe = new Date('2026-12-13T21:00:00Z');
    const finsA = new Date('2026-12-18T21:00:00Z');

    const { pluges } = await createKyselyCalendariIndex(db).esdevenimentsActius(desDe, finsA);

    // El CamelCasePlugin també passa a camelCase les claus del radiant: la pluja s'hi llegeix igual.
    expect(pluges).toEqual([
      {
        inici: '2026-12-04T00:00:00.000Z',
        fi: '2026-12-17T23:59:59.000Z',
        maxim: '2026-12-14T07:00:00.000Z',
        zhr: 150,
        radiant: { ra: 112, dec: 33 },
      },
    ]);
    expect(queries[0]?.sql).toBe(
      'select "f"."tipus_codi" as "tipus", "e"."inici", "e"."fi", "e"."maxim", "e"."zhr", "e"."radiant_maxim" ' +
        'from "esdeveniments_astronomics" as "e" inner join "fenomens_astronomics" as "f" on "f"."codi" = "e"."fenomen_codi" ' +
        'where "f"."tipus_codi" in ($1, $2, $3) and "e"."publicat" = $4 and "e"."rellevant_catalunya" = $5 ' +
        'and "e"."inici" <= $6 and "e"."fi" >= $7 order by "e"."inici"',
    );
    expect(queries[0]?.parameters).toEqual([
      'pluja_estels',
      'eclipsi_solar',
      'eclipsi_llunar',
      true,
      true,
      finsA,
      desDe,
    ]);
  });
});
