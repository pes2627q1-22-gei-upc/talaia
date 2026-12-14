import { fakeDb } from '../../testing/fakeDb';
import { createCalendariRepository } from '../calendariRepository';

describe('calendari de /visibilitat (TG-341)', () => {
  it('llegeix les pluges i els eclipsis publicats i rellevants que se solapen amb la finestra', async () => {
    const { db, queries } = fakeDb([
      {
        tipus: 'eclipsi_llunar',
        inici: new Date('2027-02-20T18:00:00Z'),
        fi: new Date('2027-02-20T22:00:00Z'),
        maxim: null,
        zhr: null,
        radiant_maxim: null,
      },
    ]);
    const desDe = new Date('2027-02-20T17:00:00Z');
    const finsA = new Date('2027-02-21T17:00:00Z');

    const esdeveniments = await createCalendariRepository(db).esdevenimentsActius(desDe, finsA);

    expect(esdeveniments).toEqual({
      pluges: [],
      eclipsis: [
        { tipus: 'lunar', inici: '2027-02-20T18:00:00.000Z', fi: '2027-02-20T22:00:00.000Z' },
      ],
    });
    expect(queries[0]?.sql).toContain('"e"."publicat" = $4 and "e"."rellevant_catalunya" = $5');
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
